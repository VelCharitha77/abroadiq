"""Recommendation engine for AbroadIQ.

Combines student profile with the knowledge base to generate personalized,
quality-scored destination recommendations with explanations.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

from langchain_core.messages import HumanMessage, SystemMessage

from config import config
from core.vectorstore import get_vectorstore
from core.moe_router import route, get_llm
from core.llm_judge import judge_with_retry
from core import mlflow_logger
from db import mongo_client

logger = logging.getLogger(__name__)

_RECOMMEND_SYSTEM_PROMPT = """You are an expert study abroad advisor helping university students
find their ideal exchange destination. You combine data about programs, costs, visa requirements,
and student experiences to make personalized recommendations.

For each recommendation, provide:
1. A match score (0-100) based on how well it fits the student's profile
2. A personalized explanation (2-3 sentences) of why this destination is great for them
3. Key highlights (3-5 bullet points with specific details)
4. One honest caveat or consideration

Be specific with numbers, program names, and details. Be encouraging but honest.
Output valid JSON only."""


def recommend_for_user(user_id: str) -> Dict[str, Any]:
    """Generate personalized destination recommendations for a student.

    1. Load student profile from MongoDB
    2. Query vector store with profile-derived queries
    3. Retrieve candidates and pull structured data
    4. Score, rank, diversify
    5. Generate explanations
    6. Run through LLM judge
    7. Return ranked list with scores

    Returns:
        Dict with recommendations list, metadata, and processing stats.
    """
    start = time.perf_counter()

    # 1. Load student profile
    profile = mongo_client.get_user_profile(user_id)
    if not profile:
        return {"error": "User profile not found", "recommendations": []}

    with mlflow_logger.start_run(
        run_name=f"recommend-{user_id}",
        tags={"user_id": user_id, "major": profile.get("major", "")},
    ):
        # 2. Build profile-derived queries
        queries = _build_queries(profile)

        # 3. Retrieve candidates from vector store
        vs = get_vectorstore()
        all_results = []
        for query in queries:
            results = vs.similarity_search(
                query=query,
                top_k=config.recommend_top_k,
                country=profile.get("preferred_region"),
            )
            all_results.extend(results)

        # Deduplicate by destination
        candidates = _deduplicate_candidates(all_results)

        if not candidates:
            return {
                "recommendations": [],
                "metadata": {"query_count": len(queries), "candidates_found": 0},
            }

        # 4. Pull structured data from MongoDB and enrich candidates
        enriched = _enrich_candidates(candidates)

        # 5. Score and rank
        scored = _score_candidates(enriched, profile)

        # 6. Apply diversity factor
        diverse = _apply_diversity(scored, config.recommend_diversity_factor)

        # 7. Generate personalized explanations
        top_k = diverse[: config.recommend_top_k]
        explained = _generate_explanations(top_k, profile)

        # 8. Run through LLM judge
        final_recommendations = []
        for rec in explained:
            context_data = _build_context_data(rec)

            def regenerate(r, model=None):
                return _regenerate_recommendation(r, profile, model)

            judged_rec, judge_result = judge_with_retry(
                rec, profile, context_data, regenerate_fn=regenerate
            )
            judged_rec["judge_scores"] = judge_result["scores"]
            judged_rec["judge_average"] = judge_result["average_score"]
            judged_rec["judge_pass"] = judge_result["pass"]
            judged_rec["judge_feedback"] = judge_result.get("feedback", "")
            final_recommendations.append(judged_rec)

        # Sort by match_score descending
        final_recommendations.sort(key=lambda r: r.get("match_score", 0), reverse=True)

        latency_ms = (time.perf_counter() - start) * 1000

        # Store in MongoDB
        rec_doc = {
            "user_id": user_id,
            "recommendations": final_recommendations,
            "profile_snapshot": profile,
            "latency_ms": latency_ms,
            "candidate_count": len(candidates),
        }
        mongo_client.save_recommendation(rec_doc)

        mlflow_logger.log_metrics({
            "recommend_latency_ms": latency_ms,
            "recommend_candidates": len(candidates),
            "recommend_final_count": len(final_recommendations),
        })

        logger.info(
            "Generated %d recommendations for user=%s in %.1fs",
            len(final_recommendations), user_id, latency_ms / 1000,
        )

        return {
            "recommendations": final_recommendations,
            "metadata": {
                "user_id": user_id,
                "query_count": len(queries),
                "candidates_found": len(candidates),
                "latency_ms": round(latency_ms, 1),
            },
        }


def _build_queries(profile: Dict[str, Any]) -> List[str]:
    """Generate search queries from student profile."""
    queries = []
    major = profile.get("major", "")
    budget = profile.get("budget_monthly", "")
    region = profile.get("preferred_region", "")
    climate = profile.get("preferred_climate", "")
    interests = profile.get("interests", [])
    languages = profile.get("languages", [])

    if major and region:
        queries.append(f"exchange programs for {major} students in {region}")
    elif major:
        queries.append(f"best study abroad programs for {major} students")

    if budget:
        queries.append(f"affordable cities for students with ${budget} monthly budget")

    if climate:
        queries.append(f"student life in cities with {climate} climate")

    if interests:
        interest_str = ", ".join(interests[:3])
        queries.append(f"study abroad destinations known for {interest_str}")

    if languages and len(languages) > 1:
        # Non-English languages
        non_english = [l for l in languages if l.lower() != "english"]
        if non_english:
            queries.append(f"study abroad in {non_english[0]}-speaking countries")

    # Always add a general query
    queries.append("top rated study abroad destinations for university students")

    return queries


def _deduplicate_candidates(results: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Deduplicate search results by destination, keeping highest score."""
    seen: Dict[str, Dict[str, Any]] = {}
    for r in results:
        slug = r.get("destination_slug") or r.get("city", "").lower().replace(" ", "-")
        if not slug:
            continue
        existing = seen.get(slug)
        if not existing or r.get("score", 0) > existing.get("score", 0):
            seen[slug] = r
    return list(seen.values())


