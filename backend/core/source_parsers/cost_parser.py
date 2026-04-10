"""Parser for cost-of-living sites (Numbeo, Expatistan).

Extracts structured CostProfile data, normalizes costs to USD.
"""

from __future__ import annotations

import logging
import re
from dataclasses import dataclass, asdict
from typing import Any, Dict, List, Optional

from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

# Approximate exchange rates (fallback when API unavailable)
_FALLBACK_RATES = {
    "USD": 1.0, "EUR": 1.08, "GBP": 1.26, "JPY": 0.0067, "KRW": 0.00075,
    "AUD": 0.65, "CAD": 0.74, "CHF": 1.12, "SEK": 0.095, "NOK": 0.094,
    "DKK": 0.145, "PLN": 0.25, "CZK": 0.044, "HUF": 0.0028, "BRL": 0.20,
    "MXN": 0.058, "THB": 0.028, "INR": 0.012, "CNY": 0.14, "SGD": 0.74,
    "NZD": 0.61, "TRY": 0.031, "ARS": 0.0012, "CLP": 0.0011, "COP": 0.00025,
    "PEN": 0.27, "CRC": 0.0019,
}


@dataclass
class CostProfile:
    """Structured cost-of-living data for a city."""
    city: str = ""
    country: str = ""
    currency: str = "USD"
    rent_studio_usd: float = 0.0
    rent_shared_usd: float = 0.0
    groceries_monthly_usd: float = 0.0
    transport_pass_usd: float = 0.0
    dining_out_meal_usd: float = 0.0
    utilities_monthly_usd: float = 0.0
    internet_monthly_usd: float = 0.0
    total_monthly_budget: float = 0.0
    total_monthly_moderate: float = 0.0
    total_monthly_comfortable: float = 0.0
    cost_index: float = 0.0
    url: str = ""
    source: str = ""

    def to_dict(self) -> Dict[str, Any]:
        return asdict(self)

    def calculate_totals(self) -> None:
        """Calculate total monthly estimates for each lifestyle level."""
        base = self.rent_shared_usd + self.groceries_monthly_usd + self.transport_pass_usd + self.utilities_monthly_usd + self.internet_monthly_usd

        # Budget: shared room, cook at home, minimal dining out
        self.total_monthly_budget = base + (self.dining_out_meal_usd * 4)

        # Moderate: shared room, some dining out
        self.total_monthly_moderate = base + (self.dining_out_meal_usd * 12) + 100  # entertainment

        # Comfortable: studio, regular dining out
        self.total_monthly_comfortable = (
            self.rent_studio_usd + self.groceries_monthly_usd + self.transport_pass_usd +
            self.utilities_monthly_usd + self.internet_monthly_usd +
            (self.dining_out_meal_usd * 20) + 250  # entertainment + extras
        )


def parse_cost_page(html: str, url: str, exchange_rates: Optional[Dict[str, float]] = None) -> List[CostProfile]:
    """Parse a cost-of-living page and extract structured data."""
    soup = BeautifulSoup(html, "html.parser")
    domain = _extract_domain(url)
    rates = exchange_rates or _FALLBACK_RATES

    if "numbeo" in domain:
        results = _parse_numbeo(soup, url, rates)
    elif "expatistan" in domain:
        results = _parse_expatistan(soup, url, rates)
    else:
        results = _parse_generic_cost(soup, url, rates)

    for profile in results:
        profile.calculate_totals()

    logger.info("Parsed %d cost profiles from %s", len(results), url)
    return results


def _extract_domain(url: str) -> str:
    from urllib.parse import urlparse
    return urlparse(url).netloc.lower()


def _clean_text(el) -> str:
    if el is None:
        return ""
    return re.sub(r"\s+", " ", el.get_text(strip=True))


def _to_usd(amount: float, currency: str, rates: Dict[str, float]) -> float:
    """Convert an amount to USD using exchange rates."""
    rate = rates.get(currency, 1.0)
    return round(amount * rate, 2)


