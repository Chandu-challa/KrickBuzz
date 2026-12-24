"""Idempotent command to seed the mandatory 'demo' match, 3 past completed matches, and all remaining team combinations."""

from django.core.management.base import BaseCommand

from matches.services import ensure_demo_match, seed_past_completed_matches


class Command(BaseCommand):
    help = "Seed demo match (id='demo'), 3 past 2-innings completed matches, and all remaining unique team combinations."

    def handle(self, *args, **options):
        demo = ensure_demo_match()
        completed = seed_past_completed_matches()
        self.stdout.write(
            self.style.SUCCESS(
                f"Demo match ready: id='{demo.id}' ({demo.team_a.name} vs {demo.team_b.name}). "
                f"Past completed 2-innings matches ready: {', '.join(completed) or 'none'}."
            )
        )
