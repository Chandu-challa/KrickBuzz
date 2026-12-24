"""
Stage 9 automated WebSocket & zero-gap replay tests using Channels WebsocketCommunicator.

Covers:
- Normal streaming of 20 deliveries with increasing seq
- Multi-client fan-out receiving identical ordered events
- Disconnect -> missed balls -> reconnect with ?since= complete replay
- Concurrent live event buffered during replay (zero gap, zero duplicate)
- Duplicate seq suppression
- Latency measurement (< 1s local)
- Invalid matchId / negative since / invalid JWT rejections
"""

import time

from channels.layers import get_channel_layer
from channels.testing import WebsocketCommunicator
from django.test import TransactionTestCase, override_settings
from rest_framework_simplejwt.tokens import RefreshToken

from accounts.models import User
from config.asgi import application
from matches.models import Ball
from matches.scoring import DeliveryOutcome
from matches.services import ensure_demo_match, record_delivery
from realtime.broadcast import match_group_name, serialize_ball_event
from realtime.consumers import MatchStreamConsumer


IN_MEMORY_CHANNELS = {
    "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
}


@override_settings(CHANNEL_LAYERS=IN_MEMORY_CHANNELS)
class MatchWebSocketTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        self.demo = ensure_demo_match()
        self.user = User.objects.create_user(
            email="wsfan@example.com",
            password="WsFanPassword123!",
            name="WS Fan",
        )

    async def _receive_until_ready(self, communicator) -> list[dict]:
        balls = []
        while True:
            msg = await communicator.receive_json_from(timeout=3)
            if msg.get("type") == "ready":
                break
            balls.append(msg)
        return balls

    async def test_stream_20_deliveries_in_strictly_increasing_sequence(self):
        communicator = WebsocketCommunicator(application, "/ws?matchId=demo&since=0")
        connected, _ = await communicator.connect()
        self.assertTrue(connected)

        initial = await self._receive_until_ready(communicator)
        self.assertEqual(initial, [])

        # Generate 20 deliveries through the real persistence + on_commit broadcast path.
        from asgiref.sync import sync_to_async

        for _ in range(20):
            await sync_to_async(record_delivery)(
                "demo",
                outcome=DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True),
            )

        received_seqs = []
        for _ in range(20):
            msg = await communicator.receive_json_from(timeout=3)
            self.assertEqual(msg["type"], "ball")
            received_seqs.append(msg["seq"])

        self.assertEqual(received_seqs, list(range(1, 21)))
        await communicator.disconnect()

    async def test_multiple_clients_receive_identical_ordered_events_under_1s(self):
        c1 = WebsocketCommunicator(application, "/ws?matchId=demo&since=0")
        c2 = WebsocketCommunicator(application, "/ws?matchId=demo&since=0")
        self.assertTrue((await c1.connect())[0])
        self.assertTrue((await c2.connect())[0])
        await self._receive_until_ready(c1)
        await self._receive_until_ready(c2)

        from asgiref.sync import sync_to_async

        t0 = time.perf_counter()
        await sync_to_async(record_delivery)(
            "demo",
            outcome=DeliveryOutcome(Ball.DeliveryType.FOUR, Ball.ExtraType.NONE, 4, 0, True),
        )
        m1 = await c1.receive_json_from(timeout=3)
        m2 = await c2.receive_json_from(timeout=3)
        elapsed_ms = (time.perf_counter() - t0) * 1000

        self.assertEqual(m1["seq"], 1)
        self.assertEqual(m2["seq"], 1)
        self.assertEqual(m1["total_runs"], 4)
        self.assertLess(elapsed_ms, 1000.0)

        await c1.disconnect()
        await c2.disconnect()

    async def test_disconnect_and_reconnect_replays_all_missed_balls_without_duplicates(self):
        from asgiref.sync import sync_to_async

        # Deliver first 5 balls while client 1 is connected.
        c1 = WebsocketCommunicator(application, "/ws?matchId=demo&since=0")
        self.assertTrue((await c1.connect())[0])
        await self._receive_until_ready(c1)

        for _ in range(5):
            await sync_to_async(record_delivery)("demo")
        last_seen = 0
        for _ in range(5):
            msg = await c1.receive_json_from(timeout=3)
            last_seen = msg["seq"]
        self.assertEqual(last_seen, 5)
        await c1.disconnect()

        # Simulate missed deliveries 6..12 while disconnected.
        for _ in range(7):
            await sync_to_async(record_delivery)("demo")

        # Reconnect with since=5 and confirm exact ordered replay [6..12].
        c2 = WebsocketCommunicator(application, "/ws?matchId=demo&since=5")
        self.assertTrue((await c2.connect())[0])
        replayed = await self._receive_until_ready(c2)
        self.assertEqual([b["seq"] for b in replayed], [6, 7, 8, 9, 10, 11, 12])

        # New live ball 13 continues smoothly without overlap.
        await sync_to_async(record_delivery)("demo")
        live = await c2.receive_json_from(timeout=3)
        self.assertEqual(live["seq"], 13)
        await c2.disconnect()

    async def test_duplicate_event_suppression(self):
        from asgiref.sync import sync_to_async

        communicator = WebsocketCommunicator(application, "/ws?matchId=demo&since=0")
        self.assertTrue((await communicator.connect())[0])
        await self._receive_until_ready(communicator)

        ball = await sync_to_async(record_delivery)("demo")
        first = await communicator.receive_json_from(timeout=3)
        self.assertEqual(first["seq"], ball.seq)

        # Explicitly inject duplicate seq=1 directly into the channel group, followed by seq=2.
        layer = get_channel_layer()
        dup_payload = await sync_to_async(serialize_ball_event)(ball)
        await layer.group_send(
            match_group_name("demo"),
            {"type": "ball.event", "payload": dup_payload},
        )
        ball2 = await sync_to_async(record_delivery)("demo")

        next_msg = await communicator.receive_json_from(timeout=3)
        # Duplicate seq=1 must be suppressed — next delivered message is seq=2!
        self.assertEqual(next_msg["seq"], ball2.seq)
        await communicator.disconnect()

    async def test_live_event_buffered_during_replay_prevents_gap_and_duplicate(self):
        from asgiref.sync import sync_to_async

        # Seed balls 1 and 2 in DB.
        await sync_to_async(record_delivery)("demo")
        await sync_to_async(record_delivery)("demo")

        consumer = MatchStreamConsumer()
        consumer.match_id = "demo"
        consumer.group_name = match_group_name("demo")
        consumer.replaying = True
        consumer.live_buffer = []
        consumer.max_sent_seq = 0

        sent: list[dict] = []

        async def capture_send(data):
            sent.append(data)

        consumer.send_json = capture_send

        # Simulate concurrent events arriving while replay DB query runs:
        # seq=2 overlaps DB result (must be deduplicated), seq=3 is brand new (must arrive!).
        await consumer.ball_event({"payload": {"type": "ball", "seq": 2}})
        await consumer.ball_event({"payload": {"type": "ball", "seq": 3}})

        replayed_count = await consumer._replay_missed_and_drain(0)
        self.assertEqual([m["seq"] for m in sent], [1, 2, 3])
        self.assertEqual(replayed_count, 3)
        self.assertFalse(consumer.replaying)
        self.assertEqual(consumer.max_sent_seq, 3)

    async def test_invalid_params_and_tokens_rejected(self):
        # Missing matchId -> 4400
        c_missing = WebsocketCommunicator(application, "/ws?since=0")
        self.assertFalse((await c_missing.connect())[0])

        # Negative since -> 4400
        c_neg = WebsocketCommunicator(application, "/ws?matchId=demo&since=-2")
        self.assertFalse((await c_neg.connect())[0])

        # Nonexistent matchId -> 4404
        c_404 = WebsocketCommunicator(application, "/ws?matchId=unknown&since=0")
        self.assertFalse((await c_404.connect())[0])

        # Invalid JWT token -> 4401
        c_bad_jwt = WebsocketCommunicator(application, "/ws?matchId=demo&since=0&token=bad.jwt")
        self.assertFalse((await c_bad_jwt.connect())[0])

        # Valid JWT token -> accepted
        valid_token = str(RefreshToken.for_user(self.user).access_token)
        c_ok = WebsocketCommunicator(
            application, f"/ws?matchId=demo&since=0&token={valid_token}"
        )
        self.assertTrue((await c_ok.connect())[0])
        await self._receive_until_ready(c_ok)
        await c_ok.disconnect()
