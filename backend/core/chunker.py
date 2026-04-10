"""Text chunking for AbroadIQ knowledge base.

Uses LangChain text splitters with configurable strategy (recursive or semantic).
Each chunk gets UUID, parent document ID, position, source type, and destination tags.
"""

from __future__ import annotations

import logging
import uuid
from typing import Any, Dict, List, Optional

from langchain.text_splitter import RecursiveCharacterTextSplitter
from langchain_core.documents import Document

from config import config

logger = logging.getLogger(__name__)


def create_splitter() -> RecursiveCharacterTextSplitter:
    """Create a text splitter based on config settings."""
    if config.chunk_strategy == "semantic":
        # Semantic chunking requires embeddings — fall back to recursive with
        # smaller chunk size for more granular splits
        return RecursiveCharacterTextSplitter(
            chunk_size=config.chunk_size,
            chunk_overlap=config.chunk_overlap,
            separators=["\n\n", "\n", ". ", "! ", "? ", "; ", ", ", " ", ""],
            length_function=len,
        )

    return RecursiveCharacterTextSplitter(
        chunk_size=config.chunk_size,
        chunk_overlap=config.chunk_overlap,
        separators=["\n\n", "\n", ". ", "! ", "? ", "; ", ", ", " ", ""],
        length_function=len,
    )


def chunk_documents(
    documents: List[Dict[str, Any]],
    source_type: str,
) -> List[Dict[str, Any]]:
    """Split documents into chunks with rich metadata.

    Args:
        documents: List of dicts with at minimum a 'text' or 'content' field.
        source_type: Category tag (university, visa, cost, reddit, blog).

    Returns:
        List of chunk dicts with: id, content, parent_id, position, source_type,
        destination_slug, country, city, metadata.
    """
    splitter = create_splitter()
    chunks: List[Dict[str, Any]] = []

    for doc in documents:
        text = doc.get("text") or doc.get("content") or doc.get("full_text") or doc.get("body") or doc.get("description") or ""
        if not text or len(text.strip()) < 50:
            continue

        parent_id = doc.get("id") or doc.get("_id") or str(uuid.uuid4())
        destination_slug = (
            doc.get("destination_slug") or
            doc.get("slug") or
            _make_slug(doc.get("city", ""), doc.get("country", ""))
        )
        country = doc.get("country", "")
        city = doc.get("city", "")

        # Build metadata from document fields
        metadata = {
            "source_type": source_type,
            "source_url": doc.get("url") or doc.get("source_url", ""),
            "destination_slug": destination_slug,
            "country": country,
            "city": city,
            "title": doc.get("title") or doc.get("program_name", ""),
            "author": doc.get("author", ""),
        }

        # Add source-specific metadata
        if source_type == "university":
            metadata.update({
                "university": doc.get("university", ""),
                "duration": doc.get("duration", ""),
                "language": doc.get("language_of_instruction", ""),
            })
        elif source_type == "reddit":
            metadata.update({
                "subreddit": doc.get("subreddit", ""),
                "score": doc.get("score", 0),
                "sentiment": doc.get("sentiment", ""),
            })
        elif source_type == "cost":
            metadata.update({
                "total_budget": doc.get("total_monthly_budget", 0),
                "total_moderate": doc.get("total_monthly_moderate", 0),
            })

        # Split text into chunks
        langchain_docs = [Document(page_content=text, metadata=metadata)]
        split_docs = splitter.split_documents(langchain_docs)

        for i, split_doc in enumerate(split_docs):
            chunk_id = f"{parent_id}_chunk_{i}"
            chunks.append({
                "id": chunk_id,
                "content": split_doc.page_content,
                "parent_id": str(parent_id),
                "position": i,
                "total_chunks": len(split_docs),
                "source_type": source_type,
                "destination_slug": destination_slug,
                "country": country,
                "city": city,
                "metadata": {**metadata, **split_doc.metadata},
            })

    logger.info(
        "Chunked %d documents into %d chunks (source_type=%s, strategy=%s)",
        len(documents), len(chunks), source_type, config.chunk_strategy,
    )
    return chunks


def chunk_text(
    text: str,
    source_type: str = "generic",
    metadata: Optional[Dict[str, Any]] = None,
) -> List[Dict[str, Any]]:
    """Chunk a single text string with metadata.

    Convenience function for chunking ad-hoc text.
    """
    doc = {"text": text, **(metadata or {})}
    return chunk_documents([doc], source_type)


def _make_slug(city: str, country: str) -> str:
    """Generate a URL-safe slug from city and country names."""
    parts = [p for p in [city, country] if p]
    slug = "-".join(parts).lower()
    slug = slug.replace(" ", "-")
    # Remove non-alphanumeric except hyphens
    import re
    slug = re.sub(r"[^a-z0-9-]", "", slug)
    slug = re.sub(r"-+", "-", slug).strip("-")
    return slug or "unknown"
