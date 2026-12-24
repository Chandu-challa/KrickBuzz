"""Match-scoped fan chat API with rate limiting (429) and moderation (422)."""

from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.permissions import IsAuthenticatedOrReadOnly
from rest_framework.response import Response
from rest_framework.views import APIView

from ai_services.services import moderate_with_gemini
from chat.models import ChatMessage
from chat.serializers import ChatPostSerializer
from chat.services import (
    ChatModerationError,
    ChatRateLimitError,
    post_chat_message,
    serialize_chat_message,
)
from matches.models import Match


class MatchChatView(APIView):
    """
    GET  /api/matches/{id}/chat — returns recent APPROVED messages (public read).
    POST /api/matches/{id}/chat — authenticated post with rate limit & moderation.
      Returns 201 on publish, 429 on >5 msgs/10s, 422 on abusive content.
    """

    permission_classes = [IsAuthenticatedOrReadOnly]

    def get(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        qs = (
            ChatMessage.objects.filter(
                match=match,
                moderation_status=ChatMessage.ModerationStatus.APPROVED,
            )
            .select_related("user")
            .order_by("-created_at")[:60]
        )
        messages = [serialize_chat_message(m) for m in reversed(list(qs))]
        return Response({"messages": messages})

    def post(self, request, match_id: str):
        match = get_object_or_404(Match, id=match_id)
        serializer = ChatPostSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        try:
            msg = post_chat_message(
                user=request.user,
                match=match,
                text=serializer.validated_data["text"],
                ai_moderator=moderate_with_gemini,
            )
        except ChatRateLimitError as exc:
            return Response(
                {"detail": str(exc)},
                status=status.HTTP_429_TOO_MANY_REQUESTS,
            )
        except ChatModerationError as exc:
            return Response(
                {"detail": str(exc), "code": "moderation_rejected"},
                status=status.HTTP_422_UNPROCESSABLE_ENTITY,
            )

        return Response(
            {"message": serialize_chat_message(msg)},
            status=status.HTTP_201_CREATED,
        )