def _extract_number(text: str) -> float:
    """Extract a number from text, handling commas and currency symbols."""
    # Remove currency symbols and whitespace
    cleaned = re.sub(r"[^\d.,]", "", text)
    # Handle European format (1.234,56) vs American (1,234.56)
    if "," in cleaned and "." in cleaned:
        if cleaned.rindex(",") > cleaned.rindex("."):
            # European format
            cleaned = cleaned.replace(".", "").replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    elif "," in cleaned:
        # Could be European decimal or American thousands
        parts = cleaned.split(",")
        if len(parts[-1]) == 2:
            cleaned = cleaned.replace(",", ".")
        else:
            cleaned = cleaned.replace(",", "")
    try:
        return float(cleaned) if cleaned else 0.0
    except ValueError:
        return 0.0


def _detect_currency(text: str) -> str:
    """Detect currency from text symbols or codes."""
    patterns = {
        "EUR": ["\u20ac", "EUR", "euro"],
        "GBP": ["\u00a3", "GBP", "pound"],
        "JPY": ["\u00a5", "JPY", "yen"],
        "USD": ["$", "USD", "dollar"],
        "KRW": ["\u20a9", "KRW", "won"],
        "CHF": ["CHF", "franc"],
        "SEK": ["SEK", "kr"],
        "CZK": ["CZK", "K\u010d"],
        "PLN": ["PLN", "z\u0142"],
        "HUF": ["HUF", "Ft"],
        "BRL": ["R$", "BRL", "real"],
        "THB": ["\u0e3f", "THB", "baht"],
        "INR": ["\u20b9", "INR", "rupee"],
    }
    for code, symbols in patterns.items():
        for symbol in symbols:
            if symbol in text:
                return code
    return "USD"


def _parse_numbeo(soup: BeautifulSoup, url: str, rates: Dict[str, float]) -> List[CostProfile]:
    """Parse Numbeo cost-of-living pages."""
    profiles = []
    profile = CostProfile(source="numbeo", url=url)

    # City name from title
    title = soup.select_one("h1, .bread, .city-name")
    if title:
        text = _clean_text(title)
        # "Cost of Living in Prague" pattern
        match = re.search(r"(?:Cost of Living in|Prices in)\s+(.+?)(?:\.|$)", text, re.IGNORECASE)
        if match:
            profile.city = match.group(1).strip().rstrip(",")

    # Detect currency
    page_text = soup.get_text()
    profile.currency = _detect_currency(page_text)

    # Numbeo uses tables with class "data_wide_table"
    tables = soup.select("table.data_wide_table, table.strip, table")
    cost_map: Dict[str, float] = {}

    for table in tables:
        rows = table.select("tr")
        for row in rows:
            cells = row.select("td")
            if len(cells) >= 2:
                label = _clean_text(cells[0]).lower()
                value = _extract_number(_clean_text(cells[1]))

                if "apartment" in label and "1 bedroom" in label and "centre" in label:
                    cost_map["rent_studio"] = value
                elif "apartment" in label and "1 bedroom" in label and "outside" in label:
                    cost_map["rent_outside"] = value
                elif "apartment" in label and "3 bedroom" in label:
                    pass  # Skip 3-bedroom
                elif "monthly pass" in label or "transport" in label:
                    cost_map["transport"] = value
                elif "basic" in label and ("utilities" in label or "electricity" in label):
                    cost_map["utilities"] = value
                elif "internet" in label:
                    cost_map["internet"] = value
                elif "meal" in label and "inexpensive" in label:
                    cost_map["meal_cheap"] = value
                elif "meal" in label and "mid-range" in label:
                    cost_map["meal_mid"] = value
                elif "milk" in label or "bread" in label or "rice" in label:
                    cost_map.setdefault("groceries_items", [])

    # Map to profile fields
    profile.rent_studio_usd = _to_usd(cost_map.get("rent_studio", 0), profile.currency, rates)
    profile.rent_shared_usd = _to_usd(cost_map.get("rent_outside", cost_map.get("rent_studio", 0) * 0.6), profile.currency, rates)
    profile.transport_pass_usd = _to_usd(cost_map.get("transport", 0), profile.currency, rates)
    profile.utilities_monthly_usd = _to_usd(cost_map.get("utilities", 0), profile.currency, rates)
    profile.internet_monthly_usd = _to_usd(cost_map.get("internet", 0), profile.currency, rates)
    profile.dining_out_meal_usd = _to_usd(cost_map.get("meal_cheap", 0), profile.currency, rates)

    # Estimate groceries as ~30% of a moderate monthly budget or from items
    if profile.rent_studio_usd > 0:
        profile.groceries_monthly_usd = round(profile.rent_studio_usd * 0.3, 2)

    # Cost index from Numbeo
    index_el = soup.select_one(".index_val, .city_result, .priceIndex")
    if index_el:
        profile.cost_index = _extract_number(_clean_text(index_el))

    if profile.city or profile.rent_studio_usd > 0:
        profiles.append(profile)

    return profiles


