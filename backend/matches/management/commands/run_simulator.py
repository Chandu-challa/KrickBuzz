"""
Persistent backend cricket match simulator worker.

Runs independently of browser tabs and HTTP requests.
Checks Match.simulator_running in PostgreSQL every tick so ADMIN start/stop works
across restarts cleanly. Default cadence is 2.5s (satisfies >= 1 ball per 3s).
"""

import signal
import time

from django.core.management.base import BaseCommand
from django.utils import timezone

from matches.models import Match
from matches.services import ensure_demo_match, record_delivery


class Command(BaseCommand):
    help = "Run the persistent live cricket match simulator for a match (default: demo)."

    def add_arguments(self, parser):
        parser.add_argument("--match-id", default="demo", help="Match ID to simulate (default: demo).")
        parser.add_argument(
            "--interval",
            type=float,
            default=2.5,
            help="Seconds between deliveries (default: 2.5).",
        )
        parser.add_argument(
            "--auto-start",
            action="store_true",
            help="Mark simulator_running=True automatically on startup.",
        )
        parser.add_argument(
            "--max-balls",
            type=int,
            default=0,
            help="Stop after generating N balls (0 = run indefinitely).",
        )

    def handle(self, *args, **options):
        match_id = options["match_id"]
        interval = max(0.2, min(float(options["interval"]), 3.0))
        auto_start = options["auto_start"]
        max_balls = max(0, int(options["max_balls"]))

        stop_requested = False

        def _handle_stop(signum, frame):
            nonlocal stop_requested
            stop_requested = True
            self.stdout.write(self.style.WARNING("Shutdown signal received — exiting cleanly..."))

        signal.signal(signal.SIGINT, _handle_stop)
        signal.signal(signal.SIGTERM, _handle_stop)

        if match_id == "demo":
            ensure_demo_match()

        if auto_start:
            Match.objects.filter(id=match_id).update(
                simulator_running=True,
                status=Match.Status.LIVE,
                simulator_updated_at=timezone.now(),
            )

        self.stdout.write(
            self.style.SUCCESS(
                f"Simulator worker active for match='{match_id}' (interval={interval}s). "
                "Toggle via POST /api/matches/{id}/simulate (ADMIN only)."
            )
        )

        generated = 0
        while not stop_requested:
            match = Match.objects.filter(id=match_id).only("simulator_running", "status").first()
            if not match:
                self.stdout.write(self.style.ERROR(f"Match '{match_id}' not found. Waiting..."))
                time.sleep(interval)
                continue

            if not match.simulator_running:
                time.sleep(min(interval, 1.0))
                continue

            ball = record_delivery(match_id, continuous_demo=True)
            generated += 1
            self.stdout.write(
                f"[{match_id}] seq={ball.seq} | Ov {ball.over_number}.{ball.ball_in_over} | "
                f"{ball.delivery_type} ({ball.total_runs}) | {ball.commentary_text}"
            )

            if max_balls and generated >= max_balls:
                break

            time.sleep(interval)
