"""Root URL configuration for KRIKBUZZ LIVE backend."""

from django.contrib import admin
from django.urls import include, path

from core.views import health_check

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health", health_check, name="api-health"),
    path("api/auth/", include("accounts.urls")),
]
