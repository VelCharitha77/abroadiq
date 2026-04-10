"""LLM-as-Judge — evaluates recommendation quality before delivery.

Scores each recommendation on configured criteria (accuracy, relevance,
budget_realism, visa_feasibility, safety_awareness). Regenerates if below threshold.
"""

from __future__ import annotations

import json
import logging
import time
from typing import Any, Dict, List, Optional

from langchain_core.messages import HumanMessage, SystemMessage

from config import config
from core.moe_router import route, get_llm, get_escalation_model
from core import mlflow_logger

logger = logging.getLogger(__name__)

_JUDGE_SYSTEM_PROMPT = """You are a quality evaluator for study abroad recommendations.
You assess recommendations given to university students planning to study abroad.

Score each criterion from 0.0 to 1.0:
- accuracy: Are stated facts (costs, visa requirements, program details) consistent with provided context data?
- relevance: Does this recommendation match the student's stated preferences (major, budget, language, region)?
- budget_realism: Is the monthly cost estimate realistic? Does it account for rent, food, transport, tuition?
- visa_feasibility: Does it account for the student's nationality and destination visa requirements?
- safety_awareness: Does it mention relevant safety considerations without being alarmist?

Respond ONLY with valid JSON in this exact format:
{
  "scores": {
    "accuracy": 0.0,
    "relevance": 0.0,
    "budget_realism": 0.0,
    "visa_feasibility": 0.0,
    "safety_awareness": 0.0
  },
  "average_score": 0.0,
  "feedback": "Brief explanation of scores and any issues found",
  "pass": true
}

Set "pass" to true if average_score >= THRESHOLD, false otherwise."""