def _enrich_candidates(candidates: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
    """Pull structured data from MongoDB for each candidate."""
    enriched = []
    for candidate in candidates:
        slug = candidate.get("destination_slug", "")
        dest = mongo_client.get_destination(slug) if slug else None
        reviews = mongo_client.get_reviews_for_destination(slug, limit=5) if slug else []

        enriched_item = {
            **candidate,
            "destination_data": dest or {},
            "reviews": reviews,
            "cost_profile": (dest or {}).get("cost_profile", {}),
            "visa_requirements": (dest or {}).get("visa_requirements", {}),
        }
        enriched.append(enriched_item)

    return enriched


def _score_candidates(
    candidates: List[Dict[str, Any]],
    profile: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Score each candidate based on profile match."""
    budget = profile.get("budget_monthly", 2000)
    preferred_region = profile.get("preferred_region", "").lower()
    preferred_climate = profile.get("preferred_climate", "").lower()
    interests = [i.lower() for i in profile.get("interests", [])]
    languages = [l.lower() for l in profile.get("languages", ["english"])]

    for candidate in candidates:
        score = 50.0  # Base score from vector similarity
        vector_score = candidate.get("score", 0.5)
        score += vector_score * 20  # Up to 20 points from vector similarity

        # Budget match (up to 15 points)
        cost = candidate.get("cost_profile", {}).get("total_monthly_moderate", 0)
        if cost > 0 and budget > 0:
            if cost <= budget:
                score += 15 * (1 - cost / budget * 0.5)  # Cheaper = better
            else:
                score -= min(15, (cost - budget) / budget * 20)

        # Region match (up to 10 points)
        country = candidate.get("country", "").lower()
        city = candidate.get("city", "").lower()
        if preferred_region and (preferred_region in country or preferred_region in city):
            score += 10

        # Review sentiment (up to 5 points)
        reviews = candidate.get("reviews", [])
        positive = sum(1 for r in reviews if r.get("sentiment") in ("positive", "mostly_positive"))
        if reviews:
            score += (positive / len(reviews)) * 5

        candidate["match_score"] = round(min(max(score, 0), 100), 1)

    # Sort by match_score
    candidates.sort(key=lambda c: c.get("match_score", 0), reverse=True)
    return candidates


def _apply_diversity(
    candidates: List[Dict[str, Any]],
    diversity_factor: float,
) -> List[Dict[str, Any]]:
    """Apply diversity filtering — don't recommend too many cities from the same country."""
    if diversity_factor <= 0:
        return candidates

    max_per_country = max(2, int(config.recommend_top_k * (1 - diversity_factor)))
    country_counts: Dict[str, int] = {}
    diverse = []

    for candidate in candidates:
        country = candidate.get("country", "Unknown")
        count = country_counts.get(country, 0)
        if count < max_per_country:
            diverse.append(candidate)
            country_counts[country] = count + 1

    return diverse


def _generate_explanations(
    recommendations: List[Dict[str, Any]],
    profile: Dict[str, Any],
) -> List[Dict[str, Any]]:
    """Generate personalized explanation for each recommendation using LLM."""
    routing = route(task_type="recommend", complexity_estimate="high")
    llm = get_llm(routing.model_name, temperature=0.4, max_tokens=3000)

    # Build batch prompt
    rec_summaries = []
    for i, rec in enumerate(recommendations):
        rec_summaries.append(
            f"Destination {i + 1}: {rec.get('city', 'Unknown')}, {rec.get('country', 'Unknown')}\n"
            f"Match Score: {rec.get('match_score', 0)}\n"
            f"Monthly Cost: ${rec.get('cost_profile', {}).get('total_monthly_moderate', 'Unknown')}\n"
            f"Visa: {rec.get('visa_requirements', {}).get('visa_type', 'Unknown')}\n"
            f"Reviews: {len(rec.get('reviews', []))} student reviews"
        )

    prompt = f"""Generate personalized study abroad recommendations for this student.

STUDENT PROFILE:
- Major: {profile.get('major', 'Undeclared')}
- Budget: ${profile.get('budget_monthly', 2000)}/month
- Languages: {', '.join(profile.get('languages', ['English']))}
- Interests: {', '.join(profile.get('interests', []))}
- Preferred Region: {profile.get('preferred_region', 'Open to anywhere')}

DESTINATIONS TO EXPLAIN:
{chr(10).join(rec_summaries)}

For each destination, provide a JSON array with objects containing:
- "city": city name
- "match_score": score from above
- "explanation": 2-3 sentences of personalized explanation
- "highlights": array of 3-5 specific bullet points
- "caveat": one honest consideration

Return ONLY a JSON array."""

    messages = [
        SystemMessage(content=_RECOMMEND_SYSTEM_PROMPT),
        HumanMessage(content=prompt),
    ]

    response = llm.invoke(messages)

    # Parse response
    import json
    try:
        text = response.content
        if "```json" in text:
            text = text.split("```json")[1].split("```")[0]
        elif "```" in text:
            text = text.split("```")[1].split("```")[0]
        explanations = json.loads(text.strip())
    except (json.JSONDecodeError, IndexError):
        logger.warning("Failed to parse recommendation explanations, using fallback")
        explanations = []

    # Merge explanations back into recommendations
    for i, rec in enumerate(recommendations):
        if i < len(explanations):
            exp = explanations[i]
            rec["explanation"] = exp.get("explanation", f"{rec.get('city', 'This destination')} is a great match for your profile.")
            rec["highlights"] = exp.get("highlights", [])
            rec["caveat"] = exp.get("caveat", "")
        else:
            rec["explanation"] = f"{rec.get('city', 'This destination')} matches your study abroad preferences."
            rec["highlights"] = []
            rec["caveat"] = ""

    return recommendations


def _build_context_data(rec: Dict[str, Any]) -> Dict[str, Any]:
    """Build context data dict for the LLM judge."""
    cost_profile = rec.get("cost_profile", {})
    visa = rec.get("visa_requirements", {})
    reviews = rec.get("reviews", [])

    positive = sum(1 for r in reviews if r.get("sentiment") in ("positive", "mostly_positive"))
    sentiment = f"{positive}/{len(reviews)} positive" if reviews else "No reviews"

    return {
        "cost_moderate": cost_profile.get("total_monthly_moderate", "Unknown"),
        "visa_requirements": visa.get("visa_type", "Unknown"),
        "programs": rec.get("destination_data", {}).get("programs", "See database"),
        "review_sentiment": sentiment,
        "safety_notes": "Standard travel precautions apply",
    }


def _regenerate_recommendation(
    rec: Dict[str, Any],
    profile: Dict[str, Any],
    model_name: Optional[str] = None,
) -> Dict[str, Any]:
    """Regenerate a recommendation explanation (used when judge fails)."""
    model = model_name or config.primary_llm_model
    llm = get_llm(model, temperature=0.3, max_tokens=1000)

    prompt = f"""Improve this study abroad recommendation. The previous version was flagged for quality issues.

Student: {profile.get('major', '')} major, ${profile.get('budget_monthly', '')}/month budget
Destination: {rec.get('city', '')}, {rec.get('country', '')}

Write an improved, accurate, and helpful 2-3 sentence recommendation explanation.
Include specific program details, realistic cost estimates, and visa considerations.
Return ONLY the improved explanation text."""

    messages = [HumanMessage(content=prompt)]
    response = llm.invoke(messages)
    rec["explanation"] = response.content
    return rec
