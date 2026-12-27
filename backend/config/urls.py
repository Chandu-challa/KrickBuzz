"""Root URL configuration for KRIKBUZZ LIVE backend."""

from django.contrib import admin
from django.urls import include, path

from core.views import health_check
from matches.views import MatchListView
from players.views import PlayerListView
from predictions.views import MyPredictionHistoryView
from teams.views import TeamListView

urlpatterns = [
    path("admin/", admin.site.urls),
    path("api/health", health_check, name="api-health"),
    path("api/auth/", include("accounts.urls")),
    path("api/predictions/me", MyPredictionHistoryView.as_view(), name="my-prediction-history"),
    path("api/teams", TeamListView.as_view(), name="teams-list-noslash"),
    path("api/teams/", include("teams.urls")),
    path("api/players", PlayerListView.as_view(), name="players-list-noslash"),
    path("api/players/", include("players.urls")),
    path("api/matches", MatchListView.as_view(), name="matches-list-noslash"),
    path("api/matches/", include("matches.urls")),
]
