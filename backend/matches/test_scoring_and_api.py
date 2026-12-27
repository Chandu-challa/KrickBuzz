"""Stage 7 & 8 tests: pure cricket scoring engine, simulator, Match APIs, and RBAC."""

from django.core.management import call_command
from django.test import TestCase
from rest_framework.test import APIClient

from accounts.models import User
from matches.models import Ball, Innings, Match
from matches.scoring import (
    DeliveryOutcome,
    apply_delivery,
    build_fallback_commentary,
    compute_run_rate,
    format_overs,
)
from matches.services import ensure_demo_match, record_delivery


class ScoringEngineUnitTests(TestCase):
    """UI-independent verification of every mandatory cricket scoring rule."""

    def test_legal_ball_advances_over_and_run_rate(self):
        state = apply_delivery(
            total_runs=0,
            wickets=0,
            legal_balls=0,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True),
        )
        self.assertEqual(state.new_total_runs, 1)
        self.assertEqual(state.new_legal_balls, 1)
        self.assertEqual(state.over_number, 1)
        self.assertEqual(state.ball_in_over, 1)
        self.assertFalse(state.over_completed)
        self.assertEqual(format_overs(state.new_legal_balls), "0.1")
        self.assertEqual(compute_run_rate(state.new_total_runs, state.new_legal_balls), 6.0)

    def test_wide_adds_runs_but_does_not_advance_legal_balls(self):
        state = apply_delivery(
            total_runs=10,
            wickets=1,
            legal_balls=5,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.WIDE, Ball.ExtraType.WIDE, 0, 1, False),
        )
        self.assertEqual(state.new_total_runs, 11)
        self.assertEqual(state.new_legal_balls, 5)
        self.assertFalse(state.over_completed)
        self.assertEqual(format_overs(state.new_legal_balls), "0.5")

    def test_no_ball_with_boundary_does_not_advance_legal_balls(self):
        state = apply_delivery(
            total_runs=4,
            wickets=0,
            legal_balls=2,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.NO_BALL, Ball.ExtraType.NO_BALL, 4, 1, False),
        )
        self.assertEqual(state.new_total_runs, 9)
        self.assertEqual(state.new_legal_balls, 2)

    def test_bye_and_leg_bye_advance_legal_balls(self):
        s1 = apply_delivery(
            total_runs=0,
            wickets=0,
            legal_balls=0,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.BYE, Ball.ExtraType.BYE, 0, 2, True),
        )
        self.assertEqual(s1.new_total_runs, 2)
        self.assertEqual(s1.new_legal_balls, 1)

        s2 = apply_delivery(
            total_runs=s1.new_total_runs,
            wickets=s1.new_wickets,
            legal_balls=s1.new_legal_balls,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.LEG_BYE, Ball.ExtraType.LEG_BYE, 0, 1, True),
        )
        self.assertEqual(s2.new_total_runs, 3)
        self.assertEqual(s2.new_legal_balls, 2)

    def test_four_six_and_wicket_with_over_completion(self):
        s4 = apply_delivery(
            total_runs=10,
            wickets=0,
            legal_balls=4,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.FOUR, Ball.ExtraType.NONE, 4, 0, True),
        )
        self.assertEqual(s4.new_total_runs, 14)

        s6 = apply_delivery(
            total_runs=s4.new_total_runs,
            wickets=s4.new_wickets,
            legal_balls=s4.new_legal_balls,
            overs_limit=20,
            outcome=DeliveryOutcome(Ball.DeliveryType.SIX, Ball.ExtraType.NONE, 6, 0, True),
        )
        self.assertEqual(s6.new_total_runs, 20)
        self.assertTrue(s6.over_completed)
        self.assertEqual(format_overs(s6.new_legal_balls), "1.0")

        sw = apply_delivery(
            total_runs=s6.new_total_runs,
            wickets=9,
            legal_balls=s6.new_legal_balls,
            overs_limit=20,
            outcome=DeliveryOutcome(
                Ball.DeliveryType.WICKET,
                Ball.ExtraType.NONE,
                0,
                0,
                True,
                is_wicket=True,
                wicket_type="run_out",
            ),
        )
        self.assertEqual(sw.new_wickets, 10)
        self.assertTrue(sw.innings_completed)

    def test_fallback_commentary_uses_real_names_and_outcome(self):
        text = build_fallback_commentary(
            batter_name="Aarav Reddy",
            bowler_name="Varun Mishra",
            outcome=DeliveryOutcome(Ball.DeliveryType.FOUR, Ball.ExtraType.NONE, 4, 0, True),
        )
        self.assertIn("FOUR", text)
        self.assertIn("Aarav Reddy", text)
        self.assertIn("Varun Mishra", text)


