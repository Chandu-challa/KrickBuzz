"""Prediction submission, milestone predictions, profile history, and leaderboard endpoints."""

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from accounts.serializers import UserSerializer
from matches.models import Match
from predictions.models import MilestonePrediction, Prediction
from predictions.serializers import (
    MilestonePredictionSerializer,
    MilestonePredictionSubmitSerializer,
    PredictionSerializer,
    PredictionSubmitSerializer,
)
from predictions.services import (
    DuplicatePredictionError,
    InvalidMilestoneBucketError,
    PredictionLockedError,
    get_leaderboard,
    get_milestones_status,
    get_next_open_over,
    get_open_overs,
    get_user_prediction_history,
    submit_milestone_prediction,
    submit_prediction,
)


class MatchPredictionCreateView(APIView):
    """POST /api/matches/{id}/predictions — authenticated fan submits over prediction."""

    permission_classes = [IsAuthenticated]

    def post(self, request, match_id: str):
        get_object_or_404(Match, id=match_id)
        serializer = PredictionSubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            prediction = submit_prediction(
                user=request.user,
                match_id=match_id,
                innings_number=data["innings"],
                over_number=data["over"],
                bucket=data["bucket"],
            )
        except PredictionLockedError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except DuplicatePredictionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            {"prediction": PredictionSerializer(prediction).data},
            status=status.HTTP_201_CREATED,
        )


class MatchMilestonePredictionCreateView(APIView):
    """POST /api/matches/{id}/predictions/milestones — 6/10/15/20-over score prediction."""

    permission_classes = [IsAuthenticated]

    def post(self, request, match_id: str):
        get_object_or_404(Match, id=match_id)
        serializer = MilestonePredictionSubmitSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        try:
            mp = submit_milestone_prediction(
                user=request.user,
                match_id=match_id,
                innings_number=data["innings"],
                milestone_overs=data["milestone_overs"],
                bucket=data["bucket"],
            )
        except (PredictionLockedError, InvalidMilestoneBucketError) as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        except DuplicatePredictionError as exc:
            return Response({"detail": str(exc)}, status=status.HTTP_409_CONFLICT)

        return Response(
            {"milestone_prediction": MilestonePredictionSerializer(mp).data},
            status=status.HTTP_201_CREATED,
        )


class MatchMyPredictionsView(APIView):
    """GET /api/matches/{id}/predictions/me — authenticated fan's match predictions & milestones."""

    permission_classes = [IsAuthenticated]

    def get(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        next_innings, next_over = get_next_open_over(match)
        _, open_overs = get_open_overs(match)
        preds = Prediction.objects.filter(match=match, user=request.user).order_by(
            "-innings", "-over_number"
        )
        milestone_preds = MilestonePrediction.objects.filter(
            match=match, user=request.user
        ).order_by("-innings", "milestone_overs")
        return Response(
            {
                "next_open": {"innings": next_innings, "over": next_over},
                "open_overs": open_overs,
                "overs_limit": match.overs_limit,
                "current_innings": match.current_innings_number,
                "predictions": PredictionSerializer(preds, many=True).data,
                "milestones": get_milestones_status(match, request.user),
                "milestone_predictions": MilestonePredictionSerializer(
                    milestone_preds, many=True
                ).data,
            }
        )


class MyPredictionHistoryView(APIView):
    """GET /api/predictions/me — authenticated user's cross-match prediction history & points."""

    permission_classes = [IsAuthenticated]

    def get(self, request):
        history = get_user_prediction_history(request.user)
        return Response(
            {
                "user": UserSerializer(request.user).data,
                **history,
            }
        )


class MatchLeaderboardView(APIView):
    """GET /api/matches/{id}/leaderboard — public ranked standings for a match."""

    permission_classes = [AllowAny]

    def get(self, request, match_id: str):
        get_object_or_404(Match, id=match_id)
        return Response(
            {
                "match_id": match_id,
                "leaderboard": get_leaderboard(match_id),
            }
        )
