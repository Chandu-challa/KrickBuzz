"""URL routes for team directory and admin sync endpoints."""

from django.urls import path

from teams.views import TeamDetailView, TeamListView, TeamSyncView

urlpatterns = [
    path("", TeamListView.as_view(), name="teams-list"),
    path("sync", TeamSyncView.as_view(), name="teams-sync"),
    path("<int:pk>", TeamDetailView.as_view(), name="teams-detail"),
]
