"""
Django settings for KRIKBUZZ LIVE backend.

Environment variables are loaded from backend/.env (never committed to Git).
"""

from datetime import timedelta
import os
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlparse

from django.core.exceptions import ImproperlyConfigured
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")


def _env_bool(name: str, default: bool = False) -> bool:
    return os.getenv(name, str(default)).strip().lower() in {"1", "true", "yes", "on"}


def _env_list(name: str, default: str = "") -> list[str]:
    raw = os.getenv(name, default)
    return [item.strip() for item in raw.split(",") if item.strip()]


def _parse_database_url(database_url: str) -> dict:
    """Parse a PostgreSQL connection URL (e.g. Neon) into Django DATABASES config."""
    parsed = urlparse(database_url)
    if parsed.scheme not in {"postgres", "postgresql"}:
        raise ImproperlyConfigured(
            f"Unsupported DATABASE_URL scheme '{parsed.scheme}'. Expected postgresql://"
        )

    query = parse_qs(parsed.query)
    options: dict = {}
    if "sslmode" in query and query["sslmode"]:
        options["sslmode"] = query["sslmode"][0]
    if "channel_binding" in query and query["channel_binding"]:
        options["channel_binding"] = query["channel_binding"][0]

    # If using a Neon PgBouncer transaction-pooled host, server-side cursors must be off.
    is_pooler = "-pooler." in (parsed.hostname or "")

    return {
        "ENGINE": "django.db.backends.postgresql",
        "NAME": unquote(parsed.path.lstrip("/")),
        "USER": unquote(parsed.username or ""),
        "PASSWORD": unquote(parsed.password or ""),
        "HOST": parsed.hostname or "",
        "PORT": str(parsed.port or 5432),
        "OPTIONS": options,
        "CONN_MAX_AGE": 0 if is_pooler else 60,
        "DISABLE_SERVER_SIDE_CURSORS": is_pooler,
    }


DEBUG = _env_bool("DJANGO_DEBUG", default=False)

SECRET_KEY = os.getenv("DJANGO_SECRET_KEY", "")
if not SECRET_KEY:
    if DEBUG:
        # Local dev fallback only — production MUST supply DJANGO_SECRET_KEY.
        SECRET_KEY = "django-insecure-local-dev-only-change-before-deploy"
    else:
        raise ImproperlyConfigured("DJANGO_SECRET_KEY must be set when DJANGO_DEBUG is False.")

_default_hosts = "localhost,127.0.0.1,10.40.20.15" if DEBUG else "localhost,127.0.0.1"
ALLOWED_HOSTS = _env_list("DJANGO_ALLOWED_HOSTS", _default_hosts)

INSTALLED_APPS = [
    # daphne must be first so runserver serves both HTTP and WebSockets via ASGI.
    "daphne",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    # Third-party apps
    "rest_framework",
    "corsheaders",
    "channels",
    # Local apps
    "core",
    "accounts",
    "teams",
    "players",
    "matches",
    "predictions",
    "chat",
    "ai_services",
    "realtime",
]

MIDDLEWARE = [
    "django.middleware.security.SecurityMiddleware",
    "corsheaders.middleware.CorsMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "DIRS": [],
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

WSGI_APPLICATION = "config.wsgi.application"
ASGI_APPLICATION = "config.asgi.application"

# Database: Neon PostgreSQL via DATABASE_URL.
# Isolated SQLite fallback is allowed ONLY when USE_SQLITE_FOR_DEV=1 is explicitly set.
DATABASE_URL = os.getenv("DATABASE_URL", "").strip()
USE_SQLITE_FOR_DEV = _env_bool("USE_SQLITE_FOR_DEV", default=False)

if DATABASE_URL:
    DATABASES = {"default": _parse_database_url(DATABASE_URL)}
elif USE_SQLITE_FOR_DEV:
    DATABASES = {
        "default": {
            "ENGINE": "django.db.backends.sqlite3",
            "NAME": BASE_DIR / "db.sqlite3",
            "OPTIONS": {
                "timeout": 20,
            },
        }
    }
else:
    raise ImproperlyConfigured(
        "DATABASE_URL is not set. Copy backend/.env.example to backend/.env and add your "
        "Neon PostgreSQL URL (or set USE_SQLITE_FOR_DEV=1 temporarily for local tests)."
    )

# Channel Layer: Upstash Redis via RedisPubSubChannelLayer to avoid heavy polling commands.
# Falls back to InMemoryChannelLayer when REDIS_URL is empty (single-process local dev/tests).
REDIS_URL = os.getenv("REDIS_URL", "").strip()
if REDIS_URL:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels_redis.pubsub.RedisPubSubChannelLayer",
            "CONFIG": {
                "hosts": [REDIS_URL],
            },
        }
    }
