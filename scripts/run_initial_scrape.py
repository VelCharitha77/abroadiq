"""First-time scrape of all configured sources.

Scrapes all categories sequentially, then runs the ingestion pipeline
(chunking + embedding + vector store indexing).
"""

import sys
import os
import asyncio
import logging

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger("initial_scrape")

from config import config
from core.scraper import scrape_sources
from core.chunker import chunk_documents
from core.embedder import embed_chunks
from core.vectorstore import get_vectorstore
from db import mongo_client


CATEGORIES = ["university", "visa", "cost", "reddit", "blog"]


async def run_scrape():
    """Scrape all source categories."""
    total_items = 0
    total_pages = 0

    for category in CATEGORIES:
        urls = config.get_sources_for_category(category)
        if not urls:
            logger.warning("No URLs for category: %s — skipping", category)
            continue

        logger.info("Scraping %s (%d URLs)...", category, len(urls))
        result = await scrape_sources(category, urls)

        logger.info(
            "  %s: %d pages, %d items, %d errors, %.1fs",
            category,
            result.pages_processed,
            result.items_extracted,
            result.pages_failed,
            result.duration_seconds,
        )

        total_items += result.items_extracted
        total_pages += result.pages_processed

        # Chunk and embed extracted data
        if result.extracted_data:
            logger.info("  Chunking %d documents...", len(result.extracted_data))
            chunks = chunk_documents(result.extracted_data, category)

            if chunks:
                logger.info("  Embedding %d chunks...", len(chunks))
                embedded = embed_chunks(chunks)

                logger.info("  Indexing in vector store...")
                vs = get_vectorstore()
                count = vs.add_documents(embedded)
                logger.info("  Indexed %d chunks", count)

    logger.info(
        "\nScrape complete: %d total pages, %d total items extracted",
        total_pages,
        total_items,
    )


def main():
    logger.info("=" * 60)
    logger.info("AbroadIQ Initial Scrape")
    logger.info("=" * 60)

    # Ensure DB is ready
    mongo_client.ensure_indexes()

    # Run the scrape
    asyncio.run(run_scrape())

    # Report vector store status
    vs = get_vectorstore()
    total_docs = vs.count()
    logger.info("\nVector store now contains %d documents", total_docs)
    for cat in CATEGORIES:
        count = vs.count(cat)
        if count > 0:
            logger.info("  %s: %d", cat, count)

    logger.info("\nDone! The knowledge base is ready.")


if __name__ == "__main__":
    main()
