"""Public read-only player directory endpoints backed by PostgreSQL."""

from django.db.models import Q
from rest_framework import generics
from rest_framework.permissions import AllowAny

from core.pagination import DirectoryPagination
from players.models import Player
from players.serializers import PlayerDetailSerializer, PlayerSummarySerializer


class PlayerListView(generics.ListAPIView):
    """GET /api/players?q=&country=&role=&page=&page_size="""

    permission_classes = [AllowAny]
    serializer_class = PlayerSummarySerializer
    pagination_class = DirectoryPagination

    def get_queryset(self):
        qs = Player.objects.all().order_by("name", "id")
        q = self.request.query_params.get("q", "").strip()
        country = self.request.query_params.get("country", "").strip()
        role = self.request.query_params.get("role", "").strip()

        if q:
            qs = qs.filter(Q(name__icontains=q) | Q(country__icontains=q) | Q(role__icontains=q))
        if country:
            qs = qs.filter(country__iexact=country)
        if role:
            qs = qs.filter(role__icontains=role)
        return qs


class PlayerDetailView(generics.RetrieveAPIView):
    """GET /api/players/{id}"""

    permission_classes = [AllowAny]
    serializer_class = PlayerDetailSerializer
    queryset = Player.objects.prefetch_related("team_entries__team").all()
