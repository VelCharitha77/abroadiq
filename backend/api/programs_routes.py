"""Exchange program listing and filtering routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from db.mongo_client import get_programs

logger = logging.getLogger(__name__)

bp = Blueprint("programs", __name__)


@bp.route("/api/programs", methods=["GET"])
def list_programs():
    """List and filter exchange programs with pagination.

    Query parameters:
        major (str, optional): Filter by eligible major (case-insensitive regex).
        country (str, optional): Filter by country (case-insensitive regex).
        budget_max (int, optional): Maximum tuition cost in USD.
        page (int, optional): Page number, defaults to 1.
        limit (int, optional): Items per page, defaults to 20, max 100.

    Returns:
        JSON with programs list, pagination metadata, and total count.
    """
    try:
        major = request.args.get("major")
        country = request.args.get("country")

        budget_max = request.args.get("budget_max")
        if budget_max is not None:
            try:
                budget_max = int(budget_max)
            except (ValueError, TypeError):
                return jsonify({"error": "budget_max must be an integer"}), 400

        try:
            page = int(request.args.get("page", 1))
            if page < 1:
                page = 1
        except (ValueError, TypeError):
            page = 1

        try:
            limit = int(request.args.get("limit", 20))
            limit = max(1, min(limit, 100))
        except (ValueError, TypeError):
            limit = 20

        programs, total = get_programs(
            major=major,
            country=country,
            budget_max=budget_max,
            page=page,
            limit=limit,
        )

        total_pages = (total + limit - 1) // limit if total > 0 else 0

        logger.info(
            "Programs query: major=%s country=%s budget_max=%s page=%d -> %d results (total %d)",
            major, country, budget_max, page, len(programs), total,
        )

        return jsonify({
            "programs": programs,
            "pagination": {
                "page": page,
                "limit": limit,
                "total": total,
                "total_pages": total_pages,
                "has_next": page < total_pages,
                "has_prev": page > 1,
            },
        }), 200

    except Exception as e:
        logger.error("Programs listing failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
