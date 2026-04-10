"""Centralized MLFlow logging utility for AbroadIQ.

Non-blocking: uses background threads so the pipeline isn't slowed by MLFlow writes.
Every pipeline step calls this logger. Auto-creates experiments on first use.
"""

from __future__ import annotations

import logging
import time
from concurrent.futures import ThreadPoolExecutor
from contextlib import contextmanager
from functools import wraps
from typing import Any, Callable, Dict, Optional

import mlflow
from mlflow.tracking import MlflowClient

from config import config

logger = logging.getLogger(__name__)

_executor = ThreadPoolExecutor(max_workers=2, thread_name_prefix="mlflow")
_initialized = False


def _ensure_init() -> None:
    """Set MLFlow tracking URI and experiment. Safe to call multiple times."""
    global _initialized
    if _initialized:
        return
    try:
        mlflow.set_tracking_uri(config.mlflow_tracking_uri)
        mlflow.set_experiment(config.mlflow_experiment_name)
        _initialized = True
        logger.info("MLFlow initialized: uri=%s experiment=%s",
                     config.mlflow_tracking_uri, config.mlflow_experiment_name)
    except Exception as e:
        logger.warning("MLFlow initialization failed (non-fatal): %s", e)
        _initialized = True  # Don't retry repeatedly


def _should_log(level: str) -> bool:
    """Check whether this log level is enabled by config."""
    levels = {"minimal": 1, "detailed": 2, "verbose": 3}
    current = levels.get(config.mlflow_log_level, 2)
    required = levels.get(level, 2)
    return current >= required


def _safe_log(fn: Callable) -> None:
    """Submit a logging function to the background executor."""
    def _wrapper():
        try:
            fn()
        except Exception as e:
            logger.debug("MLFlow log failed (non-fatal): %s", e)
    _executor.submit(_wrapper)


def log_params(params: Dict[str, Any], run_id: Optional[str] = None) -> None:
    """Log parameters to the active or specified run."""
    if not _should_log("detailed"):
        return
    _ensure_init()

    def _do():
        for key, value in params.items():
            mlflow.log_param(key, str(value)[:250])

    _safe_log(_do)


def log_metrics(metrics: Dict[str, float], step: Optional[int] = None,
                run_id: Optional[str] = None) -> None:
    """Log metrics to the active or specified run."""
    _ensure_init()

    def _do():
        mlflow.log_metrics(metrics, step=step)

    _safe_log(_do)


def log_tags(tags: Dict[str, str]) -> None:
    """Log tags to the active run."""
    if not _should_log("detailed"):
        return
    _ensure_init()

    def _do():
        for key, value in tags.items():
            mlflow.set_tag(key, str(value)[:250])

    _safe_log(_do)


def log_artifact(local_path: str, artifact_path: Optional[str] = None) -> None:
    """Log an artifact file to the active run."""
    if not _should_log("verbose"):
        return
    _ensure_init()

    def _do():
        mlflow.log_artifact(local_path, artifact_path)

    _safe_log(_do)


def log_text(text: str, filename: str) -> None:
    """Log a text string as an artifact."""
    if not _should_log("verbose"):
        return
    _ensure_init()

    def _do():
        mlflow.log_text(text, filename)

    _safe_log(_do)


@contextmanager
def start_run(
    run_name: Optional[str] = None,
    tags: Optional[Dict[str, str]] = None,
    nested: bool = False,
):
    """Context manager for an MLFlow run. Supports nesting.

    Usage:
        with mlflow_logger.start_run("scrape-university", tags={"source": "erasmus"}):
            mlflow_logger.log_metrics({"pages": 42, "duration_s": 12.5})
    """
    _ensure_init()
    try:
        with mlflow.start_run(run_name=run_name, nested=nested) as run:
            if tags:
                log_tags(tags)
            yield run
    except Exception as e:
        logger.debug("MLFlow run failed (non-fatal): %s", e)
        yield None


def track_llm_call(
    model: str,
    task_type: str,
    prompt_tokens: int = 0,
    completion_tokens: int = 0,
    latency_ms: float = 0,
    cost_estimate: float = 0,
    extra_metrics: Optional[Dict[str, float]] = None,
    extra_params: Optional[Dict[str, Any]] = None,
) -> None:
    """Log a single LLM call with standard metrics."""
    _ensure_init()

    def _do():
        with mlflow.start_run(run_name=f"llm-{task_type}", nested=True):
            mlflow.log_params({
                "model": model,
                "task_type": task_type,
                **(extra_params or {}),
            })
            metrics = {
                "prompt_tokens": prompt_tokens,
                "completion_tokens": completion_tokens,
                "total_tokens": prompt_tokens + completion_tokens,
                "latency_ms": latency_ms,
                "cost_estimate": cost_estimate,
            }
            if extra_metrics:
                metrics.update(extra_metrics)
            mlflow.log_metrics(metrics)

    _safe_log(_do)


def timed(task_name: str):
    """Decorator that logs function execution time to MLFlow.

    Usage:
        @mlflow_logger.timed("embed_documents")
        def embed_documents(chunks): ...
    """
    def decorator(fn: Callable) -> Callable:
        @wraps(fn)
        def wrapper(*args, **kwargs):
            start = time.perf_counter()
            try:
                result = fn(*args, **kwargs)
                elapsed_ms = (time.perf_counter() - start) * 1000
                log_metrics({f"{task_name}_latency_ms": elapsed_ms})
                return result
            except Exception as e:
                elapsed_ms = (time.perf_counter() - start) * 1000
                log_metrics({
                    f"{task_name}_latency_ms": elapsed_ms,
                    f"{task_name}_error": 1,
                })
                raise
        return wrapper
    return decorator


def shutdown() -> None:
    """Gracefully shut down the background executor."""
    _executor.shutdown(wait=True, cancel_futures=False)
    logger.info("MLFlow logger shutdown complete")
