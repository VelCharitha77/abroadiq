"""PgVector connection and embedding operations for AbroadIQ.

Table: embeddings — stores document chunks with vector embeddings and metadata.
"""

from __future__ import annotations

import logging
import json
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from contextlib import contextmanager

import psycopg2
from psycopg2.extras import RealDictCursor, execute_values
from psycopg2.pool import ThreadedConnectionPool

from config import config

logger = logging.getLogger(__name__)

_pool: Optional[ThreadedConnectionPool] = None


def get_pool() -> ThreadedConnectionPool:
    """Return the singleton connection pool, creating it on first call."""
    global _pool
    if _pool is None:
        _pool = ThreadedConnectionPool(
            minconn=2,
            maxconn=10,
            dsn=config.pgvector_connection_string,
        )
        _init_schema()
        logger.info("PgVector pool initialized at %s", config.pgvector_connection_string)
    return _pool


@contextmanager
def get_conn():
    """Yield a connection from the pool, returning it on exit."""
    pool = get_pool()
    conn = pool.getconn()
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        pool.putconn(conn)


def _init_schema() -> None:
    """Create the pgvector extension and embeddings table if they don't exist."""
    pool = get_pool()
    conn = pool.getconn()
    try:
        with conn.cursor() as cur:
            cur.execute("CREATE EXTENSION IF NOT EXISTS vector;")
            cur.execute("""
                CREATE TABLE IF NOT EXISTS embeddings (
                    id TEXT PRIMARY KEY,
                    content TEXT NOT NULL,
                    embedding vector(1536),
                    metadata JSONB DEFAULT '{}',
                    source_type TEXT,
                    destination_slug TEXT,
                    country TEXT,
                    city TEXT,
                    created_at TIMESTAMPTZ DEFAULT NOW()
                );
            """)
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_embeddings_source_type
                ON embeddings (source_type);
            """)
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_embeddings_destination
                ON embeddings (destination_slug);
            """)
            cur.execute("""
                CREATE INDEX IF NOT EXISTS idx_embeddings_country
                ON embeddings (country);
            """)
        conn.commit()
        logger.info("PgVector schema initialized")
    finally:
        pool.putconn(conn)


def store_embeddings(records: List[Dict[str, Any]]) -> int:
    """Bulk-insert embedding records.

    Each record must have: id, content, embedding (list[float]), metadata (dict),
    source_type, destination_slug, country, city.
    Returns count of inserted rows.
    """
    if not records:
        return 0

    with get_conn() as conn:
        with conn.cursor() as cur:
            values = []
            for rec in records:
                values.append((
                    rec["id"],
                    rec["content"],
                    str(rec["embedding"]),
                    json.dumps(rec.get("metadata", {})),
                    rec.get("source_type", ""),
                    rec.get("destination_slug", ""),
                    rec.get("country", ""),
                    rec.get("city", ""),
                    datetime.now(timezone.utc),
                ))
            execute_values(
                cur,
                """
                INSERT INTO embeddings (id, content, embedding, metadata, source_type,
                                       destination_slug, country, city, created_at)
                VALUES %s
                ON CONFLICT (id) DO UPDATE SET
                    content = EXCLUDED.content,
                    embedding = EXCLUDED.embedding,
                    metadata = EXCLUDED.metadata,
                    source_type = EXCLUDED.source_type,
                    destination_slug = EXCLUDED.destination_slug,
                    country = EXCLUDED.country,
                    city = EXCLUDED.city,
                    created_at = EXCLUDED.created_at
                """,
                values,
            )
    logger.info("Stored %d embeddings in PgVector", len(records))
    return len(records)


def similarity_search(
    query_vector: List[float],
    top_k: int = 5,
    source_type: Optional[str] = None,
    country: Optional[str] = None,
    city: Optional[str] = None,
) -> List[Dict[str, Any]]:
    """Find the top_k most similar documents by cosine distance.

    Returns list of dicts with: id, content, metadata, source_type, score.
    """
    filters = []
    params: List[Any] = [str(query_vector), top_k]

    if source_type:
        filters.append("source_type = %s")
        params.insert(-1, source_type)
    if country:
        filters.append("country ILIKE %s")
        params.insert(-1, f"%{country}%")
    if city:
        filters.append("city ILIKE %s")
        params.insert(-1, f"%{city}%")

    where_clause = ""
    if filters:
        where_clause = "WHERE " + " AND ".join(filters)

    query = f"""
        SELECT id, content, metadata, source_type, destination_slug, country, city,
               1 - (embedding <=> %s::vector) AS score
        FROM embeddings
        {where_clause}
        ORDER BY embedding <=> %s::vector
        LIMIT %s
    """
    # We need the vector param twice (once for score calc, once for ordering)
    final_params = [str(query_vector)]
    if source_type:
        final_params.append(source_type)
    if country:
        final_params.append(f"%{country}%")
    if city:
        final_params.append(f"%{city}%")
    final_params.append(str(query_vector))
    final_params.append(top_k)

    with get_conn() as conn:
        with conn.cursor(cursor_factory=RealDictCursor) as cur:
            cur.execute(query, final_params)
            rows = cur.fetchall()

    results = []
    for row in rows:
        meta = row["metadata"] if isinstance(row["metadata"], dict) else json.loads(row["metadata"])
        results.append({
            "id": row["id"],
            "content": row["content"],
            "metadata": meta,
            "source_type": row["source_type"],
            "destination_slug": row["destination_slug"],
            "country": row["country"],
            "city": row["city"],
            "score": float(row["score"]),
        })
    return results


def delete_by_source(source_type: str) -> int:
    """Delete all embeddings of a given source type. Returns deleted count."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute(
                "DELETE FROM embeddings WHERE source_type = %s",
                (source_type,),
            )
            count = cur.rowcount
    logger.info("Deleted %d embeddings for source_type=%s", count, source_type)
    return count


def delete_by_id(doc_id: str) -> bool:
    """Delete a single embedding by id."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM embeddings WHERE id = %s", (doc_id,))
            return cur.rowcount > 0


def count_embeddings(source_type: Optional[str] = None) -> int:
    """Count total embeddings, optionally filtered by source_type."""
    with get_conn() as conn:
        with conn.cursor() as cur:
            if source_type:
                cur.execute(
                    "SELECT COUNT(*) FROM embeddings WHERE source_type = %s",
                    (source_type,),
                )
            else:
                cur.execute("SELECT COUNT(*) FROM embeddings")
            return cur.fetchone()[0]


def close() -> None:
    """Close the connection pool."""
    global _pool
    if _pool:
        _pool.closeall()
        _pool = None
        logger.info("PgVector pool closed")
