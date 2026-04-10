"""ElevenLabs TTS wrapper for AbroadIQ city guide narration.

Features: voice listing, city guide generation, pronunciation helper,
streaming audio, caching in MongoDB.
"""

from __future__ import annotations

import hashlib
import logging
import time
from typing import Any, Dict, List, Optional

import httpx

from config import config
from core import mlflow_logger
from db import mongo_client

logger = logging.getLogger(__name__)

_BASE_URL = "https://api.elevenlabs.io/v1"
_voices_cache: Optional[Dict[str, Any]] = None
_voices_cache_time: float = 0
_CACHE_TTL = 3600  # 1 hour


def _headers() -> Dict[str, str]:
    return {
        "xi-api-key": config.elevenlabs_api_key,
        "Content-Type": "application/json",
    }


def list_voices() -> List[Dict[str, Any]]:
    """Fetch available ElevenLabs voices, cached for 1 hour."""
    global _voices_cache, _voices_cache_time

    if _voices_cache and (time.time() - _voices_cache_time) < _CACHE_TTL:
        return _voices_cache.get("voices", [])

    try:
        with httpx.Client(timeout=10) as client:
            response = client.get(f"{_BASE_URL}/voices", headers=_headers())
            response.raise_for_status()
            data = response.json()
            _voices_cache = data
            _voices_cache_time = time.time()
            voices = data.get("voices", [])
            logger.info("Fetched %d ElevenLabs voices", len(voices))
            return [
                {
                    "voice_id": v["voice_id"],
                    "name": v["name"],
                    "category": v.get("category", ""),
                    "description": v.get("description", ""),
                    "preview_url": v.get("preview_url", ""),
                    "labels": v.get("labels", {}),
                }
                for v in voices
            ]
    except Exception as e:
        logger.error("Failed to fetch voices: %s", e)
        return []


def generate_city_guide(
    destination_slug: str,
    voice_id: Optional[str] = None,
    force_regenerate: bool = False,
) -> Dict[str, Any]:
    """Generate an audio city guide for a destination.

    1. Check cache first
    2. Fetch summary from MongoDB
    3. Format as natural narration script
    4. Send to ElevenLabs TTS
    5. Cache the result

    Returns:
        Dict with audio_data (bytes), content_type, duration_estimate,
        script, voice_id, cache_hit.
    """
    voice_id = voice_id or config.elevenlabs_default_voice_id
    start = time.perf_counter()

    # Build the narration script
    script = _build_city_guide_script(destination_slug)
    if not script:
        return {"error": "No data available for this destination"}

    # Check cache
    content_hash = hashlib.sha256(script.encode()).hexdigest()[:16]
    cache_key = f"{destination_slug}_{voice_id}_{content_hash}"

    if not force_regenerate:
        cached = mongo_client.get_audio_cache(cache_key)
        if cached:
            logger.info("Cache hit for city guide: %s", cache_key)
            mlflow_logger.log_metrics({"voice_cache_hit": 1})
            return {
                "audio_data": cached["audio_data"],
                "content_type": "audio/mpeg",
                "script": script,
                "voice_id": voice_id,
                "cache_hit": True,
                "cache_key": cache_key,
            }

    # Generate audio via ElevenLabs
    try:
        audio_data = _synthesize_speech(script, voice_id)
    except Exception as e:
        logger.error("ElevenLabs TTS failed: %s", e)
        return {"error": f"Audio generation failed: {str(e)}"}

    latency_ms = (time.perf_counter() - start) * 1000

    # Cache the result
    mongo_client.save_audio_cache(cache_key, audio_data, {
        "destination_slug": destination_slug,
        "voice_id": voice_id,
        "script_length": len(script),
        "audio_size": len(audio_data),
        "latency_ms": latency_ms,
    })

    mlflow_logger.log_metrics({
        "voice_cache_miss": 1,
        "voice_generation_ms": latency_ms,
        "voice_script_chars": len(script),
        "voice_audio_bytes": len(audio_data),
    })

    logger.info(
        "Generated city guide: %s voice=%s chars=%d audio=%d bytes in %.1fs",
        destination_slug, voice_id, len(script), len(audio_data), latency_ms / 1000,
    )

    return {
        "audio_data": audio_data,
        "content_type": "audio/mpeg",
        "script": script,
        "voice_id": voice_id,
        "cache_hit": False,
        "cache_key": cache_key,
        "latency_ms": round(latency_ms, 1),
    }


