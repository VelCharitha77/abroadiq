"""Side-by-side destination comparison routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from db.mongo_client import get_destination, get_reviews_for_destination
from utils.budget_calculator import compare_budgets

logger = logging.getLogger(__name__)

bp = Blueprint("compare", __name__)


@bp.route("/api/compare", methods=["POST"])
def compare_destinations():
    """Compare two or more destinations side-by-side.

    Pulls structured data from MongoDB for each city, computes budget
    comparisons, and returns a unified comparison object.

    Request JSON:
        cities (list[str], required): List of city slugs to compare
            (min 2, max 5).
        lifestyle (str, optional): Budget lifestyle level. One of
            "budget", "moderate", "comfortable". Defaults to "moderate".

    Returns:
        JSON with per-city data (cost, visa, reviews), budget comparison,
        and a summary highlighting key differences.
    """
    try:
        data = request.get_json() or {}

        cities = data.get("cities")
        if not cities:
            return jsonify({"error": "Missing required field: cities"}), 400

        if not isinstance(cities, list) or not all(isinstance(c, str) for c in cities):
            return jsonify({"error": "cities must be a list of strings"}), 400

        if len(cities) < 2:
            return jsonify({"error": "At least 2 cities are required for comparison"}), 400

        if len(cities) > 5:
            return jsonify({"error": "Maximum 5 cities can be compared at once"}), 400

        lifestyle = data.get("lifestyle", "moderate")
        if lifestyle not in ("budget", "moderate", "comfortable"):
            return jsonify({
                "error": "lifestyle must be one of: budget, moderate, comfortable",
            }), 400

        logger.info("Comparison request: cities=%s lifestyle=%s", cities, lifestyle)

        # Gather destination data for each city
        destinations = {}
        not_found = []
        for slug in cities:
            dest = get_destination(slug)
            if not dest:
                not_found.append(slug)
                continue

            reviews = get_reviews_for_destination(slug, limit=5)
            positive_reviews = sum(
                1 for r in reviews
                if r.get("sentiment") in ("positive", "mostly_positive")
            )

            destinations[slug] = {
                "city": dest.get("city", slug.replace("-", " ").title()),
                "country": dest.get("country", ""),
                "cost_profile": dest.get("cost_profile", {}),
                "visa_requirements": dest.get("visa_requirements", {}),
                "review_count": len(reviews),
                "positive_review_ratio": (
                    round(positive_reviews / len(reviews), 2) if reviews else None
                ),
                "top_reviews": [
                    {
                        "title": r.get("title", ""),
                        "sentiment": r.get("sentiment", ""),
                        "source_type": r.get("source_type", ""),
                    }
                    for r in reviews[:3]
                ],
            }

        if not_found and not destinations:
            return jsonify({
                "error": "No destinations found",
                "not_found": not_found,
            }), 404

        # Compute budget comparisons for found cities
        found_slugs = list(destinations.keys())
        budget_comparison = compare_budgets(found_slugs, lifestyle)

        # Build a summary of key differences
        summary = _build_comparison_summary(destinations, budget_comparison)

        return jsonify({
            "destinations": destinations,
            "budget_comparison": budget_comparison,
            "summary": summary,
            "not_found": not_found,
            "lifestyle": lifestyle,
        }), 200

    except Exception as e:
        logger.error("Comparison failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500


def _build_comparison_summary(
    destinations: dict,
    budget_comparison: dict,
) -> dict:
    """Build a structured summary highlighting key differences."""
    cheapest = budget_comparison.get("cheapest")
    most_expensive = budget_comparison.get("most_expensive")

    city_names = {
        slug: info["city"] for slug, info in destinations.items()
    }

    # Determine which city has the best review sentiment
    best_reviewed = None
    best_ratio = -1.0
    for slug, info in destinations.items():
        ratio = info.get("positive_review_ratio")
        if ratio is not None and ratio > best_ratio:
            best_ratio = ratio
            best_reviewed = slug

    summary = {
        "cheapest_city": city_names.get(cheapest, cheapest) if cheapest else None,
        "most_expensive_city": (
            city_names.get(most_expensive, most_expensive) if most_expensive else None
        ),
        "best_reviewed_city": (
            city_names.get(best_reviewed, best_reviewed) if best_reviewed else None
        ),
        "city_count": len(destinations),
    }

    # Add monthly cost spread if available
    budget_cities = budget_comparison.get("cities", {})
    monthly_costs = {}
    for slug, budget_data in budget_cities.items():
        if "error" not in budget_data:
            monthly_costs[slug] = budget_data.get("monthly", {}).get("total", 0)

    if monthly_costs:
        cost_values = list(monthly_costs.values())
        summary["monthly_cost_range"] = {
            "min": round(min(cost_values), 2),
            "max": round(max(cost_values), 2),
            "spread": round(max(cost_values) - min(cost_values), 2),
        }

    return summary
