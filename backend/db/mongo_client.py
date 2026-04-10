"""MongoDB singleton connection and CRUD operations for AbroadIQ.

Collections: programs, destinations, reviews, summaries, users, recommendations.
"""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from pymongo import MongoClient, ASCENDING, TEXT, GEOSPHERE
from pymongo.collection import Collection
from pymongo.database import Database

from config import config

logger = logging.getLogger(__name__)

_client: Optional[MongoClient] = None
_db: Optional[Database] = None


def get_client() -> MongoClient:
    """Return the singleton MongoClient, creating it on first call."""
    global _client
    if _client is None:
        _client = MongoClient(config.mongodb_uri, serverSelectionTimeoutMS=5000)
        _client.admin.command("ping")
        logger.info("Connected to MongoDB at %s", config.mongodb_uri)
    return _client


def get_db() -> Database:
    """Return the singleton Database handle."""
    global _db
    if _db is None:
        _db = get_client()[config.mongodb_database]
    return _db


def _col(name: str) -> Collection:
    return get_db()[name]


def programs_col() -> Collection:
    return _col(config.mongodb_collection_programs)


def destinations_col() -> Collection:
    return _col(config.mongodb_collection_destinations)


def reviews_col() -> Collection:
    return _col(config.mongodb_collection_reviews)


def summaries_col() -> Collection:
    return _col(config.mongodb_collection_summaries)


def users_col() -> Collection:
    return _col(config.mongodb_collection_users)


def recommendations_col() -> Collection:
    return _col(config.mongodb_collection_recommendations)


# ---------------------------------------------------------------------------
# Index setup — called once at startup
# ---------------------------------------------------------------------------

def ensure_indexes() -> None:
    """Create indexes on all collections. Safe to call multiple times."""
    programs_col().create_index([("university_name", TEXT), ("country", TEXT)])
    programs_col().create_index([("country", ASCENDING)])
    programs_col().create_index([("city", ASCENDING)])

    destinations_col().create_index([("city", TEXT), ("country", TEXT)])
    destinations_col().create_index([("coordinates", GEOSPHERE)])
    destinations_col().create_index([("slug", ASCENDING)], unique=True)

    reviews_col().create_index([("destination_slug", ASCENDING)])
    reviews_col().create_index([("source_type", ASCENDING)])

    summaries_col().create_index([("destination_slug", ASCENDING)])
    summaries_col().create_index([("source_id", ASCENDING)])

    users_col().create_index([("user_id", ASCENDING)], unique=True)

    recommendations_col().create_index([("user_id", ASCENDING)])
    recommendations_col().create_index([("created_at", ASCENDING)])

    logger.info("MongoDB indexes ensured")


# ---------------------------------------------------------------------------
# Programs CRUD
# ---------------------------------------------------------------------------

def insert_program(program: Dict[str, Any]) -> str:
    """Insert an exchange program document. Returns the inserted id."""
    program.setdefault("created_at", datetime.now(timezone.utc))
    program.setdefault("updated_at", datetime.now(timezone.utc))
    result = programs_col().insert_one(program)
    return str(result.inserted_id)


def insert_programs(programs: List[Dict[str, Any]]) -> int:
    """Bulk-insert programs. Returns count inserted."""
    if not programs:
        return 0
    now = datetime.now(timezone.utc)
    for p in programs:
        p.setdefault("created_at", now)
        p.setdefault("updated_at", now)
    result = programs_col().insert_many(programs)
    return len(result.inserted_ids)


def get_programs_by_country(country: str, limit: int = 50, skip: int = 0) -> List[Dict]:
    """Return programs filtered by country."""
    return list(
        programs_col()
        .find({"country": {"$regex": country, "$options": "i"}})
        .skip(skip)
        .limit(limit)
    )


def get_programs(
    major: Optional[str] = None,
    country: Optional[str] = None,
    budget_max: Optional[int] = None,
    page: int = 1,
    limit: int = 20,
) -> tuple[List[Dict], int]:
    """Paginated program search with optional filters. Returns (programs, total_count)."""
    query: Dict[str, Any] = {}
    if major:
        query["eligible_majors"] = {"$regex": major, "$options": "i"}
    if country:
        query["country"] = {"$regex": country, "$options": "i"}
    if budget_max is not None:
        query["tuition_cost_usd"] = {"$lte": budget_max}
    skip = (page - 1) * limit
    total = programs_col().count_documents(query)
    items = list(programs_col().find(query).skip(skip).limit(limit))
    for item in items:
        item["_id"] = str(item["_id"])
    return items, total


# ---------------------------------------------------------------------------
# Destinations CRUD
# ---------------------------------------------------------------------------

def _coordinates_to_geojson_point(coords: Any) -> Optional[Dict[str, Any]]:
    """2dsphere indexes require GeoJSON; accept legacy {lat, lng} from callers."""
    if coords is None:
        return None
    if not isinstance(coords, dict):
        return None
    if coords.get("type") == "Point" and isinstance(coords.get("coordinates"), list):
        pair = coords["coordinates"]
        if len(pair) >= 2:
            return {
                "type": "Point",
                "coordinates": [float(pair[0]), float(pair[1])],
            }
        return None
    lat, lng = coords.get("lat"), coords.get("lng")
    if lat is not None and lng is not None:
        return {"type": "Point", "coordinates": [float(lng), float(lat)]}
    return None


