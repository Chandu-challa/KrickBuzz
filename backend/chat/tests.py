"""Stage 11 tests: fan chat auth, 5-msg/10s rate limit, HTTP 422 moderation, no broadcast on reject."""

from channels.testing import WebsocketCommunicator
from django.test import TestCase, TransactionTestCase, override_settings
from rest_framework.test import APIClient

from accounts.models import User
from chat.models import ChatMessage
from chat.moderation import ModerationResult, moderate_chat_message
from config.asgi import application
from matches.services import ensure_demo_match

IN_MEMORY_CHANNELS = {
    "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
}


class ChatModerationAndRateLimitTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.demo = ensure_demo_match()
        self.user = User.objects.create_user(
            email="chatter@example.com", password="ChatPassword123!", name="Chatter"
        )
        self.token = self.client.post(
            "/api/auth/login",
            {"email": "chatter@example.com", "password": "ChatPassword123!"},
            format="json",
        ).json()["token"]
        self.headers = {"HTTP_AUTHORIZATION": f"Bearer {self.token}"}

    def test_chat_post_requires_authentication(self):
        res = self.client.post("/api/matches/demo/chat", {"text": "Hello!"}, format="json")
        self.assertEqual(res.status_code, 401)

    def test_allowed_message_is_saved_and_listed(self):
        res = self.client.post(
            "/api/matches/demo/chat",
            {"text": "What a cover drive!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["message"]["text"], "What a cover drive!")

        listing = self.client.get("/api/matches/demo/chat")
        self.assertEqual(listing.status_code, 200)
        self.assertEqual(len(listing.json()["messages"]), 1)

    def test_abusive_message_returns_422_and_is_not_listed(self):
        res = self.client.post(
            "/api/matches/demo/chat",
            {"text": "You are such an idiot"},
            format="json",
            **self.headers,
        )
        self.assertEqual(res.status_code, 422)
        self.assertEqual(res.json().get("code"), "moderation_rejected")

        # Saved as REJECTED for audit, never exposed in GET /chat.
        self.assertEqual(
            ChatMessage.objects.filter(
                moderation_status=ChatMessage.ModerationStatus.REJECTED
            ).count(),
            1,
        )
        listing = self.client.get("/api/matches/demo/chat").json()["messages"]
        self.assertEqual(listing, [])

    def test_rate_limit_allows_5_messages_in_10s_and_blocks_6th_with_429(self):
        for i in range(5):
            r = self.client.post(
                "/api/matches/demo/chat",
                {"text": f"Cheer number {i + 1}!"},
                format="json",
                **self.headers,
            )
            self.assertEqual(r.status_code, 201)

        sixth = self.client.post(
            "/api/matches/demo/chat",
            {"text": "Message six too fast!"},
            format="json",
            **self.headers,
        )
        self.assertEqual(sixth.status_code, 429)

    def test_ai_moderator_exception_falls_back_safely(self):
        def broken_ai(_text: str):
            raise TimeoutError("Gemini timed out")

        result = moderate_chat_message("Great over by the bowler!", ai_moderator=broken_ai)
        self.assertTrue(result.allowed)

        blocked = moderate_chat_message(
            "Clean looking text",
            ai_moderator=lambda _t: ModerationResult(allowed=False, reason="Flagged by AI", source="ai"),
        )
        self.assertFalse(blocked.allowed)


@override_settings(CHANNEL_LAYERS=IN_MEMORY_CHANNELS)
class ChatWebSocketBroadcastTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.demo = ensure_demo_match()
        self.user = User.objects.create_user(
            email="wschat@example.com", password="ChatPassword123!", name="WS Chatter"
        )

    async def test_rejected_message_is_never_broadcast_and_approved_is_broadcast(self):
        from asgiref.sync import sync_to_async
        from chat.services import ChatModerationError, post_chat_message

        comm = WebsocketCommunicator(application, "/ws?matchId=demo&since=0")
        self.assertTrue((await comm.connect())[0])
        ready = await comm.receive_json_from(timeout=3)
        self.assertEqual(ready["type"], "ready")

        # Post abusive message -> must raise ChatModerationError and emit NO WS event.
        with self.assertRaises(ChatModerationError):
            await sync_to_async(post_chat_message)(
                user=self.user, match=self.demo, text="Go die you moron"
            )

        # Now post valid message -> must be the FIRST frame delivered!
        await sync_to_async(post_chat_message)(
            user=self.user, match=self.demo, text="Brilliant yorker!"
        )
        msg = await comm.receive_json_from(timeout=3)
        self.assertEqual(msg["type"], "chat")
        self.assertEqual(msg["text"], "Brilliant yorker!")
        self.assertEqual(msg["user_name"], "WS Chatter")
        await comm.disconnect()
