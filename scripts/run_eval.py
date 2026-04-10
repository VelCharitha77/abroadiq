"""Standalone RAGAS evaluation script.

Runs the evaluation pipeline and prints results.
"""

import sys
import os
import logging

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(name)s %(levelname)s %(message)s",
)
logger = logging.getLogger("eval")

from core.ragas_eval import run_evaluation
from db import mongo_client


def main():
    logger.info("=" * 60)
    logger.info("AbroadIQ RAGAS Evaluation")
    logger.info("=" * 60)

    mongo_client.ensure_indexes()

    sample_size = int(sys.argv[1]) if len(sys.argv) > 1 else 10
    logger.info("Running with sample_size=%d", sample_size)

    result = run_evaluation(sample_size)

    if result.get("status") == "disabled":
        logger.info("RAGAS evaluation is disabled in config")
        return

    metrics = result.get("metrics", {})
    logger.info("\n" + "=" * 40)
    logger.info("RAGAS SCORES")
    logger.info("=" * 40)
    for metric, score in metrics.items():
        bar = "#" * int(score * 20) + "." * (20 - int(score * 20))
        logger.info("  %-25s [%s] %.3f", metric, bar, score)

    logger.info("\nLatency: %.1fms", result.get("latency_ms", 0))
    logger.info("Sample size: %d", result.get("sample_size", 0))

    # Print individual results
    for i, r in enumerate(result.get("results", [])[:5]):
        logger.info("\n--- Question %d ---", i + 1)
        logger.info("Q: %s", r["question"])
        logger.info("A: %s", r["answer"][:200])
        for m, s in r["scores"].items():
            logger.info("  %s: %.2f", m, s)


if __name__ == "__main__":
    main()