def _parse_expatistan(soup: BeautifulSoup, url: str, rates: Dict[str, float]) -> List[CostProfile]:
    """Parse Expatistan cost-of-living pages."""
    profiles = []
    profile = CostProfile(source="expatistan", url=url)

    title = soup.select_one("h1, .city-title")
    if title:
        text = _clean_text(title)
        match = re.search(r"(?:Cost of living in)\s+(.+?)(?:\.|$)", text, re.IGNORECASE)
        if match:
            profile.city = match.group(1).strip()

    page_text = soup.get_text()
    profile.currency = _detect_currency(page_text)

    # Expatistan uses category sections
    sections = soup.select(".category, .comparison-table, section, table")
    for section in sections:
        section_text = _clean_text(section).lower()
        rows = section.select("tr, .item, li")

        for row in rows:
            label = _clean_text(row).lower()
            value = _extract_number(_clean_text(row))

            if value <= 0:
                continue

            if "rent" in label and "studio" in label:
                profile.rent_studio_usd = _to_usd(value, profile.currency, rates)
            elif "rent" in label and ("room" in label or "shared" in label):
                profile.rent_shared_usd = _to_usd(value, profile.currency, rates)
            elif "monthly" in label and "transport" in label:
                profile.transport_pass_usd = _to_usd(value, profile.currency, rates)
            elif "utilities" in label or "electricity" in label:
                profile.utilities_monthly_usd = _to_usd(value, profile.currency, rates)
            elif "internet" in label:
                profile.internet_monthly_usd = _to_usd(value, profile.currency, rates)
            elif "meal" in label or "lunch" in label or "restaurant" in label:
                profile.dining_out_meal_usd = _to_usd(value, profile.currency, rates)

    if profile.city:
        profiles.append(profile)

    return profiles


def _parse_generic_cost(soup: BeautifulSoup, url: str, rates: Dict[str, float]) -> List[CostProfile]:
    """Fallback parser for unknown cost-of-living sites."""
    profiles = []
    profile = CostProfile(source="generic", url=url)

    title = soup.select_one("h1")
    if title:
        profile.city = _clean_text(title).replace("Cost of Living in", "").strip()

    text = soup.get_text(" ", strip=True)
    profile.currency = _detect_currency(text)

    # Look for common cost patterns in text
    rent_match = re.search(r"rent[:\s]*[\$\u20ac\u00a3]?\s*([\d,]+)", text, re.IGNORECASE)
    if rent_match:
        profile.rent_studio_usd = _to_usd(_extract_number(rent_match.group(1)), profile.currency, rates)
        profile.rent_shared_usd = round(profile.rent_studio_usd * 0.6, 2)

    transport_match = re.search(r"(?:transport|metro|bus)\s*(?:pass)?[:\s]*[\$\u20ac\u00a3]?\s*([\d,]+)", text, re.IGNORECASE)
    if transport_match:
        profile.transport_pass_usd = _to_usd(_extract_number(transport_match.group(1)), profile.currency, rates)

    if profile.city or profile.rent_studio_usd > 0:
        profiles.append(profile)

    return profiles
