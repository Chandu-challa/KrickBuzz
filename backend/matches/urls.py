"""URL routes for Match APIs, predictions, leaderboard, chat, and simulator control."""

from django.urls import path

from ai_services.views import MatchAskView
from chat.views import MatchChatView
from matches.views import (
    MatchBallsView,
    MatchDetailView,
    MatchListView,
    MatchSimulateView,
    TournamentStandingsView,
)
from predictions.views import (
    MatchLeaderboardView,
    MatchMilestonePredictionCreateView,
    MatchMyPredictionsView,
    MatchPredictionCreateView,
)

urlpatterns = [
    path("", MatchListView.as_view(), name="matches-list"),
    path("standings", TournamentStandingsView.as_view(), name="matches-standings"),
    path("<str:match_id>", MatchDetailView.as_view(), name="matches-detail"),
    path("<str:match_id>/balls", MatchBallsView.as_view(), name="matches-balls"),
    path("<str:match_id>/simulate", MatchSimulateView.as_view(), name="matches-simulate"),
    path("<str:match_id>/predictions", MatchPredictionCreateView.as_view(), name="matches-predictions"),
    path("<str:match_id>/predictions/milestones", MatchMilestonePredictionCreateView.as_view(), name="matches-predictions-milestones"),
    path("<str:match_id>/predictions/me", MatchMyPredictionsView.as_view(), name="matches-predictions-me"),
    path("<str:match_id>/leaderboard", MatchLeaderboardView.as_view(), name="matches-leaderboard"),
    path("<str:match_id>/chat", MatchChatView.as_view(), name="matches-chat"),
    path("<str:match_id>/ask", MatchAskView.as_view(), name="matches-ask"),
]
