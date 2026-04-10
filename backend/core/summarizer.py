"""LangChain summarization chains for AbroadIQ.

Model selected by MoE router. Chain type varies by source:
- Reddit threads: map_reduce (many comments → single summary)
- Blog posts: refine (preserve narrative arc)
- Cost data: stuff (structured, small)
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

from langchain_core.documents import Document
from langchain.chains.summarize import load_summarize_chain
from langchain_core.prompts import PromptTemplate

from config import config
from core.moe_router import route, get_llm
from core import mlflow_logger
from db import mongo_client

logger = logging.getLogger(__name__)

# Source-specific chain types
_SOURCE_CHAIN_TYPES = {
    "reddit": "map_reduce",
    "blog": "refine",
    "cost": "stuff",
    "university": "stuff",
    "visa": "stuff",
}

_MAP_PROMPT = PromptTemplate(
    template="""Summarize the following student study abroad content. Focus on practical information
that would help a student decide whether to study in this destination. Include specific details about
costs, quality of life, academics, and student experiences.

Content:
{text}

Summary:""",
    input_variables=["text"],
)

_COMBINE_PROMPT = PromptTemplate(
    template="""Combine the following summaries about studying abroad into a single comprehensive summary.
Organize by key themes: academics, cost of living, student life, visa/logistics, and pros/cons.
Be specific with numbers and details. Write in a helpful, conversational tone for a university student.

Summaries:
{text}

Combined Summary:""",
    input_variables=["text"],
)

_REFINE_PROMPT = PromptTemplate(
    template="""You're building a comprehensive study abroad guide. Here's what we have so far:

Existing summary:
{existing_answer}

New information to incorporate:
{text}

Update the summary to include this new information. Maintain a narrative flow and include
specific, actionable details for students planning to study abroad.

Updated Summary:""",
    input_variables=["existing_answer", "text"],
)


def summarize_documents(
    documents: List[Dict[str, Any]],
    source_type: str,
    destination_slug: Optional[str] = None,
) -> Dict[str, Any]:
    """Summarize a list of documents using MoE-selected model.

    Args:
        documents: List of dicts with 'text' or 'content' field.
        source_type: Category (reddit, blog, cost, university, visa).
        destination_slug: Optional destination for storing the summary.

    Returns:
        Dict with summary, model_used, token_count, latency, chain_type.
    """
    start = time.perf_counter()

    # Get texts from documents
    texts = []
    for doc in documents:
        text = doc.get("text") or doc.get("content") or doc.get("full_text") or doc.get("body") or ""
        if text.strip():
            texts.append(text)

    if not texts:
        return {
            "summary": "",
            "model_used": "",
            "token_count": 0,
            "latency_ms": 0,
            "chain_type": "",
        }

    # Route to optimal model
    total_length = sum(len(t) for t in texts)
    routing = route(
        task_type="summarize",
        content_length=total_length,
        complexity_estimate="high" if total_length > 10000 else "medium",
    )

    llm = get_llm(
        routing.model_name,
        temperature=config.summary_temperature,
        max_tokens=config.summary_max_tokens,
    )

    # Select chain type based on source
    chain_type = _SOURCE_CHAIN_TYPES.get(source_type, config.summarization_chain_type)

    # Build LangChain documents
    lc_docs = [Document(page_content=t) for t in texts]

    # Create and run chain
    chain_kwargs = {}
    if chain_type == "map_reduce":
        chain_kwargs = {
            "map_prompt": _MAP_PROMPT,
            "combine_prompt": _COMBINE_PROMPT,
        }
    elif chain_type == "refine":
        chain_kwargs = {
            "question_prompt": _MAP_PROMPT,
            "refine_prompt": _REFINE_PROMPT,
        }

    chain = load_summarize_chain(
        llm,
        chain_type=chain_type,
        **chain_kwargs,
    )

    result = chain.invoke({"input_documents": lc_docs})
    summary_text = result.get("output_text", "")

    latency_ms = (time.perf_counter() - start) * 1000
    token_count = len(summary_text.split())  # Approximate

    # Store summary in MongoDB
    if destination_slug:
        mongo_client.save_summary({
            "destination_slug": destination_slug,
            "source_type": source_type,
            "summary": summary_text,
            "model_used": routing.model_name,
            "chain_type": chain_type,
            "document_count": len(texts),
            "token_count": token_count,
            "latency_ms": latency_ms,
        })

    # Log to MLFlow
    mlflow_logger.track_llm_call(
        model=routing.model_name,
        task_type="summarize",
        completion_tokens=token_count,
        latency_ms=latency_ms,
        extra_params={
            "chain_type": chain_type,
            "source_type": source_type,
            "doc_count": len(texts),
        },
    )

    output = {
        "summary": summary_text,
        "model_used": routing.model_name,
        "token_count": token_count,
        "latency_ms": round(latency_ms, 1),
        "chain_type": chain_type,
    }

    logger.info(
        "Summarized %d docs (%s): model=%s chain=%s tokens=%d latency=%.0fms",
        len(texts), source_type, routing.model_name, chain_type, token_count, latency_ms,
    )
    return output


def summarize_for_destination(
    destination_slug: str,
    source_types: Optional[List[str]] = None,
) -> Dict[str, Any]:
    """Generate a comprehensive summary for a destination from all sources.

    Fetches reviews and data from MongoDB, summarizes each source type,
    then combines into a master summary.
    """
    if source_types is None:
        source_types = ["reddit", "blog", "university", "cost", "visa"]

    summaries = {}
    for st in source_types:
        reviews = mongo_client.get_reviews_for_destination(destination_slug, limit=50)
        if reviews:
            result = summarize_documents(reviews, st, destination_slug)
            if result["summary"]:
                summaries[st] = result

    # Combine all summaries into a master summary
    if summaries:
        combined_texts = [
            {"text": f"[{st.upper()}] {s['summary']}"}
            for st, s in summaries.items()
        ]
        master = summarize_documents(combined_texts, "combined", destination_slug)
        return {
            "master_summary": master["summary"],
            "source_summaries": {st: s["summary"] for st, s in summaries.items()},
            "models_used": {st: s["model_used"] for st, s in summaries.items()},
        }

    return {"master_summary": "", "source_summaries": {}, "models_used": {}}
