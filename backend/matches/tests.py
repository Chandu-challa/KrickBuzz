"""Stage 4 schema integrity tests: constraints, uniqueness, and derived overs/CRR."""

from django.db import IntegrityError, transaction
from django.test import TestCase

from accounts.models import User
from chat.models import ChatMessage
from matches.models import Ball, Innings, Match
from players.models import Player
from predictions.models import Prediction
from teams.models import Team, TeamPlayer


class DatabaseSchemaIntegrityTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            email="fan@example.com",
            password="StrongPassword123!",
            name="Fan One",
        )
        self.team_a = Team.objects.create(
            external_id="t-1",
            name="Deccan Falcons",
            short_name="DF",
            country="India",
        )
        self.team_b = Team.objects.create(
            external_id="t-2",
            name="Kalinga Cobras",
            short_name="KC",
            country="India",
        )
        self.player = Player.objects.create(
            external_id="p-1",
            name="Arjun Rao",
            country="India",
            role="Batter",
        )
        self.match = Match.objects.create(
            id="demo",
            team_a=self.team_a,
            team_b=self.team_b,
            status=Match.Status.UPCOMING,
            match_type=Match.MatchType.T20,
        )
        self.innings = Innings.objects.create(
            match=self.match,
            innings_number=1,
            batting_team=self.team_a,
            bowling_team=self.team_b,
        )

    def test_demo_match_uses_exact_demo_id(self):
        self.assertEqual(self.match.pk, "demo")

    def test_team_and_player_external_id_uniqueness(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Team.objects.create(external_id="t-1", name="Duplicate Falcons")

        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Player.objects.create(external_id="p-1", name="Duplicate Player")

    def test_team_player_season_uniqueness_and_multi_season_support(self):
        TeamPlayer.objects.create(team=self.team_a, player=self.player, season="2025")
        TeamPlayer.objects.create(team=self.team_b, player=self.player, season="2026")
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                TeamPlayer.objects.create(
                    team=self.team_a, player=self.player, season="2025"
                )

    def test_match_rejects_same_team_twice(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Match.objects.create(
                    id="bad-match",
                    team_a=self.team_a,
                    team_b=self.team_a,
                )

    def test_innings_overs_display_and_run_rate_from_legal_balls(self):
        self.innings.total_runs = 45
        self.innings.legal_balls = 27  # 4 overs and 3 balls = 4.3
        self.innings.save()
        self.assertEqual(self.innings.overs_display, "4.3")
        self.assertEqual(self.innings.current_run_rate, 10.0)

    def test_innings_rejects_more_than_10_wickets(self):
        self.innings.wickets = 11
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                self.innings.save()

    def test_ball_unique_sequence_per_match(self):
        Ball.objects.create(
            match=self.match,
            innings=self.innings,
            seq=1,
            over_number=1,
            ball_in_over=1,
            batter_runs=4,
            extras_runs=0,
            total_runs=4,
            delivery_type=Ball.DeliveryType.FOUR,
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ball.objects.create(
                    match=self.match,
                    innings=self.innings,
                    seq=1,
                    over_number=1,
                    ball_in_over=2,
                    batter_runs=1,
                    extras_runs=0,
                    total_runs=1,
                    delivery_type=Ball.DeliveryType.SINGLE,
                )

    def test_ball_rejects_mismatched_total_runs_sum(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ball.objects.create(
                    match=self.match,
                    innings=self.innings,
                    seq=2,
                    over_number=1,
                    ball_in_over=1,
                    batter_runs=2,
                    extras_runs=1,
                    total_runs=5,  # invalid sum
                    delivery_type=Ball.DeliveryType.NO_BALL,
                )

    def test_prediction_uniqueness_per_user_match_innings_over(self):
        Prediction.objects.create(
            user=self.user,
            match=self.match,
            innings=1,
            over_number=5,
            bucket=Prediction.Bucket.MID,
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Prediction.objects.create(
                    user=self.user,
                    match=self.match,
                    innings=1,
                    over_number=5,
                    bucket=Prediction.Bucket.HIGH,
                )

    def test_chat_message_defaults_to_approved(self):
        msg = ChatMessage.objects.create(
            user=self.user,
            match=self.match,
            text="What a shot!",
        )
        self.assertEqual(msg.moderation_status, ChatMessage.ModerationStatus.APPROVED)

    def test_ball_rejects_zero_seq_or_over_number(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ball.objects.create(
                    match=self.match,
                    innings=self.innings,
                    seq=0,
                    over_number=1,
                    ball_in_over=1,
                )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Ball.objects.create(
                    match=self.match,
                    innings=self.innings,
                    seq=1,
                    over_number=0,
                    ball_in_over=1,
                )

    def test_prediction_rejects_zero_over_or_innings(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Prediction.objects.create(
                    user=self.user,
                    match=self.match,
                    innings=0,
                    over_number=1,
                    bucket=Prediction.Bucket.LOW,
                )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Prediction.objects.create(
                    user=self.user,
                    match=self.match,
                    innings=1,
                    over_number=0,
                    bucket=Prediction.Bucket.LOW,
                )
