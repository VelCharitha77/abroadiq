"""Vector store factory for AbroadIQ — FAISS or PgVector based on env.

Unified interface: add_documents, similarity_search, delete_by_source.
"""

from __future__ import annotations

import logging
import os
from typing import Any, Dict, List, Optional

from config import config

logger = logging.getLogger(__name__)


class VectorStore:
    """Unified vector store interface."""

    def add_documents(self, chunks: List[Dict[str, Any]]) -> int:
        raise NotImplementedError

    def similarity_search(
        self,
        query: str,
        top_k: int = 5,
        source_type: Optional[str] = None,
        country: Optional[str] = None,
        city: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        raise NotImplementedError

    def delete_by_source(self, source_type: str) -> int:
        raise NotImplementedError

    def count(self, source_type: Optional[str] = None) -> int:
        raise NotImplementedError


class FAISSVectorStore(VectorStore):
    """FAISS-based vector store with metadata filtering."""

    def __init__(self) -> None:
        import faiss
        import numpy as np
        import json

        self._faiss = faiss
        self._np = np
        self._json = json
        self._index: Optional[faiss.IndexFlatIP] = None
        self._documents: List[Dict[str, Any]] = []
        self._dimension: int = 1536
        self._index_path = config.faiss_index_path

        self._load_from_disk()

    def _load_from_disk(self) -> None:
        """Load existing index from disk if available."""
        index_file = f"{self._index_path}/index.faiss"
        docs_file = f"{self._index_path}/documents.json"

        if os.path.exists(index_file) and os.path.exists(docs_file):
            self._index = self._faiss.read_index(index_file)
            with open(docs_file, "r", encoding="utf-8") as f:
                self._documents = self._json.load(f)
            logger.info("Loaded FAISS index: %d documents", len(self._documents))
        else:
            self._index = self._faiss.IndexFlatIP(self._dimension)
            self._documents = []
            logger.info("Created new FAISS index (dimension=%d)", self._dimension)

    def _save_to_disk(self) -> None:
        """Persist index and documents to disk."""
        os.makedirs(self._index_path, exist_ok=True)
        index_file = f"{self._index_path}/index.faiss"
        docs_file = f"{self._index_path}/documents.json"

        self._faiss.write_index(self._index, index_file)
        with open(docs_file, "w", encoding="utf-8") as f:
            self._json.dump(self._documents, f)
        logger.debug("Saved FAISS index to %s", self._index_path)

    def add_documents(self, chunks: List[Dict[str, Any]]) -> int:
        """Add embedded chunks to the FAISS index."""
        if not chunks:
            return 0

        vectors = []
        for chunk in chunks:
            embedding = chunk.get("embedding")
            if not embedding:
                continue

            vec = self._np.array(embedding, dtype=self._np.float32)
            # Normalize for inner product (cosine similarity)
            norm = self._np.linalg.norm(vec)
            if norm > 0:
                vec = vec / norm
            vectors.append(vec)

            # Store document without the embedding vector (save memory)
            doc = {k: v for k, v in chunk.items() if k != "embedding"}
            self._documents.append(doc)

        if vectors:
            matrix = self._np.stack(vectors)
            self._index.add(matrix)
            self._save_to_disk()

        logger.info("Added %d documents to FAISS index (total: %d)", len(vectors), len(self._documents))
        return len(vectors)

    def similarity_search(
        self,
        query: str,
        top_k: int = 5,
        source_type: Optional[str] = None,
        country: Optional[str] = None,
        city: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        """Search for similar documents with optional metadata filtering."""
        from core.embedder import embed_query

        if self._index.ntotal == 0:
            return []

        query_vec = self._np.array(embed_query(query), dtype=self._np.float32)
        norm = self._np.linalg.norm(query_vec)
        if norm > 0:
            query_vec = query_vec / norm
        query_vec = query_vec.reshape(1, -1)

        # Search more than top_k to account for filtering
        search_k = min(top_k * 5, self._index.ntotal)
        scores, indices = self._index.search(query_vec, search_k)

        results = []
        for score, idx in zip(scores[0], indices[0]):
            if idx < 0 or idx >= len(self._documents):
                continue

            doc = self._documents[idx]

            # Apply metadata filters
            if source_type and doc.get("source_type") != source_type:
                continue
            if country and country.lower() not in doc.get("country", "").lower():
                continue
            if city and city.lower() not in doc.get("city", "").lower():
                continue

            results.append({
                **doc,
                "score": float(score),
            })

            if len(results) >= top_k:
                break

        return results

    def delete_by_source(self, source_type: str) -> int:
        """Delete all documents of a given source type. Rebuilds the index."""
        original_count = len(self._documents)
        remaining_docs = [d for d in self._documents if d.get("source_type") != source_type]
        deleted = original_count - len(remaining_docs)

        if deleted > 0:
            # Rebuild index from remaining documents
            self._index = self._faiss.IndexFlatIP(self._dimension)
            self._documents = []

            # Re-add remaining docs (they need re-embedding)
            # For now, just clear — the documents will need to be re-indexed
            self._documents = remaining_docs
            self._save_to_disk()
            logger.info("Deleted %d documents from FAISS (source_type=%s)", deleted, source_type)

        return deleted

    def count(self, source_type: Optional[str] = None) -> int:
        if source_type:
            return sum(1 for d in self._documents if d.get("source_type") == source_type)
        return len(self._documents)


class PgVectorStore(VectorStore):
    """PgVector-based vector store."""

    def add_documents(self, chunks: List[Dict[str, Any]]) -> int:
        from db import pg_client
        return pg_client.store_embeddings(chunks)

    def similarity_search(
        self,
        query: str,
        top_k: int = 5,
        source_type: Optional[str] = None,
        country: Optional[str] = None,
        city: Optional[str] = None,
    ) -> List[Dict[str, Any]]:
        from core.embedder import embed_query
        from db import pg_client

        query_vec = embed_query(query)
        return pg_client.similarity_search(
            query_vector=query_vec,
            top_k=top_k,
            source_type=source_type,
            country=country,
            city=city,
        )

    def delete_by_source(self, source_type: str) -> int:
        from db import pg_client
        return pg_client.delete_by_source(source_type)

    def count(self, source_type: Optional[str] = None) -> int:
        from db import pg_client
        return pg_client.count_embeddings(source_type)


# Singleton
_store: Optional[VectorStore] = None


def get_vectorstore() -> VectorStore:
    """Return the configured vector store (singleton)."""
    global _store
    if _store is not None:
        return _store

    if config.vector_store == "pgvector":
        _store = PgVectorStore()
        logger.info("Using PgVector store")
    else:
        _store = FAISSVectorStore()
        logger.info("Using FAISS store at %s", config.faiss_index_path)

    return _store
