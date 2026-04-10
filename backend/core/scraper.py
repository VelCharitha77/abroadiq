"""Multi-source web scraper for AbroadIQ.

Orchestrates async scraping with httpx, Playwright fallback for JS-rendered pages,
and delegates to source-specific parsers. Stores raw + parsed data in MongoDB.
"""

from __future__ import annotations

import asyncio
import hashlib
import logging
import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from urllib.parse import urlparse

import httpx

from config import config
from core import mlflow_logger
from core.source_parsers.university_parser import parse_university_page, ProgramData
from core.source_parsers.visa_parser import parse_visa_page, VisaRequirement
from core.source_parsers.cost_parser import parse_cost_page, CostProfile
from core.source_parsers.reddit_parser import parse_reddit_json, parse_reddit_html, StudentExperience
from core.source_parsers.blog_parser import parse_blog_page, BlogPost
from db import mongo_client

logger = logging.getLogger(__name__)

# Category → parser mapping
CATEGORY_PARSERS = {
    "university": "university",
    "visa": "visa",
    "cost": "cost",
    "reddit": "reddit",
    "blog": "blog",
}


class ScrapeResult:
    """Container for scraping results and statistics."""

    def __init__(self) -> None:
        self.pages_processed: int = 0
        self.pages_success: int = 0
        self.pages_failed: int = 0
        self.items_extracted: int = 0
        self.bytes_downloaded: int = 0
        self.duration_seconds: float = 0.0
        self.errors: List[Dict[str, str]] = []
        self.extracted_data: List[Dict[str, Any]] = []

    def to_dict(self) -> Dict[str, Any]:
        return {
            "pages_processed": self.pages_processed,
            "pages_success": self.pages_success,
            "pages_failed": self.pages_failed,
            "items_extracted": self.items_extracted,
            "bytes_downloaded": self.bytes_downloaded,
            "duration_seconds": round(self.duration_seconds, 2),
            "errors": self.errors,
        }


async def scrape_sources(
    category: str,
    urls: Optional[List[str]] = None,
) -> ScrapeResult:
    """Scrape sources for a given category.

    Args:
        category: One of university, visa, cost, reddit, blog.
        urls: Specific URLs to scrape. If None, uses configured source URLs.

    Returns:
        ScrapeResult with statistics and extracted data.
    """
    if category not in CATEGORY_PARSERS:
        raise ValueError(f"Unknown category: {category}. Must be one of {list(CATEGORY_PARSERS.keys())}")

    target_urls = urls or config.get_sources_for_category(category)
    if not target_urls:
        logger.warning("No URLs configured for category: %s", category)
        return ScrapeResult()

    result = ScrapeResult()
    start = time.perf_counter()

    with mlflow_logger.start_run(
        run_name=f"scrape-{category}",
        tags={"category": category, "url_count": str(len(target_urls))},
    ):
        semaphore = asyncio.Semaphore(config.scrape_max_concurrent)

        async with httpx.AsyncClient(
            timeout=config.scrape_timeout_seconds,
            headers={"User-Agent": config.scrape_user_agent},
            follow_redirects=True,
            limits=httpx.Limits(max_connections=config.scrape_max_concurrent),
        ) as client:
            tasks = [
                _scrape_single(client, url, category, semaphore, result)
                for url in target_urls
            ]
            await asyncio.gather(*tasks, return_exceptions=True)

        result.duration_seconds = time.perf_counter() - start

        mlflow_logger.log_metrics({
            "pages_processed": result.pages_processed,
            "pages_success": result.pages_success,
            "pages_failed": result.pages_failed,
            "items_extracted": result.items_extracted,
            "bytes_downloaded": result.bytes_downloaded,
            "scrape_duration_s": result.duration_seconds,
        })

    logger.info(
        "Scrape complete: category=%s pages=%d success=%d items=%d duration=%.1fs",
        category, result.pages_processed, result.pages_success,
        result.items_extracted, result.duration_seconds,
    )
    return result


async def _scrape_single(
    client: httpx.AsyncClient,
    url: str,
    category: str,
    semaphore: asyncio.Semaphore,
    result: ScrapeResult,
) -> None:
    """Scrape a single URL and parse its content."""
    async with semaphore:
        result.pages_processed += 1
        try:
            # Handle Reddit JSON API
            if category == "reddit" and not url.endswith(".json"):
                fetch_url = url.rstrip("/") + ".json"
            else:
                fetch_url = url

            response = await client.get(fetch_url)
            response.raise_for_status()

            html = response.text
            result.bytes_downloaded += len(html.encode())

            # Store raw scrape data
            content_hash = hashlib.sha256(html.encode()).hexdigest()[:16]
            mongo_client.save_raw_scrape({
                "url": url,
                "category": category,
                "content_hash": content_hash,
                "html_length": len(html),
                "status_code": response.status_code,
                "scraped_at": datetime.now(timezone.utc),
            })

            # Parse based on category
            items = _parse_content(html, url, category, response)
            result.items_extracted += len(items)
            result.extracted_data.extend(items)

            # Store parsed data in MongoDB
            _store_parsed_data(items, category, url)

            result.pages_success += 1
            logger.debug("Scraped %s: %d items extracted", url, len(items))

        except httpx.HTTPStatusError as e:
            result.pages_failed += 1
            result.errors.append({"url": url, "error": f"HTTP {e.response.status_code}"})
            logger.warning("HTTP error scraping %s: %s", url, e)

            # Try Playwright fallback for JS-rendered pages
            if config.scrape_use_playwright and e.response.status_code in (403, 429):
                await _scrape_with_playwright(url, category, result)

        except httpx.TimeoutException:
            result.pages_failed += 1
            result.errors.append({"url": url, "error": "Timeout"})
            logger.warning("Timeout scraping %s", url)

        except Exception as e:
            result.pages_failed += 1
            result.errors.append({"url": url, "error": str(e)})
            logger.error("Error scraping %s: %s", url, e, exc_info=True)


