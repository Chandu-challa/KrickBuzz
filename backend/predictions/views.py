"""Prediction submission, user prediction history, and public leaderboard endpoints."""

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from matches.models import Match
from predictions.models import Prediction
from predictions.serializers import PredictionSerializer, PredictionSubmitSerializer
from predictions.services import (
    DuplicatePredictionError,
    PredictionLockedError,
    get_leaderboard,
    get_next_open_over,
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


class MatchMyPredictionsView(APIView):
    """GET /api/matches/{id}/predictions/me — authenticated fan's predictions & open over."""

    permission_classes = [IsAuthenticated]

    def get(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        next_innings, next_over = get_next_open_over(match)
        preds = Prediction.objects.filter(match=match, user=request.user).order_by(
            "-innings", "-over_number"
        )
        return Response(
            {
                "next_open": {"innings": next_innings, "over": next_over},
                "predictions": PredictionSerializer(preds, many=True).data,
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
