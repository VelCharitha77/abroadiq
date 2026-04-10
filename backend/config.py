"""AbroadIQ configuration — loads .env and exports a typed Config dataclass.

Every module imports `from config import config`. Nothing reads .env directly.
"""

from __future__ import annotations

import os
from dataclasses import dataclass, field
from pathlib import Path
from typing import List

from dotenv import load_dotenv

# Load .env from project root (one level above backend/)
_ENV_PATH = Path(__file__).resolve().parent.parent / ".env"
load_dotenv(_ENV_PATH)


class ConfigError(Exception):
    """Raised when a required configuration value is missing or invalid."""


def _get(key: str, default: str | None = None, required: bool = False) -> str:
    value = os.getenv(key, default)
    if required and not value:
        raise ConfigError(f"{key} is required but not set in .env")
    return value or ""


def _get_bool(key: str, default: bool = False) -> bool:
    return _get(key, str(default)).lower() in ("true", "1", "yes")


def _get_int(key: str, default: int = 0) -> int:
    raw = _get(key, str(default))
    try:
        return int(raw)
    except ValueError:
        raise ConfigError(f"{key} must be an integer, got '{raw}'")


def _get_float(key: str, default: float = 0.0) -> float:
    raw = _get(key, str(default))
    try:
        return float(raw)
    except ValueError:
        raise ConfigError(f"{key} must be a float, got '{raw}'")


def _get_list(key: str, default: str = "") -> List[str]:
    raw = _get(key, default)
    if not raw:
        return []
    return [item.strip() for item in raw.split(",") if item.strip()]


