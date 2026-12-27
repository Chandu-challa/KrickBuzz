"""Match listing, scoreboard detail, replay balls API, and ADMIN simulator control."""

from django.db.models import Max
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.permissions import IsAdminRole
from matches.models import Ball, Match
from matches.serializers import (
    InningsSummarySerializer,
    MatchSummarySerializer,
    SimulateActionSerializer,
)
from matches.services import (
    compute_innings_stats,
    compute_tournament_standings,
    record_delivery,
)
from realtime.broadcast import serialize_ball_event


class MatchListView(APIView):
    """GET /api/matches — lists live, upcoming, and completed matches."""

    permission_classes = [AllowAny]

    def get(self, request):
        status_filter = request.query_params.get("status", "").strip().upper()
        qs = Match.objects.select_related("team_a", "team_b").prefetch_related(
            "innings__batting_team", "innings__bowling_team"
        )
        if status_filter:
            qs = qs.filter(status=status_filter)

        matches = list(qs.order_by("-status", "id"))
        # Put 'demo' match first for fast discovery.
        matches.sort(key=lambda m: (0 if m.id == "demo" else 1, m.id))
        return Response({"matches": MatchSummarySerializer(matches, many=True).data})


class TournamentStandingsView(APIView):
    """GET /api/matches/standings — IPL/CREX-style Points Table & verified tournament records."""

    permission_classes = [AllowAny]

    def get(self, request):
        data = compute_tournament_standings()
        return Response(
            {
                **data,
                "note": "Computed strictly from completed persisted tournament matches (excludes continuous demo stream).",
            }
        )


class MatchDetailView(APIView):
    """GET /api/matches/{id} — full live scoreboard snapshot derived from PostgreSQL."""

    permission_classes = [AllowAny]

    def get(self, request, match_id: str):
        match = get_object_or_404(
            Match.objects.select_related("team_a", "team_b"),
            id=match_id,
        )
        # Only load & compute stats for the latest 2 innings so endless 'demo'
        # rollover never causes an N+1 scan across hundreds of archived innings.
        innings_list = list(
            match.innings.select_related("batting_team", "bowling_team")
            .order_by("-innings_number")[:2]
        )
        innings_list.reverse()
        match._recent_innings = innings_list

        current_inn = next(
            (i for i in innings_list if i.innings_number == match.current_innings_number),
            innings_list[-1] if innings_list else None,
        )

        # Full batting & bowling tables for the active pair of innings (supports 1st & 2nd tabs).
        innings_stats = {
            str(inn.innings_number): compute_innings_stats(inn)
            for inn in innings_list
        }
        stats = (
            innings_stats.get(str(current_inn.innings_number), {"batting": [], "bowling": []})
            if current_inn
            else {"batting": [], "bowling": []}
        )
        # Return the latest 60 deliveries (~10 overs) so Match Centre loads fast with
        # rich commentary, Over-by-Over bars, and Fall of Wickets in a single request.
        recent_qs = (
            Ball.objects.filter(match=match)
            .select_related("innings")
            .order_by("-seq")[:60]
        )
        recent_balls = [serialize_ball_event(b) for b in reversed(list(recent_qs))]
        last_seq = (
            recent_balls[-1]["seq"]
            if recent_balls
            else (Ball.objects.filter(match=match).aggregate(m=Max("seq"))["m"] or 0)
        )

        display_innings_map = {
            inn.innings_number: idx + 1 for idx, inn in enumerate(innings_list)
        }
        return Response(
            {
                "match": MatchSummarySerializer(match).data,
                "innings": InningsSummarySerializer(
                    innings_list,
                    many=True,
                    context={"display_innings_map": display_innings_map},
                ).data,
                "innings_stats": innings_stats,
                "current_stats": stats,
                "recent_balls": recent_balls,
                "last_seq": last_seq,
            }
        )


class MatchBallsView(APIView):
    """
    GET /api/matches/{id}/balls?since={seq}
    Mandatory assessment contract:
      returns { "balls": [...] } containing every persisted delivery after `since`
      in strictly ascending sequence order.
    """

    permission_classes = [AllowAny]

    def get(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        raw_since = request.query_params.get("since", "0").strip()
        try:
            since = int(raw_since)
        except ValueError:
            return Response(
                {"detail": "Query parameter 'since' must be a non-negative integer."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if since < 0:
            return Response(
                {"detail": "Query parameter 'since' cannot be negative."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        balls = (
            Ball.objects.filter(match=match, seq__gt=since)
            .select_related("innings")
            .order_by("seq")
        )
        return Response({"balls": [serialize_ball_event(b) for b in balls]})


class MatchSimulateView(APIView):
    """
    POST /api/matches/{id}/simulate — ADMIN only.
    Supports action: 'start' | 'stop' | 'toggle' | 'step'.
    """

    permission_classes = [IsAdminRole]

    def post(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        serializer = SimulateActionSerializer(data=request.data or {})
        serializer.is_valid(raise_exception=True)
        action = serializer.validated_data["action"]

        if action == "step":
            ball = record_delivery(match.id, continuous_demo=True)
            match.refresh_from_db()
            return Response(
                {
                    "status": "ok",
                    "action": "step",
                    "simulator_running": match.simulator_running,
                    "ball": serialize_ball_event(ball),
                },
                status=status.HTTP_200_OK,
            )

        if action == "start":
            running = True
        elif action == "stop":
            running = False
        else:
            running = not match.simulator_running

        match.simulator_running = running
        match.simulator_updated_at = timezone.now()
        if running:
            match.status = Match.Status.LIVE
        elif match.status == Match.Status.LIVE:
            match.status = Match.Status.PAUSED
        match.save(update_fields=["simulator_running", "simulator_updated_at", "status", "updated_at"])

        return Response(
            {
                "status": "ok",
                "action": "start" if running else "stop",
                "simulator_running": match.simulator_running,
                "match_status": match.status,
            },
            status=status.HTTP_200_OK,
        )
