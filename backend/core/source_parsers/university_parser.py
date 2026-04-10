"""Parser for university exchange program pages (Erasmus, ISEP, CIEE).

Extracts structured ProgramData from HTML content.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)


@dataclass
class ProgramData:
    """Structured exchange program information."""
    program_name: str = ""
    university: str = ""
    country: str = ""
    city: str = ""
    duration: str = ""
    credits_transferable: int = 0
    language_of_instruction: str = "English"
    tuition_cost_usd: float = 0.0
    application_deadline: str = ""
    eligibility_requirements: List[str] = field(default_factory=list)
    eligible_majors: List[str] = field(default_factory=list)
    student_testimonials: List[str] = field(default_factory=list)
    description: str = ""
    url: str = ""
    source: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def parse_university_page(html: str, url: str) -> List[ProgramData]:
    """Parse an exchange program page and extract structured data.

    Handles multiple page structures by trying domain-specific extractors
    then falling back to generic extraction.
    """
    soup = BeautifulSoup(html, "html.parser")
    domain = _extract_domain(url)

    if "erasmus" in domain:
        programs = _parse_erasmus(soup, url)
    elif "isep" in domain:
        programs = _parse_isep(soup, url)
    elif "ciee" in domain:
        programs = _parse_ciee(soup, url)
    else:
        programs = _parse_generic_university(soup, url)

    logger.info("Parsed %d programs from %s", len(programs), url)
    return programs


def _extract_domain(url: str) -> str:
    from urllib.parse import urlparse
    return urlparse(url).netloc.lower()


def _clean_text(el) -> str:
    """Extract and clean text from a BeautifulSoup element."""
    if el is None:
        return ""
    return re.sub(r"\s+", " ", el.get_text(strip=True))


def _parse_erasmus(soup: BeautifulSoup, url: str) -> List[ProgramData]:
    """Parse Erasmus+ program pages."""
    programs = []

    # Look for program listings in common Erasmus structures
    cards = soup.select(".ecl-card, .programme-card, article.node, .views-row")
    if not cards:
        # Single program page
        program = _extract_single_program(soup, url, "Erasmus+")
        if program.program_name:
            programs.append(program)
        return programs

    for card in cards:
        prog = ProgramData(source="erasmus", url=url)

        title_el = card.select_one("h2, h3, .ecl-card__title, .field--name-title")
        prog.program_name = _clean_text(title_el)

        desc_el = card.select_one(".ecl-card__description, .field--name-body, p")
        prog.description = _clean_text(desc_el)

        # Extract location from text patterns
        text = _clean_text(card)
        location = _extract_location_from_text(text)
        prog.country = location.get("country", "")
        prog.city = location.get("city", "")

        link = card.select_one("a[href]")
        if link:
            prog.url = link.get("href", url)

        if prog.program_name:
            programs.append(prog)

    return programs


def _parse_isep(soup: BeautifulSoup, url: str) -> List[ProgramData]:
    """Parse ISEP program pages."""
    programs = []

    cards = soup.select(".program-card, .institution-card, .search-result, .views-row")
    if not cards:
        program = _extract_single_program(soup, url, "ISEP")
        if program.program_name:
            programs.append(program)
        return programs

    for card in cards:
        prog = ProgramData(source="isep", url=url)

        title_el = card.select_one("h2, h3, .card-title, .program-name")
        prog.program_name = _clean_text(title_el)

        location_el = card.select_one(".location, .city-country, .institution-location")
        if location_el:
            parts = _clean_text(location_el).split(",")
            if len(parts) >= 2:
                prog.city = parts[0].strip()
                prog.country = parts[-1].strip()
            elif len(parts) == 1:
                prog.country = parts[0].strip()

        cost_el = card.select_one(".cost, .tuition, .price")
        if cost_el:
            prog.tuition_cost_usd = _extract_number(_clean_text(cost_el))

        desc_el = card.select_one(".description, .program-description, p")
        prog.description = _clean_text(desc_el)

        if prog.program_name:
            programs.append(prog)

    return programs


def _parse_ciee(soup: BeautifulSoup, url: str) -> List[ProgramData]:
    """Parse CIEE program pages."""
    programs = []

    cards = soup.select(".program-card, .program-listing, .search-result-item, article")
    if not cards:
        program = _extract_single_program(soup, url, "CIEE")
        if program.program_name:
            programs.append(program)
        return programs

    for card in cards:
        prog = ProgramData(source="ciee", url=url)

        title_el = card.select_one("h2, h3, .program-title")
        prog.program_name = _clean_text(title_el)

        location_el = card.select_one(".location, .destination")
        if location_el:
            parts = _clean_text(location_el).split(",")
            if len(parts) >= 2:
                prog.city = parts[0].strip()
                prog.country = parts[-1].strip()

        duration_el = card.select_one(".duration, .term")
        prog.duration = _clean_text(duration_el)

        deadline_el = card.select_one(".deadline, .apply-by")
        prog.application_deadline = _clean_text(deadline_el)

        if prog.program_name:
            programs.append(prog)

    return programs


def _parse_generic_university(soup: BeautifulSoup, url: str) -> List[ProgramData]:
    """Fallback parser for unknown university page structures."""
    programs = []

    # Try to find listings
    items = soup.select("article, .program, .listing-item, .card, .result-item, tr")
    if len(items) > 1:
        for item in items[:50]:  # Cap at 50
            prog = ProgramData(source="generic", url=url)
            title_el = item.select_one("h1, h2, h3, a, .title, td:first-child")
            prog.program_name = _clean_text(title_el)
            desc_el = item.select_one("p, .description, .summary")
            prog.description = _clean_text(desc_el)[:500]
            text = _clean_text(item)
            loc = _extract_location_from_text(text)
            prog.country = loc.get("country", "")
            prog.city = loc.get("city", "")
            if prog.program_name:
                programs.append(prog)
    else:
        # Single program page
        program = _extract_single_program(soup, url, "generic")
        if program.program_name:
            programs.append(program)

    return programs


def _extract_single_program(soup: BeautifulSoup, url: str, source: str) -> ProgramData:
    """Extract a single program from a detail page."""
    prog = ProgramData(source=source, url=url)

    title_el = soup.select_one("h1, .page-title, .program-title")
    prog.program_name = _clean_text(title_el)

    # Try multiple patterns for university name
    for selector in [".university, .institution, .school-name",
                     "meta[property='og:site_name']"]:
        el = soup.select_one(selector)
        if el:
            prog.university = el.get("content", "") if el.name == "meta" else _clean_text(el)
            break

    # Description from main content
    main = soup.select_one("main, article, .content, .program-details, #content")
    if main:
        paragraphs = main.select("p")
        prog.description = " ".join(_clean_text(p) for p in paragraphs[:3])[:1000]

    # Extract structured details
    text = soup.get_text(" ", strip=True)
    loc = _extract_location_from_text(text)
    prog.country = loc.get("country", "")
    prog.city = loc.get("city", "")

    # Deadline patterns
    deadline_match = re.search(
        r"(?:deadline|apply by|due date)[:\s]*([A-Za-z]+ \d{1,2},?\s*\d{4})",
        text, re.IGNORECASE
    )
    if deadline_match:
        prog.application_deadline = deadline_match.group(1)

    # Credits
    credits_match = re.search(r"(\d+)\s*(?:credits?|ECTS)", text, re.IGNORECASE)
    if credits_match:
        prog.credits_transferable = int(credits_match.group(1))

    # Testimonials
    testimonials = soup.select(".testimonial, .quote, blockquote, .student-review")
    prog.student_testimonials = [_clean_text(t) for t in testimonials[:5] if _clean_text(t)]

    return prog


def _extract_location_from_text(text: str) -> Dict[str, str]:
    """Try to extract country and city from free text."""
    # Common study abroad countries
    countries = [
        "France", "Germany", "Spain", "Italy", "United Kingdom", "UK", "Japan",
        "South Korea", "Australia", "Netherlands", "Sweden", "Denmark", "Norway",
        "Portugal", "Czech Republic", "Austria", "Ireland", "Switzerland",
        "Singapore", "China", "Brazil", "Mexico", "Argentina", "Chile",
        "New Zealand", "Belgium", "Poland", "Hungary", "Greece", "Turkey",
        "Thailand", "India", "Canada", "Costa Rica", "Ecuador", "Peru",
    ]
    major_cities = [
        "Paris", "Berlin", "Barcelona", "Madrid", "Rome", "London", "Tokyo",
        "Seoul", "Sydney", "Amsterdam", "Stockholm", "Copenhagen", "Oslo",
        "Lisbon", "Prague", "Vienna", "Dublin", "Zurich", "Singapore",
        "Beijing", "Shanghai", "Sao Paulo", "Mexico City", "Buenos Aires",
        "Santiago", "Auckland", "Brussels", "Warsaw", "Budapest", "Athens",
        "Istanbul", "Bangkok", "Mumbai", "Toronto", "Vancouver", "San Jose",
        "Quito", "Lima", "Melbourne", "Florence", "Munich", "Kyoto",
    ]

    result: Dict[str, str] = {}
    for country in countries:
        if re.search(r"\b" + re.escape(country) + r"\b", text, re.IGNORECASE):
            result["country"] = country
            break
    for city in major_cities:
        if re.search(r"\b" + re.escape(city) + r"\b", text, re.IGNORECASE):
            result["city"] = city
            break
    return result


def _extract_number(text: str) -> float:
    """Extract the first number from text, handling commas and currency symbols."""
    match = re.search(r"[\$\u20ac\u00a3]?\s*([\d,]+(?:\.\d{2})?)", text)
    if match:
        return float(match.group(1).replace(",", ""))
    return 0.0
