"""Stage 10 tests: prediction locking, uniqueness, scoring matrix, extras, and leaderboard."""

from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from matches.models import Ball
from matches.scoring import DeliveryOutcome
from matches.services import ensure_demo_match, record_delivery
from predictions.models import Prediction
from predictions.services import calculate_points, runs_to_bucket


class PredictionScoringUnitTests(TestCase):
    def test_bucket_boundaries(self):
        self.assertEqual(runs_to_bucket(0), "0-5")
        self.assertEqual(runs_to_bucket(5), "0-5")
        self.assertEqual(runs_to_bucket(6), "6-10")
        self.assertEqual(runs_to_bucket(10), "6-10")
        self.assertEqual(runs_to_bucket(11), "11+")
        self.assertEqual(runs_to_bucket(24), "11+")

    def test_points_matrix(self):
        self.assertEqual(calculate_points("0-5", "0-5"), 10)
        self.assertEqual(calculate_points("6-10", "6-10"), 10)
        self.assertEqual(calculate_points("11+", "11+"), 10)
        self.assertEqual(calculate_points("0-5", "6-10"), 3)
        self.assertEqual(calculate_points("6-10", "0-5"), 3)
        self.assertEqual(calculate_points("6-10", "11+"), 3)
        self.assertEqual(calculate_points("11+", "6-10"), 3)
        self.assertEqual(calculate_points("0-5", "11+"), 0)
        self.assertEqual(calculate_points("11+", "0-5"), 0)


class PredictionsAndLeaderboardAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.demo = ensure_demo_match()
        self.fan1 = User.objects.create_user(
            email="fan1@example.com", password="FanPassword123!", name="Fan One"
        )
        self.fan2 = User.objects.create_user(
            email="fan2@example.com", password="FanPassword123!", name="Fan Two"
        )
        self.fan3 = User.objects.create_user(
            email="fan3@example.com", password="FanPassword123!", name="Fan Three"
        )

    def _login(self, email: str) -> str:
        return self.client.post(
            "/api/auth/login",
            {"email": email, "password": "FanPassword123!"},
            format="json",
        ).json()["token"]

    def test_prediction_requires_auth_and_rejects_invalid_bucket(self):
        res = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 1, "bucket": "6-10"},
            format="json",
        )
        self.assertEqual(res.status_code, 401)

        token = self._login("fan1@example.com")
        bad = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 1, "bucket": "20+"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(bad.status_code, 400)

    def test_duplicate_prediction_returns_409(self):
        token = self._login("fan1@example.com")
        headers = {"HTTP_AUTHORIZATION": f"Bearer {token}"}
        ok = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 2, "bucket": "6-10"},
            format="json",
            **headers,
        )
        self.assertEqual(ok.status_code, 201)

        dup = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 2, "bucket": "11+"},
            format="json",
            **headers,
        )
        self.assertEqual(dup.status_code, 409)

    def test_late_prediction_rejected_once_over_starts(self):
        # Bowl 1 wide ball (over 1 has started even though legal_balls is still 0!).
        record_delivery(
            "demo",
            outcome=DeliveryOutcome(Ball.DeliveryType.WIDE, Ball.ExtraType.WIDE, 0, 1, False),
        )
        token = self._login("fan1@example.com")
        late = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 1, "bucket": "0-5"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(late.status_code, 400)

    def test_over_completion_scores_with_extras_and_orders_leaderboard(self):
        t1 = self._login("fan1@example.com")
        t2 = self._login("fan2@example.com")
        t3 = self._login("fan3@example.com")

        # Over 1 will score: 1 (wide) + 4 + 1 + 1 + 0 + 0 + 0 = 7 runs -> bucket "6-10"
        self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 1, "bucket": "6-10"},  # exact -> 10 pts
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {t1}",
        )
        self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 1, "bucket": "11+"},  # adjacent -> 3 pts
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {t2}",
        )
        # No opposite bucket for 6-10; test 0-5 adjacent=3 too, plus fan3 gets 2nd over 0-5 exact later.
        self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 1, "over": 1, "bucket": "0-5"},  # adjacent -> 3 pts
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {t3}",
        )

        # Deliver over 1: wide(1) + FOUR(4) + SINGLE(1) + SINGLE(1) + 3 DOTs = 7 runs total
        outcomes = [
            DeliveryOutcome(Ball.DeliveryType.WIDE, Ball.ExtraType.WIDE, 0, 1, False),
            DeliveryOutcome(Ball.DeliveryType.FOUR, Ball.ExtraType.NONE, 4, 0, True),
            DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True),
            DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True),
            DeliveryOutcome(Ball.DeliveryType.DOT, Ball.ExtraType.NONE, 0, 0, True),
            DeliveryOutcome(Ball.DeliveryType.DOT, Ball.ExtraType.NONE, 0, 0, True),
            DeliveryOutcome(Ball.DeliveryType.DOT, Ball.ExtraType.NONE, 0, 0, True),
        ]
        for out in outcomes:
            record_delivery("demo", outcome=out)

        self.assertEqual(
            Prediction.objects.get(user=self.fan1, over_number=1).points, 10
        )
        self.assertEqual(
            Prediction.objects.get(user=self.fan2, over_number=1).points, 3
        )
        self.assertEqual(
            Prediction.objects.get(user=self.fan3, over_number=1).points, 3
        )

        lb = self.client.get("/api/matches/demo/leaderboard").json()["leaderboard"]
        self.assertEqual(lb[0]["name"], "Fan One")
        self.assertEqual(lb[0]["points"], 10)
        self.assertEqual(lb[0]["rank"], 1)
        self.assertEqual(lb[0]["exact_hits"], 1)

        me = self.client.get(
            "/api/matches/demo/predictions/me",
            HTTP_AUTHORIZATION=f"Bearer {t1}",
        )
        self.assertEqual(me.status_code, 200)
        self.assertEqual(me.json()["next_open"], {"innings": 1, "over": 2})

    def test_high_innings_number_allowed_for_continuous_demo_match(self):
        # Continuous demo matches roll far past innings 20 (e.g. innings 195).
        self.demo.current_innings_number = 195
        self.demo.save(update_fields=["current_innings_number"])
        token = self._login("fan1@example.com")
        res = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 195, "over": 14, "bucket": "6-10"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json()["prediction"]["innings"], 195)
        self.assertEqual(res.json()["prediction"]["over"], 14)

        dup = self.client.post(
            "/api/matches/demo/predictions",
            {"innings": 195, "over": 14, "bucket": "11+"},
            format="json",
            HTTP_AUTHORIZATION=f"Bearer {token}",
        )
        self.assertEqual(dup.status_code, 409)
