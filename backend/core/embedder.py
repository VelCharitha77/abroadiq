"""Embedding generation for AbroadIQ knowledge base.

Factory: OpenAI text-embedding-3-small or HuggingFace BAAI/bge-small-en-v1.5.
Batch embedding with progress tracking and MLFlow logging.
"""

from __future__ import annotations

import logging
import time
from typing import Any, Dict, List, Optional

from langchain_core.embeddings import Embeddings

from config import config
from core import mlflow_logger

logger = logging.getLogger(__name__)

_embeddings_model: Optional[Embeddings] = None


def get_embeddings_model() -> Embeddings:
    """Return the configured embeddings model (singleton)."""
    global _embeddings_model
    if _embeddings_model is not None:
        return _embeddings_model

    if config.embedding_provider == "openai":
        from langchain_openai import OpenAIEmbeddings
        _embeddings_model = OpenAIEmbeddings(
            model=config.embedding_model,
            openai_api_key=config.openai_api_key,
        )
        logger.info("Using OpenAI embeddings: %s", config.embedding_model)
    else:
        from langchain_huggingface import HuggingFaceEmbeddings
        _embeddings_model = HuggingFaceEmbeddings(
            model_name=config.huggingface_embedding_model,
        )
        logger.info("Using HuggingFace embeddings: %s", config.huggingface_embedding_model)

    return _embeddings_model


def embed_texts(texts: List[str], batch_size: int = 100) -> List[List[float]]:
    """Generate embeddings for a list of texts.

    Args:
        texts: List of text strings to embed.
        batch_size: Number of texts per API call.

    Returns:
        List of embedding vectors (list of floats).
    """
    model = get_embeddings_model()
    all_embeddings: List[List[float]] = []
    total = len(texts)
    start = time.perf_counter()

    for i in range(0, total, batch_size):
        batch = texts[i : i + batch_size]
        batch_start = time.perf_counter()

        embeddings = model.embed_documents(batch)
        all_embeddings.extend(embeddings)

        batch_ms = (time.perf_counter() - batch_start) * 1000
        logger.debug(
            "Embedded batch %d/%d (%d texts) in %.0fms",
            i // batch_size + 1,
            (total + batch_size - 1) // batch_size,
            len(batch),
            batch_ms,
        )

    total_ms = (time.perf_counter() - start) * 1000

    mlflow_logger.log_metrics({
        "embed_total_texts": total,
        "embed_total_ms": total_ms,
        "embed_avg_ms_per_text": total_ms / max(total, 1),
    })
    mlflow_logger.log_params({
        "embedding_model": config.embedding_model if config.embedding_provider == "openai" else config.huggingface_embedding_model,
        "embedding_provider": config.embedding_provider,
        "embed_batch_size": batch_size,
    })

    logger.info("Embedded %d texts in %.1fs", total, total_ms / 1000)
    return all_embeddings


def embed_query(query: str) -> List[float]:
    """Generate an embedding for a single query string."""
    model = get_embeddings_model()
    return model.embed_query(query)


@mlflow_logger.timed("embed_chunks")
def embed_chunks(chunks: List[Dict[str, Any]], batch_size: int = 100) -> List[Dict[str, Any]]:
    """Add embedding vectors to chunk dicts.

    Each chunk dict must have a 'content' key. The 'embedding' key will be added.

    Returns:
        The same chunk dicts with 'embedding' added.
    """
    texts = [chunk["content"] for chunk in chunks]
    embeddings = embed_texts(texts, batch_size)

    for chunk, embedding in zip(chunks, embeddings):
        chunk["embedding"] = embedding

    logger.info("Added embeddings to %d chunks", len(chunks))
    return chunks
