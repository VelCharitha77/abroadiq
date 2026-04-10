"""RAGAS evaluation pipeline for AbroadIQ.

Evaluates the retrieval pipeline on faithfulness, answer relevancy,
context precision, and context recall. Logs to MLFlow and MongoDB.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

from config import config
from core.vectorstore import get_vectorstore
from core.moe_router import get_llm
from core import mlflow_logger
from db import mongo_client

logger = logging.getLogger(__name__)

# Synthetic Q&A pairs for evaluation
_EVAL_QUESTIONS = [
    {
        "question": "What are the cheapest European cities for American computer science students?",
        "ground_truth": "Cities like Prague, Budapest, Warsaw, and Lisbon offer affordable living costs for students, typically under $1000/month including rent.",
    },
    {
        "question": "What visa do Indian students need for Germany?",
        "ground_truth": "Indian students need a German Student Visa (National Visa Type D), requiring proof of admission, financial resources, health insurance, and usually a blocked account.",
    },
    {
        "question": "How much does a student apartment cost in Prague?",
        "ground_truth": "A shared apartment in Prague typically costs $300-500/month, while a studio apartment in the center costs $500-800/month.",
    },
    {
        "question": "What is student life like in Seoul for exchange students?",
        "ground_truth": "Seoul offers vibrant student life with excellent public transport, affordable street food, K-pop culture, and strong university communities at schools like KAIST, SNU, and Yonsei.",
    },
    {
        "question": "Which study abroad programs accept business majors in Barcelona?",
        "ground_truth": "Programs like CIEE Barcelona, CEA CAPA, and university exchange agreements with UPF and ESADE accept business students.",
    },
    {
        "question": "Is it safe for solo female students to study in Tokyo?",
        "ground_truth": "Tokyo is consistently rated as one of the safest major cities globally. Public transport runs late, violent crime is extremely rare, and solo travel is common.",
    },
    {
        "question": "What is the cost of living for students in Amsterdam?",
        "ground_truth": "Amsterdam is relatively expensive: expect $900-1200/month for a shared room, $250-350 for groceries, and $100 for a transit pass.",
    },
    {
        "question": "Can American students work while studying in Australia?",
        "ground_truth": "Yes, the Australian Student Visa (subclass 500) allows students to work up to 48 hours per fortnight during term and unlimited hours during breaks.",
    },
    {
        "question": "What are the best study abroad destinations for architecture students?",
        "ground_truth": "Top destinations for architecture include Rome, Barcelona, Copenhagen, Tokyo, and London, known for their architectural heritage and university programs.",
    },
    {
        "question": "How do I transfer credits from a European exchange program?",
        "ground_truth": "Most European programs use ECTS credits. Generally, 1 ECTS = 0.5 US credits. Coordinate with your home university's study abroad office before departure.",
    },
]


def run_evaluation(sample_size: Optional[int] = None) -> Dict[str, Any]:
    """Run RAGAS evaluation on the retrieval pipeline.

    1. Generate / use synthetic Q&A pairs
    2. Run each query through the retrieval pipeline
    3. Generate answers using LLM
    4. Evaluate with RAGAS metrics
    5. Log to MLFlow and MongoDB

    Returns:
        Dict with metric scores, individual results, and metadata.
    """
    if not config.ragas_enabled:
        return {"status": "disabled", "metrics": {}}

    sample_size = sample_size or config.ragas_sample_size
    questions = _EVAL_QUESTIONS[:sample_size]
    start = time.perf_counter()

    logger.info("Starting RAGAS evaluation with %d questions", len(questions))

    vs = get_vectorstore()
    llm = get_llm(config.ragas_eval_llm, temperature=0.1, max_tokens=1000)

    results = []
    for qa in questions:
        question = qa["question"]
        ground_truth = qa["ground_truth"]

        # Retrieve context
        search_results = vs.similarity_search(question, top_k=5)
        contexts = [r["content"] for r in search_results]

        # Generate answer
        context_str = "\n\n".join(contexts) if contexts else "No relevant context found."
        from langchain_core.messages import HumanMessage
        response = llm.invoke([HumanMessage(
            content=f"Based on the following context, answer the question.\n\nContext:\n{context_str}\n\nQuestion: {question}\n\nAnswer:"
        )])
        answer = response.content

        # Evaluate each metric
        scores = _evaluate_single(question, answer, contexts, ground_truth, llm)

        results.append({
            "question": question,
            "answer": answer,
            "ground_truth": ground_truth,
            "contexts": contexts[:3],
            "scores": scores,
        })

    # Aggregate metrics
    metrics = _aggregate_metrics(results)
    latency_ms = (time.perf_counter() - start) * 1000

    # Log to MLFlow
    with mlflow_logger.start_run(run_name="ragas-evaluation", tags={"eval_type": "ragas"}):
        mlflow_logger.log_metrics({
            **{f"ragas_{k}": v for k, v in metrics.items()},
            "ragas_eval_latency_ms": latency_ms,
            "ragas_sample_size": len(questions),
        })

    # Store in MongoDB
    eval_doc = {
        "metrics": metrics,
        "sample_size": len(questions),
        "latency_ms": latency_ms,
        "individual_results": results,
        "eval_llm": config.ragas_eval_llm,
    }
    mongo_client.save_eval_results(eval_doc)

    logger.info(
        "RAGAS evaluation complete: faithfulness=%.2f relevancy=%.2f precision=%.2f recall=%.2f (%.1fs)",
        metrics.get("faithfulness", 0), metrics.get("answer_relevancy", 0),
        metrics.get("context_precision", 0), metrics.get("context_recall", 0),
        latency_ms / 1000,
    )

    return {
        "metrics": metrics,
        "sample_size": len(questions),
        "latency_ms": round(latency_ms, 1),
        "results": results,
    }


def _evaluate_single(
    question: str,
    answer: str,
    contexts: List[str],
    ground_truth: str,
    llm,
) -> Dict[str, float]:
    """Evaluate a single Q&A pair on all RAGAS metrics."""
    scores = {}

    if "faithfulness" in config.ragas_metrics:
        scores["faithfulness"] = _eval_faithfulness(answer, contexts, llm)

    if "answer_relevancy" in config.ragas_metrics:
        scores["answer_relevancy"] = _eval_answer_relevancy(question, answer, llm)

    if "context_precision" in config.ragas_metrics:
        scores["context_precision"] = _eval_context_precision(question, contexts, llm)

    if "context_recall" in config.ragas_metrics:
        scores["context_recall"] = _eval_context_recall(ground_truth, contexts, llm)

    return scores


def _eval_faithfulness(answer: str, contexts: List[str], llm) -> float:
    """Is the generated answer supported by the retrieved context?"""
    if not contexts:
        return 0.0

    context_str = "\n".join(contexts[:3])
    from langchain_core.messages import HumanMessage
    response = llm.invoke([HumanMessage(
        content=f"""Rate how faithfully this answer reflects the provided context.