def judge_recommendation(
    recommendation: Dict[str, Any],
    student_profile: Dict[str, Any],
    context_data: Dict[str, Any],
    threshold: Optional[float] = None,
) -> Dict[str, Any]:
    """Evaluate a single recommendation with the LLM judge.

    Args:
        recommendation: The recommendation dict to evaluate.
        student_profile: The student's profile/preferences.
        context_data: Supporting data (costs, visa info, program details).
        threshold: Minimum average score to pass. Defaults to config.judge_min_score.

    Returns:
        Dict with scores, average_score, feedback, pass, model_used, latency_ms.
    """
    if not config.judge_enabled:
        return {
            "scores": {c: 1.0 for c in config.judge_criteria},
            "average_score": 1.0,
            "feedback": "Judge disabled — auto-pass",
            "pass": True,
            "model_used": "none",
            "latency_ms": 0,
        }

    threshold = threshold or config.judge_min_score
    start = time.perf_counter()

    # Route to judge model
    routing = route(task_type="judge", complexity_estimate="high")
    llm = get_llm(routing.model_name, temperature=0.1, max_tokens=1000)

    # Build evaluation prompt
    eval_prompt = f"""Evaluate this study abroad recommendation:

STUDENT PROFILE:
- Major: {student_profile.get('major', 'Unknown')}
- Monthly Budget: ${student_profile.get('budget_monthly', 'Unknown')}
- Languages: {', '.join(student_profile.get('languages', ['English']))}
- Preferred Region: {student_profile.get('preferred_region', 'Any')}
- Nationality: {student_profile.get('nationality', 'Unknown')}
- Interests: {', '.join(student_profile.get('interests', []))}

RECOMMENDATION:
- Destination: {recommendation.get('city', '')}, {recommendation.get('country', '')}
- Match Score: {recommendation.get('match_score', 'N/A')}
- Explanation: {recommendation.get('explanation', 'N/A')}
- Monthly Cost Estimate: ${recommendation.get('estimated_monthly_cost', 'N/A')}
- Visa Type: {recommendation.get('visa_type', 'N/A')}
- Program: {recommendation.get('program_name', 'N/A')}

CONTEXT DATA (ground truth):
- Actual Monthly Cost (moderate): ${context_data.get('cost_moderate', 'N/A')}
- Actual Visa Requirements: {context_data.get('visa_requirements', 'N/A')}
- Available Programs: {context_data.get('programs', 'N/A')}
- Student Reviews Sentiment: {context_data.get('review_sentiment', 'N/A')}
- Safety Notes: {context_data.get('safety_notes', 'N/A')}

THRESHOLD: {threshold}

Evaluate and return JSON scores."""

    messages = [
        SystemMessage(content=_JUDGE_SYSTEM_PROMPT),
        HumanMessage(content=eval_prompt),
    ]

    response = llm.invoke(messages)
    latency_ms = (time.perf_counter() - start) * 1000

    # Parse JSON response
    try:
        # Extract JSON from response
        response_text = response.content
        # Handle markdown code blocks
        if "```json" in response_text:
            response_text = response_text.split("```json")[1].split("```")[0]
        elif "```" in response_text:
            response_text = response_text.split("```")[1].split("```")[0]

        result = json.loads(response_text.strip())
    except (json.JSONDecodeError, IndexError) as e:
        logger.warning("Judge returned invalid JSON: %s", e)
        result = {
            "scores": {c: 0.5 for c in config.judge_criteria},
            "average_score": 0.5,
            "feedback": f"Judge response parsing failed: {str(e)}",
            "pass": False,
        }

    # Ensure all criteria are present
    scores = result.get("scores", {})
    for criterion in config.judge_criteria:
        if criterion not in scores:
            scores[criterion] = 0.5

    avg = sum(scores.values()) / max(len(scores), 1)
    result["scores"] = scores
    result["average_score"] = round(avg, 3)
    result["pass"] = avg >= threshold
    result["model_used"] = routing.model_name
    result["latency_ms"] = round(latency_ms, 1)

    # Log to MLFlow
    mlflow_logger.track_llm_call(
        model=routing.model_name,
        task_type="judge",
        latency_ms=latency_ms,
        extra_metrics={f"judge_{k}": v for k, v in scores.items()},
        extra_params={"judge_threshold": threshold, "judge_pass": result["pass"]},
    )

    logger.info(
        "Judge verdict: avg=%.2f pass=%s model=%s latency=%.0fms",
        avg, result["pass"], routing.model_name, latency_ms,
    )
    return result


def judge_with_retry(
    recommendation: Dict[str, Any],
    student_profile: Dict[str, Any],
    context_data: Dict[str, Any],
    regenerate_fn=None,
) -> tuple[Dict[str, Any], Dict[str, Any]]:
    """Judge a recommendation and retry if it fails.

    If the judge score is below threshold, regenerates the recommendation
    (optionally escalating to a stronger model) up to JUDGE_MAX_RETRIES times.

    Args:
        recommendation: The recommendation to evaluate.
        student_profile: Student profile.
        context_data: Ground truth context data.
        regenerate_fn: Optional callable(recommendation, model_name) -> new_recommendation.

    Returns:
        Tuple of (final_recommendation, judge_result).
    """
    max_retries = config.judge_max_retries
    current_rec = recommendation
    current_model = None

    for attempt in range(max_retries + 1):
        result = judge_recommendation(current_rec, student_profile, context_data)

        if result["pass"]:
            result["retry_count"] = attempt
            return current_rec, result

        logger.info(
            "Judge failed (attempt %d/%d, score=%.2f), %s",
            attempt + 1, max_retries + 1, result["average_score"],
            "retrying..." if attempt < max_retries else "giving up",
        )

        if attempt < max_retries and regenerate_fn:
            # Try to escalate model
            if current_model:
                next_model = get_escalation_model(current_model)
                if next_model:
                    current_model = next_model
                    logger.info("Escalating to model: %s", current_model)

            current_rec = regenerate_fn(current_rec, current_model)

    result["retry_count"] = max_retries
    return current_rec, result
