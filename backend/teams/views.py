"""Team directory endpoints (public read) and ADMIN-only provider synchronization."""

from django.db.models import Count, Q
from rest_framework import generics, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from core.pagination import DirectoryPagination
from teams.models import Team
from teams.providers.base import ProviderError, ProviderNotConfiguredError
from teams.serializers import (
    DirectorySyncSerializer,
    TeamDetailSerializer,
    TeamListSerializer,
)
from teams.services import (
    sync_players_from_provider,
    sync_series_squad_from_provider,
)


class TeamListView(generics.ListAPIView):
    """GET /api/teams?q=&country=&page=&page_size="""

    permission_classes = [AllowAny]
    serializer_class = TeamListSerializer
    pagination_class = DirectoryPagination

    def get_queryset(self):
        qs = (
            Team.objects.annotate(player_count=Count("squad_entries__player", distinct=True))
            .order_by("name", "id")
        )
        q = self.request.query_params.get("q", "").strip()
        country = self.request.query_params.get("country", "").strip()

        if q:
            qs = qs.filter(
                Q(name__icontains=q)
                | Q(short_name__icontains=q)
                | Q(country__icontains=q)
            )
        if country:
            qs = qs.filter(country__iexact=country)
        return qs


class TeamDetailView(generics.RetrieveAPIView):
    """GET /api/teams/{id}"""

    permission_classes = [AllowAny]
    serializer_class = TeamDetailSerializer

    def get_queryset(self):
        return (
            Team.objects.annotate(player_count=Count("squad_entries__player", distinct=True))
            .prefetch_related("squad_entries__player")
        )


class TeamSyncView(APIView):
    """POST /api/teams/sync — ADMIN only. Syncs external cricket directory into PostgreSQL."""

    permission_classes = [IsAdminRole]

    def post(self, request):
        serializer = DirectorySyncSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        params = serializer.validated_data

        try:
            if params["mode"] == "series_squad":
                if not params["series_id"]:
                    return Response(
                        {"detail": "series_id is required when mode is 'series_squad'."},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                summary = sync_series_squad_from_provider(
                    series_id=params["series_id"],
                    season=params["season"],
                )
            else:
                summary = sync_players_from_provider(
                    search=params["search"],
                    offset=params["offset"],
                )
        except ProviderNotConfiguredError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_503_SERVICE_UNAVAILABLE)
        except ProviderError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_502_BAD_GATEWAY)

        return Response(summary, status=status.HTTP_200_OK)
