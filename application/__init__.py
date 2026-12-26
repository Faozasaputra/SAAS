import logging
import mimetypes
from logging.handlers import RotatingFileHandler

from flask import Flask, jsonify, redirect, render_template, request, url_for
from flask_login import current_user
from flask_wtf.csrf import CSRFError
from sqlalchemy.exc import IntegrityError
from werkzeug.exceptions import HTTPException

from .config import BASE_DIR, Config
from .extensions import csrf, db, login_manager, migrate
from .permissions import can
from .utils.errors import AppError

# Registry Windows kadang memetakan .js ke text/plain sehingga browser menolak modul JavaScript.
mimetypes.add_type("text/javascript", ".js")

CONTENT_POLICY = ("default-src 'self'; img-src 'self' data: blob:; style-src 'self'; script-src 'self'; "
                  "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'")


def create_app(config=Config):
    app = Flask(__name__)
    app.config.from_object(config)
    if not app.config["SECRET_KEY"]:
        raise RuntimeError("SECRET_KEY belum diisi. Jalankan scripts/setup.ps1 atau isi berkas .env.")

    db.init_app(app)
    migrate.init_app(app, db, directory=str(BASE_DIR / "database" / "migrations"))
    csrf.init_app(app)
    login_manager.init_app(app)
    _configure_login()
    _configure_logging(app)

    from . import commands, routes
    routes.register(app)
    commands.register(app)
    _register_errors(app)

    @app.after_request
    def security_headers(response):
        response.headers.setdefault("Content-Security-Policy", CONTENT_POLICY)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "same-origin")
        if request.endpoint != "static":
            response.headers.setdefault("Cache-Control", "no-store")
        return response

    @app.context_processor
    def helpers():
        from .routes import serializers
        from .services import accounts, settings
        signed_in = current_user.is_authenticated
        return {"can": lambda permission: can(current_user, permission), "setting": settings.get,
                "prefs": accounts.preferences(current_user) if signed_in else {"theme": "sistem", "motion": "aktif"},
                "photo_url": serializers.photo(current_user) if signed_in else None}

    return app


def _configure_login():
    from .models import User

    @login_manager.user_loader
    def load(identity):
        user_id, _, version = identity.partition(":")
        user = db.session.get(User, int(user_id)) if user_id.isdigit() else None
        return user if user and user.is_enabled and str(user.session_version) == version else None

    @login_manager.unauthorized_handler
    def unauthorized():
        target = request.path if request.path != "/" else None
        return redirect(url_for("pages.login", next=target))


def _configure_logging(app):
    if app.testing or logging.getLogger("saas").handlers:
        return
    app.config["LOG_DIR"].mkdir(exist_ok=True)
    handler = RotatingFileHandler(app.config["LOG_DIR"] / "web.log", maxBytes=2_000_000, backupCount=5, encoding="utf-8", delay=True)
    handler.setFormatter(logging.Formatter("%(asctime)s %(levelname)s %(name)s %(message)s"))
    logger = logging.getLogger("saas")
    logger.setLevel(logging.INFO)
    logger.addHandler(handler)
    app.logger.addHandler(handler)


def _register_errors(app):
    def respond(status, code, message, fields=None):
        db.session.rollback()
        if request.path.startswith("/api/"):
            return jsonify(error={"code": code, "message": message, "fields": fields or {}}), status
        return render_template("error.html", status=status, message=message), status

    @app.errorhandler(AppError)
    def app_error(error):
        return respond(error.status, error.code, error.message, error.fields)

    @app.errorhandler(CSRFError)
    def csrf_error(error):
        return respond(400, "csrf_failed", "Token keamanan tidak berlaku. Muat ulang halaman.")

    @app.errorhandler(IntegrityError)
    def integrity_error(error):
        app.logger.warning("Integrity error: %s", error.orig)
        return respond(409, "conflict", "Data berubah atau masih dipakai data lain. Muat ulang lalu coba lagi.")

    @app.errorhandler(HTTPException)
    def http_error(error):
        messages = {403: "Peran Anda tidak memiliki izin membuka halaman ini.", 404: "Halaman atau data tidak ditemukan.",
                    405: "Metode tidak didukung.", 413: "Ukuran berkas melebihi 10 MB."}
        return respond(error.code, error.name.lower().replace(" ", "_"), messages.get(error.code, "Permintaan tidak bisa diproses."))

    @app.errorhandler(Exception)
    def unexpected(error):
        app.logger.exception("Kesalahan tak terduga pada %s", request.path)
        db.session.rollback()
        try:
            from .services import audit
            audit.record("error", type(error).__name__, f"Kesalahan server pada {request.method} {request.path}")
            db.session.commit()
        except Exception:
            app.logger.exception("Kesalahan tidak dapat dicatat ke database")
        return respond(500, "server_error", "Terjadi kesalahan di server. Detailnya tersimpan di log.")
