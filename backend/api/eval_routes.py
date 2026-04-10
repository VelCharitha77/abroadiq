"""RAGAS / MLFlow evaluation dashboard routes for AbroadIQ."""

from flask import Blueprint, request, jsonify
import logging

from core.ragas_eval import run_evaluation
from db.mongo_client import get_latest_eval_results

logger = logging.getLogger(__name__)

bp = Blueprint("eval", __name__)


@bp.route("/api/eval", methods=["GET"])
def get_eval_dashboard():
    """Retrieve evaluation metrics dashboard data.

    Returns the most recent RAGAS evaluation results stored in MongoDB,
    including per-question scores and aggregate metrics.

    Query parameters:
        limit (int, optional): Number of recent eval runs to return.
            Defaults to 10, max 50.

    Returns:
        JSON with a list of evaluation runs, each containing aggregate
        metrics (faithfulness, answer_relevancy, context_precision,
        context_recall), sample size, latency, and individual results.
    """
    try:
        try:
            limit = int(request.args.get("limit", 10))
            limit = max(1, min(limit, 50))
        except (ValueError, TypeError):
            limit = 10

        results = get_latest_eval_results(limit=limit)

        logger.info("Eval dashboard request: limit=%d -> %d results", limit, len(results))

        return jsonify({
            "eval_runs": results,
            "count": len(results),
        }), 200

    except Exception as e:
        logger.error("Eval dashboard failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500


@bp.route("/api/eval/run", methods=["POST"])
def trigger_evaluation():
    """Trigger a new RAGAS evaluation run.

    Request JSON:
        sample_size (int, optional): Number of evaluation questions to use.
            Defaults to the configured sample size.

    Returns:
        JSON with aggregate metrics, individual question results, and
        evaluation metadata.
    """
    try:
        data = request.get_json() or {}

        sample_size = data.get("sample_size")
        if sample_size is not None:
            try:
                sample_size = int(sample_size)
                if sample_size < 1:
                    return jsonify({"error": "sample_size must be a positive integer"}), 400
            except (ValueError, TypeError):
                return jsonify({"error": "sample_size must be an integer"}), 400

        logger.info("Evaluation run triggered: sample_size=%s", sample_size)

        result = run_evaluation(sample_size=sample_size)

        if result.get("status") == "disabled":
            return jsonify({
                "status": "disabled",
                "message": "RAGAS evaluation is disabled in configuration",
            }), 200

        return jsonify(result), 200

    except Exception as e:
        logger.error("Evaluation run failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
