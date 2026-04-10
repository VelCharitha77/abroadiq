"""Parser for embassy and visa requirement sites.

Extracts structured VisaRequirement data from HTML content.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, field, asdict
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)


@dataclass
class VisaRequirement:
    """Structured visa requirement information."""
    destination_country: str = ""
    visa_type: str = ""
    processing_time: str = ""
    required_documents: List[str] = field(default_factory=list)
    cost_usd: float = 0.0
    interview_required: bool = False
    work_rights: str = ""
    max_stay_duration: str = ""
    nationality: str = ""
    description: str = ""
    url: str = ""
    source: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)


def parse_visa_page(html: str, url: str) -> List[VisaRequirement]:
    """Parse a visa requirement page and extract structured data."""
    soup = BeautifulSoup(html, "html.parser")
    domain = _extract_domain(url)

    if "visahq" in domain:
        results = _parse_visahq(soup, url)
    elif "iatatravelcentre" in domain:
        results = _parse_iata(soup, url)
    else:
        results = _parse_generic_visa(soup, url)

    logger.info("Parsed %d visa requirements from %s", len(results), url)
    return results


def _extract_domain(url: str) -> str:
    from urllib.parse import urlparse
    return urlparse(url).netloc.lower()


def _clean_text(el) -> str:
    if el is None:
        return ""
    return re.sub(r"\s+", " ", el.get_text(strip=True))


def _parse_visahq(soup: BeautifulSoup, url: str) -> List[VisaRequirement]:
    """Parse VisaHQ pages."""
    requirements = []

    # VisaHQ typically has visa types listed on country pages
    sections = soup.select(".visa-type, .product-item, .visa-section, .requirement-block")
    if not sections:
        req = _extract_single_visa(soup, url, "visahq")
        if req.destination_country or req.visa_type:
            requirements.append(req)
        return requirements

    for section in sections:
        req = VisaRequirement(source="visahq", url=url)

        title_el = section.select_one("h2, h3, .visa-name, .product-title")
        req.visa_type = _clean_text(title_el)

        # Processing time
        time_el = section.select_one(".processing-time, .duration")
        if time_el:
            req.processing_time = _clean_text(time_el)

        # Cost
        cost_el = section.select_one(".price, .cost, .fee")
        if cost_el:
            req.cost_usd = _extract_number(_clean_text(cost_el))

        # Documents
        doc_list = section.select("ul li, .document-item, .requirement-item")
        req.required_documents = [_clean_text(li) for li in doc_list if _clean_text(li)]

        # Country from page title or breadcrumb
        country_el = soup.select_one("h1, .country-name, .breadcrumb li:last-child")
        req.destination_country = _extract_country(_clean_text(country_el))

        if req.visa_type:
            requirements.append(req)

    return requirements


def _parse_iata(soup: BeautifulSoup, url: str) -> List[VisaRequirement]:
    """Parse IATA Travel Centre pages."""
    requirements = []

    sections = soup.select(".passport-visa, .travel-info, .country-info, section")
    if not sections:
        req = _extract_single_visa(soup, url, "iata")
        if req.destination_country or req.visa_type:
            requirements.append(req)
        return requirements

    for section in sections:
        req = VisaRequirement(source="iata", url=url)

        title_el = section.select_one("h2, h3, .section-title")
        section_title = _clean_text(title_el)

        if not any(kw in section_title.lower() for kw in ["visa", "passport", "entry", "travel"]):
            continue

        req.visa_type = section_title
        text = _clean_text(section)
        req.description = text[:500]

        # Extract details from text
        req.destination_country = _extract_country(soup.select_one("h1").get_text() if soup.select_one("h1") else "")

        stay_match = re.search(r"(\d+)\s*(?:days?|months?|years?)", text, re.IGNORECASE)
        if stay_match:
            req.max_stay_duration = stay_match.group(0)

        if re.search(r"interview\s+(?:is\s+)?required", text, re.IGNORECASE):
            req.interview_required = True

        if re.search(r"work(?:ing)?\s+(?:is\s+)?(?:permitted|allowed)", text, re.IGNORECASE):
            req.work_rights = "Permitted"
        elif re.search(r"work(?:ing)?\s+(?:is\s+)?(?:not\s+)?(?:permitted|allowed)", text, re.IGNORECASE):
            req.work_rights = "Not permitted"

        requirements.append(req)

    return requirements


def _parse_generic_visa(soup: BeautifulSoup, url: str) -> List[VisaRequirement]:
    """Fallback parser for unknown visa sites."""
    requirements = []
    req = _extract_single_visa(soup, url, "generic")
    if req.destination_country or req.visa_type or req.description:
        requirements.append(req)
    return requirements


def _extract_single_visa(soup: BeautifulSoup, url: str, source: str) -> VisaRequirement:
    """Extract visa info from a single detail page."""
    req = VisaRequirement(source=source, url=url)

    title_el = soup.select_one("h1, .page-title")
    title_text = _clean_text(title_el)
    req.destination_country = _extract_country(title_text)

    # Find visa type mentions
    text = soup.get_text(" ", strip=True)

    visa_type_match = re.search(
        r"(student\s+visa|study\s+visa|type\s+[A-Z]\d?|tier\s+\d|D-visa|long[- ]stay)",
        text, re.IGNORECASE
    )
    if visa_type_match:
        req.visa_type = visa_type_match.group(0).strip()

    # Processing time
    proc_match = re.search(
        r"processing\s+time[:\s]*(\d+[\s\-to]+\d+\s*(?:business\s+)?(?:days?|weeks?))",
        text, re.IGNORECASE
    )
    if proc_match:
        req.processing_time = proc_match.group(1)

    # Cost
    cost_match = re.search(r"(?:fee|cost)[:\s]*[\$\u20ac]?\s*([\d,]+(?:\.\d{2})?)", text, re.IGNORECASE)
    if cost_match:
        req.cost_usd = float(cost_match.group(1).replace(",", ""))

    # Documents
    doc_lists = soup.select("ul")
    for ul in doc_lists:
        items = ul.select("li")
        doc_keywords = ["passport", "photo", "letter", "form", "proof", "bank", "insurance",
                        "acceptance", "enrollment", "transcript", "certificate"]
        matches = [_clean_text(li) for li in items if any(kw in _clean_text(li).lower() for kw in doc_keywords)]
        if matches:
            req.required_documents = matches[:15]
            break

    # Interview
    if re.search(r"interview\s+(?:is\s+)?required", text, re.IGNORECASE):
        req.interview_required = True

    # Max stay
    stay_match = re.search(r"(?:maximum|max)\s+stay[:\s]*(\d+\s*(?:days?|months?|years?))", text, re.IGNORECASE)
    if stay_match:
        req.max_stay_duration = stay_match.group(1)

    # Work rights
    work_match = re.search(r"(?:allowed|permitted)\s+to\s+work\s+(\d+\s*hours?)", text, re.IGNORECASE)
    if work_match:
        req.work_rights = f"Permitted: {work_match.group(1)} per week"
    elif re.search(r"work(?:ing)?\s+(?:is\s+)?(?:not\s+)?(?:permitted|allowed)", text, re.IGNORECASE):
        req.work_rights = "Limited" if "not" not in text.lower() else "Not permitted"

    # General description
    main = soup.select_one("main, article, .content, #content")
    if main:
        paragraphs = main.select("p")
        req.description = " ".join(_clean_text(p) for p in paragraphs[:3])[:500]

    return req


def _extract_country(text: str) -> str:
    """Try to extract a country name from text."""
    countries = [
        "France", "Germany", "Spain", "Italy", "United Kingdom", "UK", "Japan",
        "South Korea", "Australia", "Netherlands", "Sweden", "Denmark", "Norway",
        "Portugal", "Czech Republic", "Austria", "Ireland", "Switzerland",
        "Singapore", "China", "Brazil", "Mexico", "Argentina", "Chile",
        "New Zealand", "Belgium", "Poland", "Hungary", "Greece", "Turkey",
        "Thailand", "India", "Canada", "Costa Rica", "Ecuador", "Peru",
        "Colombia", "Finland", "Iceland", "Croatia", "Romania", "Taiwan",
    ]
    for country in countries:
        if re.search(r"\b" + re.escape(country) + r"\b", text, re.IGNORECASE):
            return country
    return text.strip()[:50] if text else ""


def _extract_number(text: str) -> float:
    match = re.search(r"[\$\u20ac\u00a3]?\s*([\d,]+(?:\.\d{2})?)", text)
    if match:
        return float(match.group(1).replace(",", ""))
    return 0.0
