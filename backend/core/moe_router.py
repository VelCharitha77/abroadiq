"""Mixture-of-Experts router — selects the optimal LLM per task.

Three strategies: content_adaptive, round_robin, cost_optimized.
Logs every routing decision to MLFlow.
"""

from __future__ import annotations

import logging
import time
from dataclasses import dataclass
from typing import Any, Dict, List, Optional

from langchain_openai import ChatOpenAI
from langchain_core.messages import HumanMessage, SystemMessage

from config import config
from core import mlflow_logger

logger = logging.getLogger(__name__)

# Cost per 1M tokens (approximate, for routing decisions)
_MODEL_COSTS = {
    "gpt-4o": {"input": 2.50, "output": 10.00},
    "gpt-4o-mini": {"input": 0.15, "output": 0.60},
    "claude-sonnet-4-20250514": {"input": 3.00, "output": 15.00},
}

# Task → preferred model mapping for content_adaptive strategy
_TASK_MODEL_MAP = {
    "extract": "gpt-4o-mini",
    "parse": "gpt-4o-mini",
    "summarize": "gpt-4o",
    "recommend": "gpt-4o",
    "judge": "claude-sonnet-4-20250514",
    "evaluate": "claude-sonnet-4-20250514",
    "translate": "gpt-4o",
    "compare": "gpt-4o",
    "generate": "gpt-4o",
}

_round_robin_counter = 0


@dataclass
class RoutingDecision:
    """Result of a routing decision."""
    model_name: str
    routing_reason: str
    strategy: str
    estimated_cost_per_1k_tokens: float
    task_type: str

    def to_dict(self) -> Dict[str, Any]:
        return {
            "model_name": self.model_name,
            "routing_reason": self.routing_reason,
            "strategy": self.strategy,
            "estimated_cost_per_1k_tokens": self.estimated_cost_per_1k_tokens,
            "task_type": self.task_type,
        }


def route(
    task_type: str,
    content_length: int = 0,
    source_language: str = "en",
    complexity_estimate: str = "medium",
) -> RoutingDecision:
    """Select the best LLM for a given task.

    Args:
        task_type: One of extract, parse, summarize, recommend, judge, evaluate, translate, compare, generate.
        content_length: Approximate input token count.
        source_language: ISO language code of the content.
        complexity_estimate: low, medium, or high.

    Returns:
        RoutingDecision with the selected model and reasoning.
    """
    if not config.moe_enabled:
        return RoutingDecision(
            model_name=config.primary_llm_model,
            routing_reason="MoE disabled — using primary model",
            strategy="disabled",
            estimated_cost_per_1k_tokens=_estimate_cost(config.primary_llm_model),
            task_type=task_type,
        )

    strategy = config.moe_strategy

    if strategy == "content_adaptive":
        decision = _route_content_adaptive(task_type, content_length, source_language, complexity_estimate)
    elif strategy == "round_robin":
        decision = _route_round_robin(task_type)
    elif strategy == "cost_optimized":
        decision = _route_cost_optimized(task_type)
    else:
        logger.warning("Unknown MoE strategy: %s, falling back to content_adaptive", strategy)
        decision = _route_content_adaptive(task_type, content_length, source_language, complexity_estimate)

    # Log routing decision to MLFlow
    mlflow_logger.log_metrics({
        f"moe_route_{task_type}": 1,
    })
    mlflow_logger.log_params({
        f"moe_model_{task_type}": decision.model_name,
        f"moe_reason_{task_type}": decision.routing_reason[:200],
    })

    logger.info(
        "MoE routed task=%s → model=%s (strategy=%s, reason=%s)",
        task_type, decision.model_name, strategy, decision.routing_reason,
    )
    return decision


