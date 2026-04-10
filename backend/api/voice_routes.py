"""ElevenLabs city guide audio routes for AbroadIQ."""

from flask import Blueprint, request, jsonify, Response
import logging

from utils.eleven_labs import generate_city_guide, get_streaming_audio, list_voices

logger = logging.getLogger(__name__)

bp = Blueprint("voice", __name__)


@bp.route("/api/voice", methods=["POST"])
def generate_voice_guide():
    """Generate or stream an ElevenLabs city guide audio narration.

    Request JSON:
        destination (str, required): Destination city slug.
        voice_id (str, optional): ElevenLabs voice ID. Uses the default
            configured voice when omitted.
        stream (bool, optional): If true, returns streaming audio response
            instead of the full generated file. Defaults to false.
        force_regenerate (bool, optional): If true, bypasses the audio cache
            and generates fresh audio. Defaults to false.

    Returns:
        If stream=false: JSON with script text, voice metadata, cache status,
            and a base64-encoded audio payload.
        If stream=true: Streaming audio/mpeg response for direct playback.
    """
    try:
        data = request.get_json() or {}

        destination = data.get("destination")
        if not destination:
            return jsonify({"error": "Missing required field: destination"}), 400

        if not isinstance(destination, str):
            return jsonify({"error": "destination must be a string"}), 400

        voice_id = data.get("voice_id")
        stream = data.get("stream", False)
        force_regenerate = data.get("force_regenerate", False)

        logger.info(
            "Voice request: destination=%s voice_id=%s stream=%s",
            destination, voice_id, stream,
        )

        # Streaming mode: return chunked audio response
        if stream:
            audio_chunks = get_streaming_audio(destination, voice_id)

            def generate():
                try:
                    for chunk in audio_chunks:
                        yield chunk
                except Exception as stream_err:
                    logger.error("Streaming error: %s", stream_err, exc_info=True)

            return Response(
                generate(),
                mimetype="audio/mpeg",
                headers={
                    "Transfer-Encoding": "chunked",
                    "Cache-Control": "no-cache",
                    "X-Content-Type-Options": "nosniff",
                },
            )

        # Non-streaming: generate full audio and return metadata
        result = generate_city_guide(
            destination_slug=destination,
            voice_id=voice_id,
            force_regenerate=force_regenerate,
        )

        if "error" in result:
            return jsonify({"error": result["error"]}), 404

        # Encode audio bytes to base64 for JSON transport
        import base64
        audio_b64 = base64.b64encode(result["audio_data"]).decode("utf-8")

        return jsonify({
            "destination": destination,
            "audio_base64": audio_b64,
            "content_type": result.get("content_type", "audio/mpeg"),
            "script": result.get("script", ""),
            "voice_id": result.get("voice_id", ""),
            "cache_hit": result.get("cache_hit", False),
            "latency_ms": result.get("latency_ms"),
        }), 200

    except Exception as e:
        logger.error("Voice generation failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500


@bp.route("/api/voice/voices", methods=["GET"])
def get_available_voices():
    """List available ElevenLabs voices.

    Returns:
        JSON with a list of voice objects containing voice_id, name,
        category, description, and preview_url.
    """
    try:
        voices = list_voices()
        return jsonify({"voices": voices, "count": len(voices)}), 200
    except Exception as e:
        logger.error("Voice listing failed: %s", e, exc_info=True)
        return jsonify({"error": str(e)}), 500
