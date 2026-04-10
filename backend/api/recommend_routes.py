"""Personalized recommendation routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from core.recommender import recommend_for_user

logger = logging.getLogger(__name__)

bp = Blueprint("recommend", __name__)


@bp.route("/api/recommend", methods=["POST"])
def get_recommendations():
    """Get personalized destination recommendations for a student.

    Request JSON:
        user_id (str, required): The student's unique identifier.

    Returns:
        JSON with ranked recommendations including match scores,
        explanations, highlights, and judge quality scores.
    """
    try:
        data = request.get_json() or {}

        user_id = data.get("user_id")
        if not user_id:
            return jsonify({"error": "Missing required field: user_id"}), 400

        if not isinstance(user_id, str):
            return jsonify({"error": "user_id must be a string"}), 400

        logger.info("Recommendation request for user: %s", user_id)

        result = recommend_for_user(user_id)

        if "error" in result and not result.get("recommendations"):
            return jsonify(result), 404

        return jsonify(result), 200

    except Exception as e:
        logger.error("Recommendation failed for request: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
