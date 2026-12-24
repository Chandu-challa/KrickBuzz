"""Ask the Match REST API endpoint grounded strictly in PostgreSQL."""

from django.shortcuts import get_object_or_404
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from ai_services.services import ask_the_match
from matches.models import Match


class AskMatchSerializer(serializers.Serializer):
    question = serializers.CharField(max_length=400, allow_blank=False, trim_whitespace=True)

    def validate_question(self, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise serializers.ValidationError("Question cannot be empty.")
        return cleaned


class MatchAskView(APIView):
    """
    POST /api/matches/{id}/ask
    Mandatory contract:
      Request:  { "question": "How many runs has the team scored?" }
      Response: { "answer": "..." }
    """

    permission_classes = [AllowAny]

    def post(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        serializer = AskMatchSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        result = ask_the_match(
            match=match,
            question=serializer.validated_data["question"],
        )
        return Response(result, status=status.HTTP_200_OK)