else:
    CHANNEL_LAYERS = {
        "default": {
            "BACKEND": "channels.layers.InMemoryChannelLayer",
        }
    }

AUTH_USER_MODEL = "accounts.User"

AUTH_PASSWORD_VALIDATORS = [
    {"NAME": "django.contrib.auth.password_validation.UserAttributeSimilarityValidator"},
    {"NAME": "django.contrib.auth.password_validation.MinimumLengthValidator"},
    {"NAME": "django.contrib.auth.password_validation.CommonPasswordValidator"},
    {"NAME": "django.contrib.auth.password_validation.NumericPasswordValidator"},
]

LANGUAGE_CODE = "en-us"
TIME_ZONE = "Asia/Kolkata"
USE_I18N = True
USE_TZ = True

STATIC_URL = "static/"
STATIC_ROOT = BASE_DIR / "staticfiles"
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# CORS: strictly allow explicit origins (never wildcard "*").
# LAN dev origins are included ONLY when DEBUG=True.
_default_cors = (
    "http://localhost:3000,http://127.0.0.1:3000,"
    "http://localhost:3001,http://127.0.0.1:3001,"
    "http://10.40.20.15:3001"
    if DEBUG
    else ""
)
CORS_ALLOWED_ORIGINS = _env_list("CORS_ALLOWED_ORIGINS", _default_cors)
CORS_ALLOW_CREDENTIALS = True

# Production security hardening (active whenever DJANGO_DEBUG=False)
if not DEBUG:
    SECURE_PROXY_SSL_HEADER = ("HTTP_X_FORWARDED_PROTO", "https")
    SECURE_SSL_REDIRECT = _env_bool("DJANGO_SECURE_SSL_REDIRECT", default=True)
    SESSION_COOKIE_SECURE = True
    CSRF_COOKIE_SECURE = True
    SECURE_HSTS_SECONDS = int(os.getenv("DJANGO_SECURE_HSTS_SECONDS", "31536000"))
    SECURE_HSTS_INCLUDE_SUBDOMAINS = True
    SECURE_HSTS_PRELOAD = True
    SECURE_CONTENT_TYPE_NOSNIFF = True
    X_FRAME_OPTIONS = "DENY"

REST_FRAMEWORK = {
    "DEFAULT_AUTHENTICATION_CLASSES": [
        "rest_framework_simplejwt.authentication.JWTAuthentication",
    ],
    # Default-deny: every endpoint requires authentication unless explicitly marked AllowAny.
    "DEFAULT_PERMISSION_CLASSES": [
        "rest_framework.permissions.IsAuthenticated",
    ],
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
    ],
}
if DEBUG:
    REST_FRAMEWORK["DEFAULT_RENDERER_CLASSES"].append(
        "rest_framework.renderers.BrowsableAPIRenderer"
    )

SIMPLE_JWT = {
    "ACCESS_TOKEN_LIFETIME": timedelta(hours=2),
    "REFRESH_TOKEN_LIFETIME": timedelta(days=7),
    "AUTH_HEADER_TYPES": ("Bearer",),
    "USER_ID_FIELD": "id",
    "USER_ID_CLAIM": "user_id",
}

# AI & external provider settings (never exposed to frontend).
# Defensively strip accidental surrounding quotes from dashboard env editors.
def _env_secret(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip().strip('"').strip("'").strip()


GEMINI_API_KEY = _env_secret("GEMINI_API_KEY")
GEMINI_MODEL = _env_secret("GEMINI_MODEL", "gemini-2.5-flash") or "gemini-2.5-flash"
CRICKET_API_KEY = _env_secret("CRICKET_API_KEY")
