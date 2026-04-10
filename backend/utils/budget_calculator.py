"""Budget calculation and cost estimation for AbroadIQ.

Combines scraped cost data with exchange rates for personalized estimates.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

import httpx

from config import config
from db import mongo_client

logger = logging.getLogger(__name__)

_exchange_rates: Optional[Dict[str, float]] = None
_rates_fetched_at: float = 0
_RATES_TTL = 3600  # 1 hour


def get_exchange_rates() -> Dict[str, float]:
    """Fetch current exchange rates from API, cached for 1 hour."""
    global _exchange_rates, _rates_fetched_at

    if _exchange_rates and (time.time() - _rates_fetched_at) < _RATES_TTL:
        return _exchange_rates

    try:
        with httpx.Client(timeout=10) as client:
            response = client.get(config.budget_exchange_rate_api)
            response.raise_for_status()
            data = response.json()
            _exchange_rates = data.get("rates", {})
            _rates_fetched_at = time.time()
            logger.info("Fetched %d exchange rates", len(_exchange_rates))
            return _exchange_rates
    except Exception as e:
        logger.warning("Failed to fetch exchange rates: %s, using fallback", e)
        _exchange_rates = {
            "EUR": 0.92, "GBP": 0.79, "JPY": 149.5, "KRW": 1320.0,
            "AUD": 1.53, "CAD": 1.35, "CHF": 0.88, "SEK": 10.5,
            "NOK": 10.8, "DKK": 6.85, "PLN": 4.0, "CZK": 22.8,
            "HUF": 358.0, "BRL": 4.95, "THB": 35.5, "INR": 83.0,
            "CNY": 7.2, "SGD": 1.34, "NZD": 1.65, "TRY": 32.0,
        }
        return _exchange_rates


def convert_currency(amount: float, from_currency: str, to_currency: str = "USD") -> float:
    """Convert an amount between currencies."""
    if from_currency == to_currency:
        return amount

    rates = get_exchange_rates()

    # Convert to USD first (rates are USD-based)
    if from_currency != "USD":
        rate = rates.get(from_currency, 1.0)
        amount_usd = amount / rate if rate > 0 else amount
    else:
        amount_usd = amount

    # Convert from USD to target
    if to_currency != "USD":
        rate = rates.get(to_currency, 1.0)
        return round(amount_usd * rate, 2)

    return round(amount_usd, 2)


def estimate_budget(
    city_slug: str,
    lifestyle: str = "moderate",
    duration_months: int = 5,
    include_flights: bool = True,
    include_visa: bool = True,
    home_city: Optional[str] = None,
) -> Dict[str, Any]:
    """Estimate total study abroad budget for a city.

    Args:
        city_slug: Destination city slug.
        lifestyle: budget, moderate, or comfortable.
        duration_months: Length of stay.
        include_flights: Include round-trip flight estimate.
        include_visa: Include visa fees.
        home_city: For flight cost estimation.

    Returns:
        Detailed budget breakdown with monthly and total estimates.
    """
    dest = mongo_client.get_destination(city_slug)
    if not dest:
        return {"error": f"Destination not found: {city_slug}"}

    cost_profile = dest.get("cost_profile", {})
    visa_info = dest.get("visa_requirements", {})
    city = dest.get("city", city_slug.replace("-", " ").title())
    country = dest.get("country", "")

    # Monthly costs based on lifestyle
    if lifestyle == "budget":
        rent = cost_profile.get("rent_shared_usd", 500)
        food = cost_profile.get("groceries_monthly_usd", 200) + (cost_profile.get("dining_out_meal_usd", 8) * 4)
        entertainment = 50
    elif lifestyle == "comfortable":
        rent = cost_profile.get("rent_studio_usd", 900)
        food = cost_profile.get("groceries_monthly_usd", 200) + (cost_profile.get("dining_out_meal_usd", 8) * 20)
        entertainment = 300
    else:  # moderate
        rent = cost_profile.get("rent_shared_usd", 600)
        food = cost_profile.get("groceries_monthly_usd", 200) + (cost_profile.get("dining_out_meal_usd", 8) * 12)
        entertainment = 150

    transport = cost_profile.get("transport_pass_usd", 50)
    utilities = cost_profile.get("utilities_monthly_usd", 80)
    internet = cost_profile.get("internet_monthly_usd", 30)
    insurance = _estimate_insurance(country)
    phone = 20  # Approximate

    monthly_total = rent + food + transport + utilities + internet + entertainment + insurance + phone

    # One-time costs
    flights = _estimate_flights(country) if include_flights else 0
    visa_fee = visa_info.get("cost_usd", 100) if include_visa else 0
    setup_costs = 300  # First month extras (bedding, kitchen, etc.)

    total_one_time = flights + visa_fee + setup_costs
    total_cost = (monthly_total * duration_months) + total_one_time

    breakdown = {
        "city": city,
        "country": country,
        "lifestyle": lifestyle,
        "duration_months": duration_months,
        "currency": "USD",
        "monthly": {
            "rent": round(rent, 2),
            "food_groceries": round(cost_profile.get("groceries_monthly_usd", 200), 2),
            "food_dining_out": round(food - cost_profile.get("groceries_monthly_usd", 200), 2),
            "transport": round(transport, 2),
            "utilities": round(utilities, 2),
            "internet": round(internet, 2),
            "entertainment": round(entertainment, 2),
            "health_insurance": round(insurance, 2),
            "phone": round(phone, 2),
            "total": round(monthly_total, 2),
        },
        "one_time": {
            "round_trip_flights": round(flights, 2),
            "visa_fees": round(visa_fee, 2),
            "setup_costs": round(setup_costs, 2),
            "total": round(total_one_time, 2),
        },
        "total_cost": round(total_cost, 2),
        "savings_needed": {
            "if_save_3_months": round(total_cost / 3, 2),
            "if_save_6_months": round(total_cost / 6, 2),
            "if_save_12_months": round(total_cost / 12, 2),
        },
    }

    logger.info(
        "Budget estimate for %s (%s, %d months): $%.2f/month, $%.2f total",
        city, lifestyle, duration_months, monthly_total, total_cost,
    )
    return breakdown


def compare_budgets(
    city_slugs: List[str],
    lifestyle: str = "moderate",
) -> Dict[str, Any]:
    """Compare budgets across multiple cities."""
    comparisons = {}
    for slug in city_slugs:
        comparisons[slug] = estimate_budget(slug, lifestyle)

    # Find cheapest/most expensive
    valid = {k: v for k, v in comparisons.items() if "error" not in v}
    if valid:
        cheapest = min(valid, key=lambda k: valid[k]["monthly"]["total"])
        most_expensive = max(valid, key=lambda k: valid[k]["monthly"]["total"])
    else:
        cheapest = most_expensive = None

    return {
        "cities": comparisons,
        "cheapest": cheapest,
        "most_expensive": most_expensive,
        "lifestyle": lifestyle,
    }


def _estimate_flights(country: str) -> float:
    """Rough flight cost estimate based on destination region."""
    # Approximate round-trip from US East Coast
    regions = {
        "europe_west": ["France", "UK", "Germany", "Spain", "Italy", "Netherlands",
                        "Belgium", "Ireland", "Portugal", "Switzerland", "Austria"],
        "europe_east": ["Czech Republic", "Poland", "Hungary", "Romania", "Croatia",
                        "Greece", "Turkey", "Bulgaria"],
        "scandinavia": ["Sweden", "Denmark", "Norway", "Finland", "Iceland"],
        "asia_east": ["Japan", "South Korea", "China", "Taiwan", "Hong Kong"],
        "asia_south": ["Thailand", "Singapore", "India", "Vietnam"],
        "oceania": ["Australia", "New Zealand"],
        "latin_america": ["Mexico", "Brazil", "Argentina", "Chile", "Colombia",
                         "Peru", "Costa Rica", "Ecuador"],
        "canada": ["Canada"],
    }
    costs = {
        "europe_west": 800, "europe_east": 700, "scandinavia": 900,
        "asia_east": 1200, "asia_south": 1000, "oceania": 1500,
        "latin_america": 600, "canada": 400,
    }

    for region, countries in regions.items():
        if country in countries:
            return costs.get(region, 1000)
    return 1000  # Default


def _estimate_insurance(country: str) -> float:
    """Estimate monthly health insurance cost."""
    # Rough estimates by region
    if country in ["France", "Germany", "UK", "Netherlands", "Sweden", "Denmark", "Norway"]:
        return 80  # Often included in student fees in EU
    elif country in ["USA", "Australia", "Canada", "Switzerland"]:
        return 150
    elif country in ["Japan", "South Korea", "Singapore"]:
        return 100
    else:
        return 60
