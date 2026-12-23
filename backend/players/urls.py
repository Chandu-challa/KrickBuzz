"""URL routes for player directory endpoints."""

from django.urls import path

from players.views import PlayerDetailView, PlayerListView

urlpatterns = [
    path("", PlayerListView.as_view(), name="players-list"),
    path("<int:pk>", PlayerDetailView.as_view(), name="players-detail"),
]
