"""Parser for student travel blogs (GoAbroad, GoOverseas, Medium, WordPress).

Extracts structured BlogPost data from HTML content.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional
from datetime import datetime

from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)


@dataclass
class BlogPost:
    """Structured blog post data."""
    title: str = ""
    author: str = ""
    publish_date: str = ""
    full_text: str = ""
    excerpt: str = ""
    image_urls: List[str] = field(default_factory=list)
    destinations_mentioned: List[str] = field(default_factory=list)
    tags: List[str] = field(default_factory=list)
    url: str = ""
    source: str = ""
    word_count: int = 0

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


# Shared destination list for entity extraction
_DESTINATIONS = [
    "Paris", "Berlin", "Barcelona", "Madrid", "Rome", "London", "Tokyo",
    "Seoul", "Sydney", "Amsterdam", "Stockholm", "Copenhagen", "Oslo",
    "Lisbon", "Prague", "Vienna", "Dublin", "Zurich", "Singapore",
    "Beijing", "Shanghai", "Buenos Aires", "Mexico City", "Toronto",
    "Vancouver", "Melbourne", "Florence", "Munich", "Kyoto", "Budapest",
    "Warsaw", "Athens", "Istanbul", "Bangkok", "Taipei", "Hong Kong",
    "Auckland", "Santiago", "Lima", "Edinburgh", "Milan", "Seville",
    "France", "Germany", "Spain", "Italy", "UK", "Japan", "South Korea",
    "Australia", "Netherlands", "Sweden", "Denmark", "Norway", "Portugal",
    "Czech Republic", "Austria", "Ireland", "Switzerland", "China",
    "Brazil", "Mexico", "Argentina", "New Zealand", "Thailand", "India",
    "Canada", "Turkey", "Greece", "Poland", "Hungary", "Belgium",
]


def parse_blog_page(html: str, url: str) -> List[BlogPost]:
    """Parse a blog page and extract structured data.

    Handles both listing pages (multiple articles) and single article pages.
    """
    soup = BeautifulSoup(html, "html.parser")
    domain = _extract_domain(url)

    if "goabroad" in domain:
        posts = _parse_goabroad(soup, url)
    elif "gooverseas" in domain:
        posts = _parse_gooverseas(soup, url)
    else:
        posts = _parse_generic_blog(soup, url)

    logger.info("Parsed %d blog posts from %s", len(posts), url)
    return posts


def _extract_domain(url: str) -> str:
    from urllib.parse import urlparse
    return urlparse(url).netloc.lower()


def _clean_text(el) -> str:
    if el is None:
        return ""
    return re.sub(r"\s+", " ", el.get_text(strip=True))


def _strip_nav_sidebar(soup: BeautifulSoup) -> None:
    """Remove navigation, sidebar, ads, and related articles from the soup."""
    for selector in [
        "nav", "header", "footer", ".sidebar", ".related", ".ad",
        ".advertisement", ".social-share", ".comments", ".comment-section",
        ".newsletter", ".popup", ".modal", ".cookie", "#cookie",
        ".breadcrumb", ".pagination", ".author-bio", ".related-posts",
        "script", "style", "noscript", "iframe",
    ]:
        for el in soup.select(selector):
            el.decompose()


def _extract_images(soup: BeautifulSoup, base_url: str) -> List[str]:
    """Extract image URLs from the article content."""
    from urllib.parse import urljoin
    images = []
    for img in soup.select("img[src]"):
        src = img.get("src", "")
        if not src or "logo" in src.lower() or "icon" in src.lower() or "avatar" in src.lower():
            continue
        if not src.startswith("http"):
            src = urljoin(base_url, src)
        images.append(src)
    return images[:10]


def _extract_date(soup: BeautifulSoup) -> str:
    """Try to extract publish date from various sources."""
    # Meta tags
    for attr in ["article:published_time", "datePublished", "date", "DC.date"]:
        meta = soup.find("meta", attrs={"property": attr}) or soup.find("meta", attrs={"name": attr})
        if meta and meta.get("content"):
            return meta["content"][:10]

    # Time element
    time_el = soup.find("time")
    if time_el:
        dt = time_el.get("datetime", "") or _clean_text(time_el)
        if dt:
            return dt[:10]

    # Text patterns
    for el in soup.select(".date, .published, .post-date, .entry-date, .meta-date"):
        text = _clean_text(el)
        date_match = re.search(r"(\w+ \d{1,2},?\s*\d{4}|\d{4}-\d{2}-\d{2})", text)
        if date_match:
            return date_match.group(1)

    return ""


def _extract_author(soup: BeautifulSoup) -> str:
    """Try to extract author from various sources."""
    meta = soup.find("meta", attrs={"name": "author"}) or soup.find("meta", attrs={"property": "article:author"})
    if meta and meta.get("content"):
        return meta["content"]

    for selector in [".author, .byline, .post-author, [rel='author'], .writer"]:
        el = soup.select_one(selector)
        if el:
            text = _clean_text(el)
            text = re.sub(r"^by\s+", "", text, flags=re.IGNORECASE)
            if text and len(text) < 100:
                return text

    return ""


def _extract_destinations(text: str) -> List[str]:
    """Find mentioned destinations in text."""
    found = []
    for dest in _DESTINATIONS:
        if re.search(r"\b" + re.escape(dest) + r"\b", text, re.IGNORECASE):
            found.append(dest)
    return found


def _parse_goabroad(soup: BeautifulSoup, url: str) -> List[BlogPost]:
    """Parse GoAbroad blog pages."""
    posts = []

    # Check if listing page
    articles = soup.select("article, .blog-post, .article-card, .post-item")
    if len(articles) > 1:
        for article in articles:
            post = BlogPost(source="goabroad", url=url)
            title_el = article.select_one("h2, h3, .title, a")
            post.title = _clean_text(title_el)
            excerpt_el = article.select_one("p, .excerpt, .summary")
            post.excerpt = _clean_text(excerpt_el)[:300]
            link = article.select_one("a[href]")
            if link:
                post.url = link.get("href", url)
            post.destinations_mentioned = _extract_destinations(post.title + " " + post.excerpt)
            if post.title:
                posts.append(post)
    else:
        post = _extract_single_article(soup, url, "goabroad")
        if post.title:
            posts.append(post)

    return posts


def _parse_gooverseas(soup: BeautifulSoup, url: str) -> List[BlogPost]:
    """Parse GoOverseas blog pages."""
    posts = []

    articles = soup.select("article, .blog-entry, .post-card, .content-card")
    if len(articles) > 1:
        for article in articles:
            post = BlogPost(source="gooverseas", url=url)
            title_el = article.select_one("h2, h3, .entry-title, a")
            post.title = _clean_text(title_el)
            excerpt_el = article.select_one("p, .entry-summary")
            post.excerpt = _clean_text(excerpt_el)[:300]
            link = article.select_one("a[href]")
            if link:
                post.url = link.get("href", url)
            post.destinations_mentioned = _extract_destinations(post.title + " " + post.excerpt)
            if post.title:
                posts.append(post)
    else:
        post = _extract_single_article(soup, url, "gooverseas")
        if post.title:
            posts.append(post)

    return posts


def _parse_generic_blog(soup: BeautifulSoup, url: str) -> List[BlogPost]:
    """Fallback parser for unknown blog platforms."""
    posts = []

    articles = soup.select("article, .post, .entry, .blog-post")
    if len(articles) > 1:
        for article in articles[:20]:
            post = BlogPost(source="generic", url=url)
            title_el = article.select_one("h2, h3, .entry-title, a")
            post.title = _clean_text(title_el)
            excerpt_el = article.select_one("p, .entry-content, .excerpt")
            post.excerpt = _clean_text(excerpt_el)[:300]
            post.destinations_mentioned = _extract_destinations(post.title + " " + post.excerpt)
            if post.title:
                posts.append(post)
    else:
        post = _extract_single_article(soup, url, "generic")
        if post.title:
            posts.append(post)

    return posts


def _extract_single_article(soup: BeautifulSoup, url: str, source: str) -> BlogPost:
    """Extract a single blog article from a detail page."""
    post = BlogPost(source=source, url=url)

    # Title
    title_el = soup.select_one("h1, .entry-title, .post-title, .article-title")
    post.title = _clean_text(title_el)

    # Author and date
    post.author = _extract_author(soup)
    post.publish_date = _extract_date(soup)

    # Strip non-content elements
    _strip_nav_sidebar(soup)

    # Full text from main content
    main = soup.select_one("article, .entry-content, .post-content, .article-body, main, #content")
    if main:
        paragraphs = main.select("p")
        post.full_text = "\n\n".join(_clean_text(p) for p in paragraphs if _clean_text(p))
        post.image_urls = _extract_images(main, url)
    else:
        paragraphs = soup.select("p")
        post.full_text = "\n\n".join(_clean_text(p) for p in paragraphs[:20] if _clean_text(p))

    post.word_count = len(post.full_text.split())
    post.excerpt = post.full_text[:300] if post.full_text else ""
    post.destinations_mentioned = _extract_destinations(post.full_text)

    # Tags
    tag_els = soup.select(".tag, .category, [rel='tag'], .post-tag")
    post.tags = [_clean_text(t) for t in tag_els if _clean_text(t)][:10]

    return post
