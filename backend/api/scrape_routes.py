"""Scraping pipeline trigger routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from core.scraper import scrape_sources_sync

logger = logging.getLogger(__name__)

bp = Blueprint("scrape", __name__)

VALID_CATEGORIES = ["university", "visa", "cost", "reddit", "blog"]


@bp.route("/api/scrape", methods=["POST"])
def trigger_scrape():
    """Trigger the scraping pipeline for a given category.

    Request JSON:
        category (str, required): One of university, visa, cost, reddit, blog.
        urls (list[str], optional): Specific URLs to scrape. Uses configured
            source URLs when omitted.

    Returns:
        JSON with scrape statistics (pages processed, items extracted, errors).
    """
    try:
        data = request.get_json() or {}

        category = data.get("category")
        if not category:
            return jsonify({"error": "Missing required field: category"}), 400

        if category not in VALID_CATEGORIES:
            return jsonify({
                "error": f"Invalid category: {category}. Must be one of {VALID_CATEGORIES}",
            }), 400

        urls = data.get("urls")
        if urls is not None:
            if not isinstance(urls, list) or not all(isinstance(u, str) for u in urls):
                return jsonify({"error": "urls must be a list of strings"}), 400

        logger.info("Scrape triggered: category=%s urls=%s", category, len(urls) if urls else "default")

        result = scrape_sources_sync(category, urls)

        return jsonify({
            "status": "completed",
            "category": category,
            "stats": result.to_dict(),
        }), 200

    except ValueError as e:
        logger.warning("Scrape validation error: %s", e)
        return jsonify({"error": str(e)}), 400

    except Exception as e:
        logger.error("Scrape failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