async def _scrape_with_playwright(url: str, category: str, result: ScrapeResult) -> None:
    """Fallback: use Playwright for JS-rendered pages."""
    try:
        from playwright.async_api import async_playwright

        async with async_playwright() as p:
            browser = await p.chromium.launch(headless=True)
            page = await browser.new_page(
                user_agent=config.scrape_user_agent,
            )
            await page.goto(url, wait_until="networkidle", timeout=config.scrape_timeout_seconds * 1000)
            html = await page.content()
            await browser.close()

        result.bytes_downloaded += len(html.encode())
        items = _parse_content(html, url, category)
        result.items_extracted += len(items)
        result.extracted_data.extend(items)
        _store_parsed_data(items, category, url)
        result.pages_success += 1
        result.pages_failed -= 1  # Correct the earlier failure count
        logger.info("Playwright fallback succeeded for %s: %d items", url, len(items))

    except ImportError:
        logger.warning("Playwright not installed — cannot use JS fallback for %s", url)
    except Exception as e:
        logger.error("Playwright fallback failed for %s: %s", url, e)


def _parse_content(
    html: str,
    url: str,
    category: str,
    response: Optional[httpx.Response] = None,
) -> List[Dict[str, Any]]:
    """Route content to the appropriate parser and return dicts."""
    items: List[Dict[str, Any]] = []

    if category == "university":
        programs = parse_university_page(html, url)
        items = [p.to_dict() for p in programs]

    elif category == "visa":
        requirements = parse_visa_page(html, url)
        items = [r.to_dict() for r in requirements]

    elif category == "cost":
        profiles = parse_cost_page(html, url)
        items = [p.to_dict() for p in profiles]

    elif category == "reddit":
        # Try JSON first (Reddit API)
        if response and "application/json" in response.headers.get("content-type", ""):
            import json
            try:
                data = json.loads(html)
                experiences = parse_reddit_json(data, url)
            except json.JSONDecodeError:
                experiences = parse_reddit_html(html, url)
        else:
            experiences = parse_reddit_html(html, url)
        items = [e.to_dict() for e in experiences]

    elif category == "blog":
        posts = parse_blog_page(html, url)
        items = [p.to_dict() for p in posts]

    return items


def _store_parsed_data(items: List[Dict[str, Any]], category: str, source_url: str) -> None:
    """Store parsed data in the appropriate MongoDB collection."""
    if not items:
        return

    now = datetime.now(timezone.utc)
    for item in items:
        item["source_url"] = source_url
        item["source_category"] = category
        item["parsed_at"] = now

    if category == "university":
        mongo_client.insert_programs(items)

    elif category == "visa":
        # Store visa data as part of destinations
        for item in items:
            country = item.get("destination_country", "")
            if country:
                slug = country.lower().replace(" ", "-")
                mongo_client.upsert_destination(slug, {
                    "country": country,
                    "slug": slug,
                    "visa_requirements": item,
                })

    elif category == "cost":
        for item in items:
            city = item.get("city", "")
            country = item.get("country", "")
            if city:
                slug = city.lower().replace(" ", "-")
                mongo_client.upsert_destination(slug, {
                    "city": city,
                    "country": country,
                    "slug": slug,
                    "cost_profile": item,
                })

    elif category == "reddit":
        reviews = []
        for item in items:
            for dest in item.get("destinations_mentioned", []):
                reviews.append({
                    **item,
                    "destination_slug": dest.lower().replace(" ", "-"),
                    "source_type": "reddit",
                })
        if reviews:
            mongo_client.insert_reviews(reviews)

    elif category == "blog":
        reviews = []
        for item in items:
            for dest in item.get("destinations_mentioned", []):
                reviews.append({
                    "title": item.get("title", ""),
                    "body": item.get("full_text", item.get("excerpt", "")),
                    "author": item.get("author", ""),
                    "publish_date": item.get("publish_date", ""),
                    "destination_slug": dest.lower().replace(" ", "-"),
                    "source_type": "blog",
                    "source_url": source_url,
                    "tags": item.get("tags", []),
                    "sentiment": "neutral",
                })
        if reviews:
            mongo_client.insert_reviews(reviews)


def scrape_sources_sync(category: str, urls: Optional[List[str]] = None) -> ScrapeResult:
    """Synchronous wrapper for scrape_sources."""
    return asyncio.run(scrape_sources(category, urls))