def generate_pronunciation(terms: List[str], voice_id: Optional[str] = None) -> List[Dict[str, Any]]:
    """Generate pronunciation audio for local terms.

    Args:
        terms: List of local phrases/words to pronounce.
        voice_id: ElevenLabs voice ID.

    Returns:
        List of dicts with term, audio_data, content_type.
    """
    voice_id = voice_id or config.elevenlabs_default_voice_id
    results = []

    for term in terms:
        script = f"{term}. ... {term}."  # Say it twice with a pause
        try:
            audio = _synthesize_speech(script, voice_id)
            results.append({
                "term": term,
                "audio_data": audio,
                "content_type": "audio/mpeg",
            })
        except Exception as e:
            logger.warning("Failed to generate pronunciation for '%s': %s", term, e)
            results.append({"term": term, "error": str(e)})

    return results


def _build_city_guide_script(destination_slug: str) -> str:
    """Build a natural narration script from destination data."""
    dest = mongo_client.get_destination(destination_slug)
    if not dest:
        return ""

    city = dest.get("city", destination_slug.replace("-", " ").title())
    country = dest.get("country", "")
    cost = dest.get("cost_profile", {})
    visa = dest.get("visa_requirements", {})
    summary = mongo_client.get_summary(destination_slug)

    parts = []

    # Introduction
    parts.append(f"Welcome to your guide for studying in {city}, {country}.")

    # Summary
    if summary:
        parts.append(summary.get("summary", "")[:500])

    # Cost section
    if cost:
        monthly = cost.get("total_monthly_moderate", 0)
        rent = cost.get("rent_shared_usd", 0)
        if monthly:
            parts.append(
                f"Let's talk about budget. The average monthly cost for a student in {city} "
                f"is around ${monthly:.0f}. That breaks down to about ${rent:.0f} for "
                f"a shared apartment, plus food, transport, and entertainment."
            )

    # Visa section
    if visa:
        visa_type = visa.get("visa_type", "")
        if visa_type:
            parts.append(
                f"For your visa, you'll likely need a {visa_type}. "
                f"Processing typically takes {visa.get('processing_time', 'a few weeks')}."
            )

    # Student reviews
    reviews = mongo_client.get_reviews_for_destination(destination_slug, limit=3)
    if reviews:
        parts.append(f"Here's what students have said about studying in {city}.")
        for review in reviews[:2]:
            body = review.get("body", review.get("title", ""))[:200]
            if body:
                parts.append(f"One student shared: {body}")

    # Closing
    parts.append(
        f"That wraps up your guide to studying in {city}. "
        f"Remember, every student's experience is unique, and {city} could be "
        f"the perfect place for your next chapter. Good luck with your planning!"
    )

    return " ".join(parts)


def _synthesize_speech(text: str, voice_id: str) -> bytes:
    """Call ElevenLabs TTS API and return audio bytes."""
    url = f"{_BASE_URL}/text-to-speech/{voice_id}"
    payload = {
        "text": text,
        "model_id": config.elevenlabs_model_id,
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75,
            "style": 0.3,
        },
    }

    with httpx.Client(timeout=60) as client:
        response = client.post(
            url,
            json=payload,
            headers=_headers(),
            params={"output_format": config.elevenlabs_output_format},
        )
        response.raise_for_status()
        return response.content


def get_streaming_audio(destination_slug: str, voice_id: Optional[str] = None):
    """Generator that yields audio chunks for streaming playback."""
    voice_id = voice_id or config.elevenlabs_default_voice_id
    script = _build_city_guide_script(destination_slug)
    if not script:
        return

    url = f"{_BASE_URL}/text-to-speech/{voice_id}/stream"
    payload = {
        "text": script,
        "model_id": config.elevenlabs_model_id,
        "voice_settings": {
            "stability": 0.5,
            "similarity_boost": 0.75,
        },
    }

    with httpx.Client(timeout=120) as client:
        with client.stream(
            "POST",
            url,
            json=payload,
            headers=_headers(),
            params={"output_format": config.elevenlabs_output_format},
        ) as response:
            response.raise_for_status()
            for chunk in response.iter_bytes(chunk_size=4096):
                yield chunk
