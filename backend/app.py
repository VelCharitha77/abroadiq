"""AbroadIQ Flask application entry point.

Creates and configures the Flask app, registers all API blueprints, sets up
logging, ensures MongoDB indexes on startup, and defines global error handlers.

Run:
    python app.py
Or with gunicorn:
    gunicorn "app:create_app()"
"""

from __future__ import annotations

import logging

from flask import Flask, jsonify
from flask_cors import CORS

from config import config


def create_app() -> Flask:
    """Application factory — builds and returns a fully configured Flask app."""

    app = Flask(__name__)

    # ---- CORS ----
    CORS(app, resources={r"/api/*": {"origins": "*"}})

    # ---- Logging ----
    logging.basicConfig(
        level=logging.DEBUG if config.flask_debug else logging.INFO,
        format="%(asctime)s %(name)s %(levelname)s %(message)s",
    )
    logger = logging.getLogger(__name__)

    # ---- Register blueprints ----
    from api.scrape_routes import bp as scrape_bp
    from api.programs_routes import bp as programs_bp
    from api.recommend_routes import bp as recommend_bp
    from api.search_routes import bp as search_bp
    from api.compare_routes import bp as compare_bp
    from api.voice_routes import bp as voice_bp
    from api.eval_routes import bp as eval_bp
    from api.user_routes import bp as user_bp

    app.register_blueprint(scrape_bp)
    app.register_blueprint(programs_bp)
    app.register_blueprint(recommend_bp)
    app.register_blueprint(search_bp)
    app.register_blueprint(compare_bp)
    app.register_blueprint(voice_bp)
    app.register_blueprint(eval_bp)
    app.register_blueprint(user_bp)

    # ---- Startup hooks ----
    with app.app_context():
        from db.mongo_client import ensure_indexes

        try:
            ensure_indexes()
            logger.info("MongoDB indexes ensured successfully")
        except Exception as e:
            logger.warning("MongoDB not available at startup: %s", e)

    # ---- Health check ----
    @app.route("/api/health")
    def health():
        return jsonify({"status": "ok", "app": config.app_name})

    # ---- Error handlers ----
    @app.errorhandler(404)
    def not_found(e):
        return jsonify({"error": "Not found"}), 404

    @app.errorhandler(500)
    def server_error(e):
        return jsonify({"error": "Internal server error"}), 500

    return app


if __name__ == "__main__":
    app = create_app()
    app.run(
        host=config.flask_host,
        port=config.flask_port,
        debug=config.flask_debug,
    )
