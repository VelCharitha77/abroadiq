"""AbroadIQ FastMCP server — exposes tools for scraping, search, budgeting,
visa checks, recommendations, audio guides, and pipeline evaluation.

Run standalone:
    python -m mcp.server
Or import `mcp` and attach to an ASGI/transport layer.
"""

from __future__ import annotations

from fastmcp import FastMCP

mcp = FastMCP("AbroadIQ")


# ---------------------------------------------------------------------------
# Tools
# ---------------------------------------------------------------------------

@mcp.tool()
def scrape_sources(category: str, urls: list[str] | None = None) -> dict:
    """Scrape study abroad sources. Category: university|visa|cost|reddit|blog."""
    from core.scraper import scrape_sources_sync

    result = scrape_sources_sync(category, urls)
    return result.to_dict()


@mcp.tool()
def find_programs(
    major: str,
    region: str | None = None,
    budget_max: int | None = None,
) -> list[dict]:
    """Search for exchange programs matching criteria."""
    from db import mongo_client

    programs, _total = mongo_client.get_programs(
        major=major,
        country=region,
        budget_max=budget_max,
    )
    return programs


@mcp.tool()
def recommend_destinations(user_id: str) -> list[dict]:
    """Generate personalized destination recommendations based on user profile."""
    from core.recommender import recommend_for_user

    return recommend_for_user(user_id)


@mcp.tool()
def compare_destinations(cities: list[str]) -> dict:
    """Side-by-side comparison of 2-4 cities."""
    from utils.budget_calculator import compare_budgets

    slugs = [c.lower().replace(" ", "-") for c in cities]
    return compare_budgets(slugs)


@mcp.tool()
def semantic_search(
    query: str,
    top_k: int = 5,
    source_type: str | None = None,
) -> list[dict]:
    """Search the knowledge base with natural language."""
    from core.vectorstore import get_vectorstore

    vs = get_vectorstore()
    return vs.similarity_search(query, top_k=top_k, source_type=source_type)


@mcp.tool()
def estimate_budget(city: str, lifestyle: str = "moderate") -> dict:
    """Estimate monthly budget. Lifestyle: budget|moderate|comfortable."""
    from utils.budget_calculator import estimate_budget as calc

    slug = city.lower().replace(" ", "-")
    return calc(slug, lifestyle)


@mcp.tool()
def check_visa(nationality: str, destination_country: str) -> dict:
    """Check visa requirements for a nationality -> destination pair."""
    from db import mongo_client

    slug = destination_country.lower().replace(" ", "-")
    dest = mongo_client.get_destination(slug)
    if dest:
        return dest.get("visa_requirements", {"info": "No visa data available"})
    return {"info": "Destination not found"}


@mcp.tool()
def generate_city_guide(city: str, voice_id: str | None = None) -> dict:
    """Generate an audio city guide narrated by ElevenLabs."""
    from utils.eleven_labs import generate_city_guide as gen

    slug = city.lower().replace(" ", "-")
    result = gen(slug, voice_id)
    # Avoid serialising raw audio bytes over the MCP transport
    if "audio_data" in result:
        result["audio_data"] = f"<{len(result['audio_data'])} bytes>"
    return result


@mcp.tool()
def evaluate_pipeline(sample_size: int = 50) -> dict:
    """Run RAGAS evaluation on the retrieval pipeline."""
    from core.ragas_eval import run_evaluation

    return run_evaluation(sample_size)


# ---------------------------------------------------------------------------
# Standalone entry point
# ---------------------------------------------------------------------------

if __name__ == "__main__":
    mcp.run()