def upsert_destination(slug: str, data: Dict[str, Any]) -> None:
    """Insert or update a destination document by slug."""
    data["updated_at"] = datetime.now(timezone.utc)
    data.setdefault("created_at", datetime.now(timezone.utc))
    if "coordinates" in data:
        geo = _coordinates_to_geojson_point(data["coordinates"])
        if geo is not None:
            data["coordinates"] = geo
    destinations_col().update_one({"slug": slug}, {"$set": data}, upsert=True)


def get_destination(slug: str) -> Optional[Dict]:
    """Get a destination by its slug."""
    doc = destinations_col().find_one({"slug": slug})
    if doc:
        doc["_id"] = str(doc["_id"])
    return doc


def get_destinations(
    country: Optional[str] = None,
    limit: int = 50,
    skip: int = 0,
) -> List[Dict]:
    """List destinations with optional country filter."""
    query: Dict[str, Any] = {}
    if country:
        query["country"] = {"$regex": country, "$options": "i"}
    items = list(destinations_col().find(query).skip(skip).limit(limit))
    for item in items:
        item["_id"] = str(item["_id"])
    return items


# ---------------------------------------------------------------------------
# Reviews CRUD
# ---------------------------------------------------------------------------

def insert_review(review: Dict[str, Any]) -> str:
    review.setdefault("created_at", datetime.now(timezone.utc))
    result = reviews_col().insert_one(review)
    return str(result.inserted_id)


def insert_reviews(reviews: List[Dict[str, Any]]) -> int:
    if not reviews:
        return 0
    now = datetime.now(timezone.utc)
    for r in reviews:
        r.setdefault("created_at", now)
    result = reviews_col().insert_many(reviews)
    return len(result.inserted_ids)


def get_reviews_for_destination(slug: str, limit: int = 20) -> List[Dict]:
    items = list(reviews_col().find({"destination_slug": slug}).limit(limit))
    for item in items:
        item["_id"] = str(item["_id"])
    return items


# ---------------------------------------------------------------------------
# Summaries CRUD
# ---------------------------------------------------------------------------

def save_summary(summary: Dict[str, Any]) -> str:
    summary.setdefault("created_at", datetime.now(timezone.utc))
    result = summaries_col().insert_one(summary)
    return str(result.inserted_id)


def get_summary(destination_slug: str, source_type: Optional[str] = None) -> Optional[Dict]:
    query: Dict[str, Any] = {"destination_slug": destination_slug}
    if source_type:
        query["source_type"] = source_type
    doc = summaries_col().find_one(query, sort=[("created_at", -1)])
    if doc:
        doc["_id"] = str(doc["_id"])
    return doc


# ---------------------------------------------------------------------------
# Users CRUD
# ---------------------------------------------------------------------------

def save_user_profile(user_id: str, profile: Dict[str, Any]) -> None:
    """Create or update a student profile."""
    profile["user_id"] = user_id
    profile["updated_at"] = datetime.now(timezone.utc)
    profile.setdefault("created_at", datetime.now(timezone.utc))
    users_col().update_one({"user_id": user_id}, {"$set": profile}, upsert=True)


def get_user_profile(user_id: str) -> Optional[Dict]:
    doc = users_col().find_one({"user_id": user_id})
    if doc:
        doc["_id"] = str(doc["_id"])
    return doc


# ---------------------------------------------------------------------------
# Recommendations CRUD
# ---------------------------------------------------------------------------

def save_recommendation(rec: Dict[str, Any]) -> str:
    rec.setdefault("created_at", datetime.now(timezone.utc))
    result = recommendations_col().insert_one(rec)
    return str(result.inserted_id)


def get_recommendations_for_user(user_id: str, limit: int = 10) -> List[Dict]:
    items = list(
        recommendations_col()
        .find({"user_id": user_id})
        .sort("created_at", -1)
        .limit(limit)
    )
    for item in items:
        item["_id"] = str(item["_id"])
    return items


# ---------------------------------------------------------------------------
# Audio cache (GridFS-like, stored as documents for simplicity)
# ---------------------------------------------------------------------------

def get_audio_cache(cache_key: str) -> Optional[Dict]:
    """Retrieve cached audio metadata by key."""
    return get_db()["audio_cache"].find_one({"cache_key": cache_key})


def save_audio_cache(cache_key: str, audio_data: bytes, metadata: Dict[str, Any]) -> None:
    """Store audio in cache."""
    get_db()["audio_cache"].update_one(
        {"cache_key": cache_key},
        {
            "$set": {
                "cache_key": cache_key,
                "audio_data": audio_data,
                "metadata": metadata,
                "created_at": datetime.now(timezone.utc),
            }
        },
        upsert=True,
    )


# ---------------------------------------------------------------------------
# Scraping raw storage
# ---------------------------------------------------------------------------

def save_raw_scrape(data: Dict[str, Any]) -> str:
    """Store raw scraped HTML and extracted text."""
    data.setdefault("scraped_at", datetime.now(timezone.utc))
    result = get_db()["raw_scrapes"].insert_one(data)
    return str(result.inserted_id)


# ---------------------------------------------------------------------------
# Eval results storage
# ---------------------------------------------------------------------------

def save_eval_results(results: Dict[str, Any]) -> str:
    results.setdefault("created_at", datetime.now(timezone.utc))
    result = get_db()["eval_results"].insert_one(results)
    return str(result.inserted_id)


def get_latest_eval_results(limit: int = 10) -> List[Dict]:
    items = list(
        get_db()["eval_results"].find().sort("created_at", -1).limit(limit)
    )
    for item in items:
        item["_id"] = str(item["_id"])
    return items


def close() -> None:
    """Close the MongoDB connection."""
    global _client, _db
    if _client:
        _client.close()
        _client = None
        _db = None
        logger.info("MongoDB connection closed")