@dataclass(frozen=True)
class Config:
    """Typed configuration loaded from .env — the single source of truth."""

    # --- App ---
    app_name: str = field(default_factory=lambda: _get("APP_NAME", "AbroadIQ"))
    flask_host: str = field(default_factory=lambda: _get("FLASK_HOST", "0.0.0.0"))
    flask_port: int = field(default_factory=lambda: _get_int("FLASK_PORT", 8000))
    flask_debug: bool = field(default_factory=lambda: _get_bool("FLASK_DEBUG", False))
    next_public_api_url: str = field(
        default_factory=lambda: _get("NEXT_PUBLIC_API_URL", "http://localhost:8000/api")
    )

    # --- LLM Providers ---
    openai_api_key: str = field(
        default_factory=lambda: _get("OPENAI_API_KEY", required=True)
    )
    anthropic_api_key: str = field(
        default_factory=lambda: _get("ANTHROPIC_API_KEY", default="")
    )
    primary_llm_provider: str = field(
        default_factory=lambda: _get("PRIMARY_LLM_PROVIDER", "openai")
    )
    primary_llm_model: str = field(
        default_factory=lambda: _get("PRIMARY_LLM_MODEL", "gpt-4o")
    )
    judge_llm_model: str = field(
        default_factory=lambda: _get("JUDGE_LLM_MODEL", "claude-sonnet-4-20250514")
    )
    embedding_model: str = field(
        default_factory=lambda: _get("EMBEDDING_MODEL", "text-embedding-3-small")
    )
    embedding_provider: str = field(
        default_factory=lambda: _get("EMBEDDING_PROVIDER", "openai")
    )
    huggingface_embedding_model: str = field(
        default_factory=lambda: _get("HUGGINGFACE_EMBEDDING_MODEL", "BAAI/bge-small-en-v1.5")
    )

    # --- MoE Router ---
    moe_enabled: bool = field(default_factory=lambda: _get_bool("MOE_ENABLED", True))
    moe_strategy: str = field(
        default_factory=lambda: _get("MOE_STRATEGY", "content_adaptive")
    )
    moe_expert_models: List[str] = field(
        default_factory=lambda: _get_list("MOE_EXPERT_MODELS", "gpt-4o,claude-sonnet-4-20250514,gpt-4o-mini")
    )
    moe_routing_llm: str = field(
        default_factory=lambda: _get("MOE_ROUTING_LLM", "gpt-4o-mini")
    )

    # --- Vector Store ---
    vector_store: str = field(default_factory=lambda: _get("VECTOR_STORE", "faiss"))
    faiss_index_path: str = field(
        default_factory=lambda: _get("FAISS_INDEX_PATH", "./data/faiss_index")
    )
    pgvector_connection_string: str = field(
        default_factory=lambda: _get(
            "PGVECTOR_CONNECTION_STRING",
            "postgresql://abroadiq:abroadiq@localhost:5432/abroadiq",
        )
    )
    pgvector_collection_name: str = field(
        default_factory=lambda: _get("PGVECTOR_COLLECTION_NAME", "destinations")
    )

    # --- MongoDB ---
    mongodb_uri: str = field(
        default_factory=lambda: _get("MONGODB_URI", "mongodb://localhost:27017")
    )
    mongodb_database: str = field(
        default_factory=lambda: _get("MONGODB_DATABASE", "abroadiq")
    )
    mongodb_collection_programs: str = field(
        default_factory=lambda: _get("MONGODB_COLLECTION_PROGRAMS", "programs")
    )
    mongodb_collection_destinations: str = field(
        default_factory=lambda: _get("MONGODB_COLLECTION_DESTINATIONS", "destinations")
    )
    mongodb_collection_reviews: str = field(
        default_factory=lambda: _get("MONGODB_COLLECTION_REVIEWS", "reviews")
    )
    mongodb_collection_summaries: str = field(
        default_factory=lambda: _get("MONGODB_COLLECTION_SUMMARIES", "summaries")
    )
    mongodb_collection_users: str = field(
        default_factory=lambda: _get("MONGODB_COLLECTION_USERS", "users")
    )
    mongodb_collection_recommendations: str = field(
        default_factory=lambda: _get("MONGODB_COLLECTION_RECOMMENDATIONS", "recommendations")
    )

    # --- MLFlow ---
    mlflow_tracking_uri: str = field(
        default_factory=lambda: _get("MLFLOW_TRACKING_URI", "http://localhost:5000")
    )
    mlflow_experiment_name: str = field(
        default_factory=lambda: _get("MLFLOW_EXPERIMENT_NAME", "abroadiq-pipeline")
    )
    mlflow_log_level: str = field(
        default_factory=lambda: _get("MLFLOW_LOG_LEVEL", "detailed")
    )

    # --- RAGAS ---
    ragas_enabled: bool = field(default_factory=lambda: _get_bool("RAGAS_ENABLED", True))
    ragas_eval_llm: str = field(
        default_factory=lambda: _get("RAGAS_EVAL_LLM", "gpt-4o")
    )
    ragas_metrics: List[str] = field(
        default_factory=lambda: _get_list(
            "RAGAS_METRICS",
            "faithfulness,answer_relevancy,context_precision,context_recall",
        )
    )
    ragas_sample_size: int = field(
        default_factory=lambda: _get_int("RAGAS_SAMPLE_SIZE", 50)
    )

    # --- ElevenLabs ---
    elevenlabs_api_key: str = field(
        default_factory=lambda: _get("ELEVENLABS_API_KEY", "")
    )
    elevenlabs_default_voice_id: str = field(
        default_factory=lambda: _get("ELEVENLABS_DEFAULT_VOICE_ID", "21m00Tcm4TlvDq8ikWAM")
    )
    elevenlabs_model_id: str = field(
        default_factory=lambda: _get("ELEVENLABS_MODEL_ID", "eleven_multilingual_v2")
    )
    elevenlabs_output_format: str = field(
        default_factory=lambda: _get("ELEVENLABS_OUTPUT_FORMAT", "mp3_44100_128")
    )

    # --- Scraping ---
    scrape_user_agent: str = field(
        default_factory=lambda: _get("SCRAPE_USER_AGENT", "AbroadIQ/1.0")
    )
    scrape_timeout_seconds: int = field(
        default_factory=lambda: _get_int("SCRAPE_TIMEOUT_SECONDS", 30)
    )
    scrape_max_concurrent: int = field(
        default_factory=lambda: _get_int("SCRAPE_MAX_CONCURRENT", 5)
    )
    scrape_use_playwright: bool = field(
        default_factory=lambda: _get_bool("SCRAPE_USE_PLAYWRIGHT", False)
    )
    scrape_allowed_domains: List[str] = field(
        default_factory=lambda: _get_list("SCRAPE_ALLOWED_DOMAINS")
    )

    # --- Source URLs ---
    sources_university: List[str] = field(
        default_factory=lambda: _get_list("SOURCES_UNIVERSITY")
    )
    sources_visa: List[str] = field(
        default_factory=lambda: _get_list("SOURCES_VISA")
    )
    sources_cost: List[str] = field(
        default_factory=lambda: _get_list("SOURCES_COST")
    )
    sources_reddit: List[str] = field(
        default_factory=lambda: _get_list("SOURCES_REDDIT")
    )
    sources_blogs: List[str] = field(
        default_factory=lambda: _get_list("SOURCES_BLOGS")
    )

    # --- Chunking ---
    chunk_size: int = field(default_factory=lambda: _get_int("CHUNK_SIZE", 1000))
    chunk_overlap: int = field(default_factory=lambda: _get_int("CHUNK_OVERLAP", 200))
    chunk_strategy: str = field(
        default_factory=lambda: _get("CHUNK_STRATEGY", "recursive")
    )

    # --- Summarization ---
    summarization_chain_type: str = field(
        default_factory=lambda: _get("SUMMARIZATION_CHAIN_TYPE", "map_reduce")
    )
    summary_max_tokens: int = field(
        default_factory=lambda: _get_int("SUMMARY_MAX_TOKENS", 500)
    )
    summary_temperature: float = field(
        default_factory=lambda: _get_float("SUMMARY_TEMPERATURE", 0.3)
    )

    # --- LLM-as-Judge ---
    judge_enabled: bool = field(
        default_factory=lambda: _get_bool("JUDGE_ENABLED", True)
    )
    judge_min_score: float = field(
        default_factory=lambda: _get_float("JUDGE_MIN_SCORE", 0.7)
    )
    judge_criteria: List[str] = field(
        default_factory=lambda: _get_list(
            "JUDGE_CRITERIA",
            "accuracy,relevance,budget_realism,visa_feasibility,safety_awareness",
        )
    )
    judge_max_retries: int = field(
        default_factory=lambda: _get_int("JUDGE_MAX_RETRIES", 2)
    )

    # --- Recommendation Engine ---
    recommend_top_k: int = field(
        default_factory=lambda: _get_int("RECOMMEND_TOP_K", 10)
    )
    recommend_diversity_factor: float = field(
        default_factory=lambda: _get_float("RECOMMEND_DIVERSITY_FACTOR", 0.3)
    )
    recommend_rerank_enabled: bool = field(
        default_factory=lambda: _get_bool("RECOMMEND_RERANK_ENABLED", True)
    )

    # --- Budget Defaults ---
    budget_default_monthly_min: int = field(
        default_factory=lambda: _get_int("BUDGET_DEFAULT_MONTHLY_MIN", 500)
    )
    budget_default_monthly_max: int = field(
        default_factory=lambda: _get_int("BUDGET_DEFAULT_MONTHLY_MAX", 3000)
    )
    budget_exchange_rate_api: str = field(
        default_factory=lambda: _get(
            "BUDGET_EXCHANGE_RATE_API", "https://open.er-api.com/v6/latest/USD"
        )
    )

    def get_sources_for_category(self, category: str) -> List[str]:
        """Return source URLs for a scraping category."""
        mapping = {
            "university": self.sources_university,
            "visa": self.sources_visa,
            "cost": self.sources_cost,
            "reddit": self.sources_reddit,
            "blog": self.sources_blogs,
        }
        sources = mapping.get(category)
        if sources is None:
            raise ConfigError(f"Unknown source category: {category}")
        return sources


# Singleton — import this everywhere
config = Config()