def _route_content_adaptive(
    task_type: str,
    content_length: int,
    source_language: str,
    complexity_estimate: str,
) -> RoutingDecision:
    """Content-adaptive routing: select based on task type and complexity."""
    available_models = config.moe_expert_models

    # Start with the default model for this task type
    preferred = _TASK_MODEL_MAP.get(task_type, config.primary_llm_model)
    reason_parts = [f"task_type={task_type} prefers {preferred}"]

    # Adjust for complexity
    if complexity_estimate == "high" and preferred == "gpt-4o-mini":
        preferred = "gpt-4o"
        reason_parts.append("upgraded from mini due to high complexity")

    if complexity_estimate == "low" and preferred in ("gpt-4o", "claude-sonnet-4-20250514"):
        preferred = "gpt-4o-mini"
        reason_parts.append("downgraded to mini due to low complexity")

    # Adjust for language
    if source_language != "en" and task_type in ("summarize", "extract"):
        preferred = "gpt-4o"
        reason_parts.append(f"multilingual content ({source_language}) needs stronger model")

    # Adjust for content length
    if content_length > 50000 and preferred == "gpt-4o-mini":
        preferred = "gpt-4o"
        reason_parts.append("long content needs larger context model")

    # Ensure selected model is in available models
    if preferred not in available_models:
        preferred = available_models[0] if available_models else config.primary_llm_model
        reason_parts.append(f"preferred model not available, falling back to {preferred}")

    return RoutingDecision(
        model_name=preferred,
        routing_reason="; ".join(reason_parts),
        strategy="content_adaptive",
        estimated_cost_per_1k_tokens=_estimate_cost(preferred),
        task_type=task_type,
    )


def _route_round_robin(task_type: str) -> RoutingDecision:
    """Round-robin distribution across expert models."""
    global _round_robin_counter
    models = config.moe_expert_models
    if not models:
        models = [config.primary_llm_model]

    model = models[_round_robin_counter % len(models)]
    _round_robin_counter += 1

    return RoutingDecision(
        model_name=model,
        routing_reason=f"round_robin index={_round_robin_counter - 1}",
        strategy="round_robin",
        estimated_cost_per_1k_tokens=_estimate_cost(model),
        task_type=task_type,
    )


def _route_cost_optimized(task_type: str) -> RoutingDecision:
    """Always pick the cheapest model first. Caller can escalate if judge scores low."""
    models = sorted(config.moe_expert_models, key=lambda m: _estimate_cost(m))
    cheapest = models[0] if models else config.primary_llm_model

    return RoutingDecision(
        model_name=cheapest,
        routing_reason=f"cheapest model (${_estimate_cost(cheapest):.4f}/1k tokens)",
        strategy="cost_optimized",
        estimated_cost_per_1k_tokens=_estimate_cost(cheapest),
        task_type=task_type,
    )


def get_escalation_model(current_model: str) -> Optional[str]:
    """Get the next more expensive model for escalation.

    Used by cost_optimized strategy when judge scores are below threshold.
    Returns None if already at the most expensive model.
    """
    models = sorted(config.moe_expert_models, key=lambda m: _estimate_cost(m))
    try:
        idx = models.index(current_model)
        if idx + 1 < len(models):
            return models[idx + 1]
    except ValueError:
        pass
    return None


def get_llm(model_name: str, temperature: float = 0.3, max_tokens: int = 2000):
    """Create a LangChain ChatModel for the given model name."""
    if "claude" in model_name:
        from langchain_anthropic import ChatAnthropic
        return ChatAnthropic(
            model=model_name,
            anthropic_api_key=config.anthropic_api_key,
            temperature=temperature,
            max_tokens=max_tokens,
        )
    else:
        return ChatOpenAI(
            model=model_name,
            openai_api_key=config.openai_api_key,
            temperature=temperature,
            max_tokens=max_tokens,
        )


def _estimate_cost(model: str) -> float:
    """Estimate cost per 1K tokens (average of input and output)."""
    costs = _MODEL_COSTS.get(model, {"input": 2.50, "output": 10.00})
    return (costs["input"] + costs["output"]) / 2000  # Per 1K tokens
