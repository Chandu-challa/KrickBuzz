"""URL routes for Match APIs and ADMIN simulator control."""

from django.urls import path

from matches.views import (
    MatchBallsView,
    MatchDetailView,
    MatchListView,
    MatchSimulateView,
)

urlpatterns = [
    path("", MatchListView.as_view(), name="matches-list"),
    path("<str:match_id>", MatchDetailView.as_view(), name="matches-detail"),
    path("<str:match_id>/balls", MatchBallsView.as_view(), name="matches-balls"),
    path("<str:match_id>/simulate", MatchSimulateView.as_view(), name="matches-simulate"),
]
