"""Student profile management routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from db.mongo_client import save_user_profile, get_user_profile

logger = logging.getLogger(__name__)

bp = Blueprint("user", __name__)

VALID_PROFILE_FIELDS = {
    "name", "email", "university", "major", "year",
    "gpa", "budget_monthly", "preferred_region", "preferred_climate",
    "interests", "languages", "home_country", "citizenship",
    "travel_experience", "dietary_restrictions", "accessibility_needs",
    "start_semester", "duration_months",
}


@bp.route("/api/user/profile", methods=["POST"])
def save_profile():
    """Save or update a student profile.

    Request JSON:
        user_id (str, required): Unique student identifier.
        Additional fields (all optional):
            name (str): Student's full name.
            email (str): Contact email.
            university (str): Home university.
            major (str): Field of study.
            year (str): Academic year (freshman, sophomore, etc.).
            gpa (float): Grade point average.
            budget_monthly (int): Monthly budget in USD.
            preferred_region (str): Preferred study abroad region.
            preferred_climate (str): Climate preference.
            interests (list[str]): Personal interests and hobbies.
            languages (list[str]): Languages spoken.
            home_country (str): Country of residence.
            citizenship (str): Citizenship / passport country.
            travel_experience (str): Prior travel experience level.
            dietary_restrictions (list[str]): Dietary needs.
            accessibility_needs (str): Accessibility requirements.
            start_semester (str): Target semester (e.g. "Fall 2026").
            duration_months (int): Desired exchange duration.

    Returns:
        JSON confirmation with the saved profile data.
    """
    try:
        data = request.get_json() or {}

        user_id = data.get("user_id")
        if not user_id:
            return jsonify({"error": "Missing required field: user_id"}), 400

        if not isinstance(user_id, str):
            return jsonify({"error": "user_id must be a string"}), 400

        # Extract only recognized profile fields
        profile = {}
        for field in VALID_PROFILE_FIELDS:
            if field in data:
                profile[field] = data[field]

        if not profile:
            return jsonify({
                "error": "No valid profile fields provided",
                "valid_fields": sorted(VALID_PROFILE_FIELDS),
            }), 400

        # Basic type validation
        if "interests" in profile and not isinstance(profile["interests"], list):
            return jsonify({"error": "interests must be a list of strings"}), 400

        if "languages" in profile and not isinstance(profile["languages"], list):
            return jsonify({"error": "languages must be a list of strings"}), 400

        if "budget_monthly" in profile:
            try:
                profile["budget_monthly"] = int(profile["budget_monthly"])
            except (ValueError, TypeError):
                return jsonify({"error": "budget_monthly must be an integer"}), 400

        if "gpa" in profile:
            try:
                profile["gpa"] = float(profile["gpa"])
            except (ValueError, TypeError):
                return jsonify({"error": "gpa must be a number"}), 400

        if "duration_months" in profile:
            try:
                profile["duration_months"] = int(profile["duration_months"])
            except (ValueError, TypeError):
                return jsonify({"error": "duration_months must be an integer"}), 400

        logger.info("Saving profile for user: %s (fields: %s)", user_id, list(profile.keys()))

        save_user_profile(user_id, profile)

        # Return the full saved profile
        saved = get_user_profile(user_id)

        return jsonify({
            "status": "saved",
            "user_id": user_id,
            "profile": saved,
        }), 200

    except Exception as e:
        logger.error("Profile save failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500


@bp.route("/api/user/profile/<user_id>", methods=["GET"])
def get_profile(user_id):
    """Retrieve a student profile by user ID.

    Path parameters:
        user_id (str): The student's unique identifier.

    Returns:
        JSON with the student's profile data, or 404 if not found.
    """
    try:
        if not user_id:
            return jsonify({"error": "user_id is required"}), 400

        profile = get_user_profile(user_id)
        if not profile:
            return jsonify({"error": "Profile not found", "user_id": user_id}), 404

        logger.info("Retrieved profile for user: %s", user_id)

        return jsonify({"user_id": user_id, "profile": profile}), 200

    except Exception as e:
        logger.error("Profile retrieval failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