class SimulatorAndMatchAPITests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.fan = User.objects.create_user(
            email="fan@example.com", password="FanPassword123!", name="Fan User"
        )
        self.admin = User.objects.create_superuser(
            email="admin@example.com", password="AdminPassword123!", name="Admin User"
        )
        self.demo = ensure_demo_match()

    def _login(self, email: str, password: str) -> str:
        return self.client.post(
            "/api/auth/login", {"email": email, "password": password}, format="json"
        ).json()["token"]

    def test_record_delivery_persists_monotonic_sequence_and_transitions_innings(self):
        # Shorten overs_limit to test automatic innings roll-over with strictly increasing seq.
        Match.objects.filter(id="demo").update(overs_limit=1)
        for _ in range(7):
            record_delivery(
                "demo",
                outcome=DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True),
            )
        seqs = list(Ball.objects.filter(match=self.demo).order_by("seq").values_list("seq", flat=True))
        self.assertEqual(seqs, [1, 2, 3, 4, 5, 6, 7])
        self.assertEqual(Innings.objects.filter(match=self.demo).count(), 2)

    def test_run_simulator_command_generates_exact_max_balls(self):
        call_command("run_simulator", match_id="demo", auto_start=True, max_balls=3, interval=0.2)
        self.assertEqual(Ball.objects.filter(match=self.demo).count(), 3)

    def test_matches_and_balls_since_endpoints_contract(self):
        for _ in range(5):
            record_delivery("demo")

        list_res = self.client.get("/api/matches")
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(list_res.json()["matches"][0]["id"], "demo")

        detail_res = self.client.get("/api/matches/demo")
        self.assertEqual(detail_res.status_code, 200)
        self.assertEqual(detail_res.json()["last_seq"], 5)
        self.assertIn("batting", detail_res.json()["current_stats"])
        self.assertIn("bowling", detail_res.json()["current_stats"])

        # Mandatory contract: GET /api/matches/{id}/balls?since={seq}
        balls_res = self.client.get("/api/matches/demo/balls?since=2")
        self.assertEqual(balls_res.status_code, 200)
        seqs = [b["seq"] for b in balls_res.json()["balls"]]
        self.assertEqual(seqs, [3, 4, 5])

        # Invalid since parameter -> 400
        self.assertEqual(self.client.get("/api/matches/demo/balls?since=abc").status_code, 400)
        self.assertEqual(self.client.get("/api/matches/demo/balls?since=-1").status_code, 400)

    def test_simulate_endpoint_enforces_admin_rbac(self):
        self.assertEqual(
            self.client.post("/api/matches/demo/simulate", {"action": "start"}, format="json").status_code,
            401,
        )

        fan_token = self._login("fan@example.com", "FanPassword123!")
        self.assertEqual(
            self.client.post(
                "/api/matches/demo/simulate",
                {"action": "start"},
                format="json",
                HTTP_AUTHORIZATION=f"Bearer {fan_token}",
            ).status_code,
            403,
        )

        admin_token = self._login("admin@example.com", "AdminPassword123!")
        headers = {"HTTP_AUTHORIZATION": f"Bearer {admin_token}"}

        start_res = self.client.post("/api/matches/demo/simulate", {"action": "start"}, format="json", **headers)
        self.assertEqual(start_res.status_code, 200)
        self.assertTrue(start_res.json()["simulator_running"])

        step_res = self.client.post("/api/matches/demo/simulate", {"action": "step"}, format="json", **headers)
        self.assertEqual(step_res.status_code, 200)
        self.assertEqual(step_res.json()["ball"]["seq"], 1)

        stop_res = self.client.post("/api/matches/demo/simulate", {"action": "stop"}, format="json", **headers)
        self.assertEqual(stop_res.status_code, 200)
        self.assertFalse(stop_res.json()["simulator_running"])

    def test_match_detail_caps_archived_demo_innings_without_breaking_replay(self):
        # Roll over 4 innings (overs_limit=1, 20 legal balls -> innings 1,2,3 complete, 4 active).
        Match.objects.filter(id="demo").update(overs_limit=1)
        for _ in range(20):
            record_delivery(
                "demo",
                outcome=DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True),
            )

        self.assertEqual(Innings.objects.filter(match=self.demo).count(), 4)

        detail_res = self.client.get("/api/matches/demo")
        self.assertEqual(detail_res.status_code, 200)
        payload = detail_res.json()
        self.assertEqual(payload["last_seq"], 20)
        self.assertEqual([i["innings_number"] for i in payload["innings"]], [3, 4])
        self.assertEqual(sorted(payload["innings_stats"].keys()), ["3", "4"])
        self.assertEqual([b["seq"] for b in payload["recent_balls"]], list(range(1, 21)))

        # Mandatory replay contract must STILL return every persisted ball strictly after since.
        replay_res = self.client.get("/api/matches/demo/balls?since=0")
        self.assertEqual(replay_res.status_code, 200)
        self.assertEqual([b["seq"] for b in replay_res.json()["balls"]], list(range(1, 21)))

    def test_standings_endpoint_computes_points_table_and_records(self):
        # Seed a real 2-innings completed match (excluding endless demo).
        m = Match.objects.get(id="fixture-ws-hp")
        m.overs_limit = 1
        m.status = Match.Status.LIVE
        m.save(update_fields=["overs_limit", "status"])
        Innings.objects.create(
            match=m,
            innings_number=1,
            batting_team=m.team_a,
            bowling_team=m.team_b,
            total_runs=14,
            wickets=1,
            legal_balls=6,
            is_completed=True,
        )
        Innings.objects.create(
            match=m,
            innings_number=2,
            batting_team=m.team_b,
            bowling_team=m.team_a,
            total_runs=16,
            wickets=2,
            legal_balls=5,
            is_completed=True,
        )
        m.status = Match.Status.COMPLETED
        m.save(update_fields=["status"])

        res = self.client.get("/api/matches/standings")
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(len(data["standings"]), 5)
        self.assertTrue(all(row["player_count"] == 11 for row in data["standings"]))
        leader = data["standings"][0]
        self.assertEqual(leader["team_id"], m.team_b_id)
        self.assertEqual(leader["played"], 1)
        self.assertEqual(leader["won"], 1)
        self.assertEqual(leader["points"], 2)
        self.assertGreater(leader["nrr"], 0)
        self.assertEqual(data["records"]["highest_chase_score"]["runs"], 16)
        self.assertEqual(data["records"]["highest_team_score"]["runs"], 16)
        # Verify full IPL-style 20-match double round-robin + 4-match playoff bracket.
        self.assertEqual(data["tournament_meta"]["league_matches"], 20)
        self.assertEqual(data["tournament_meta"]["matches_per_team"], 8)
        self.assertEqual(data["tournament_meta"]["playoff_matches"], 4)
        self.assertEqual(data["tournament_meta"]["total_tournament_matches"], 24)
        self.assertEqual(
            [p["stage"] for p in data["playoffs"]],
            ["QUALIFIER 1", "ELIMINATOR", "QUALIFIER 2", "GRAND FINAL"],
        )
        # Verify clean display_innings (1 / 2), toss_summary, phase_label, and RRR.
        detail_demo = self.client.get("/api/matches/demo").json()
        self.assertIn("toss_summary", detail_demo["match"])
        self.assertIn("phase_label", detail_demo["match"])
        self.assertIn("series_match_number", detail_demo["match"])
        self.assertIn(detail_demo["innings"][0]["display_innings"], {1, 2})