Score from 0.0 (completely unsupported) to 1.0 (fully supported by context).

Context: {context_str[:2000]}

Answer: {answer[:1000]}

Return ONLY a single number between 0.0 and 1.0."""
    )])

    try:
        return min(1.0, max(0.0, float(response.content.strip())))
    except ValueError:
        return 0.5


def _eval_answer_relevancy(question: str, answer: str, llm) -> float:
    """Does the answer address the question asked?"""
    from langchain_core.messages import HumanMessage
    response = llm.invoke([HumanMessage(
        content=f"""Rate how relevant this answer is to the question.
Score from 0.0 (completely irrelevant) to 1.0 (directly answers the question).

Question: {question}

Answer: {answer[:1000]}

Return ONLY a single number between 0.0 and 1.0."""
    )])

    try:
        return min(1.0, max(0.0, float(response.content.strip())))
    except ValueError:
        return 0.5


def _eval_context_precision(question: str, contexts: List[str], llm) -> float:
    """Are the retrieved chunks actually relevant to the question?"""
    if not contexts:
        return 0.0

    relevant_count = 0
    for ctx in contexts[:5]:
        from langchain_core.messages import HumanMessage
        response = llm.invoke([HumanMessage(
            content=f"""Is this context passage relevant to answering the question?
Reply with ONLY "yes" or "no".

Question: {question}
Context: {ctx[:500]}"""
        )])
        if "yes" in response.content.lower():
            relevant_count += 1

    return relevant_count / len(contexts[:5])


def _eval_context_recall(ground_truth: str, contexts: List[str], llm) -> float:
    """Did we retrieve ALL relevant chunks?"""
    if not contexts:
        return 0.0

    context_str = "\n".join(contexts[:5])
    from langchain_core.messages import HumanMessage
    response = llm.invoke([HumanMessage(
        content=f"""What proportion of the ground truth answer's key facts are covered by the context?
Score from 0.0 (none covered) to 1.0 (all key facts present in context).

Ground Truth: {ground_truth}

Retrieved Context: {context_str[:2000]}

Return ONLY a single number between 0.0 and 1.0."""
    )])

    try:
        return min(1.0, max(0.0, float(response.content.strip())))
    except ValueError:
        return 0.5


def _aggregate_metrics(results: List[Dict[str, Any]]) -> Dict[str, float]:
    """Compute average scores across all evaluation results."""
    if not results:
        return {}

    all_metrics: Dict[str, List[float]] = {}
    for r in results:
        for metric, score in r.get("scores", {}).items():
            all_metrics.setdefault(metric, []).append(score)

    return {
        metric: round(sum(scores) / len(scores), 3)
        for metric, scores in all_metrics.items()
    }
