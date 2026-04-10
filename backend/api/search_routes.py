"""Semantic search routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from core.vectorstore import get_vectorstore

logger = logging.getLogger(__name__)

bp = Blueprint("search", __name__)


@bp.route("/api/search", methods=["POST"])
def semantic_search():
    """Perform semantic similarity search over the knowledge base.

    Request JSON:
        query (str, required): Natural language search query.
        top_k (int, optional): Number of results to return, defaults to 5, max 50.
        source_type (str, optional): Filter by source type
            (university, visa, cost, reddit, blog).
        country (str, optional): Filter by country name.
        city (str, optional): Filter by city name.

    Returns:
        JSON with ranked search results including content, metadata,
        and similarity scores.
    """
    try:
        data = request.get_json() or {}

        query = data.get("query")
        if not query:
            return jsonify({"error": "Missing required field: query"}), 400

        if not isinstance(query, str) or len(query.strip()) == 0:
            return jsonify({"error": "query must be a non-empty string"}), 400

        try:
            top_k = int(data.get("top_k", 5))
            top_k = max(1, min(top_k, 50))
        except (ValueError, TypeError):
            top_k = 5

        source_type = data.get("source_type")
        country = data.get("country")
        city = data.get("city")

        logger.info(
            "Search: query=%r top_k=%d source_type=%s country=%s city=%s",
            query[:80], top_k, source_type, country, city,
        )

        vs = get_vectorstore()
        results = vs.similarity_search(
            query=query.strip(),
            top_k=top_k,
            source_type=source_type,
            country=country,
            city=city,
        )

        return jsonify({
            "query": query,
            "results": results,
            "count": len(results),
            "filters": {
                "source_type": source_type,
                "country": country,
                "city": city,
            },
        }), 200

    except Exception as e:
        logger.error("Search failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
