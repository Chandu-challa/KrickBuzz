"""Idempotent command to seed the mandatory 'demo' match and two upcoming fixtures."""

from django.core.management.base import BaseCommand

from matches.services import ensure_demo_match


class Command(BaseCommand):
    help = "Seed the demo match (id='demo') and preview fixtures."

    def handle(self, *args, **options):
        demo = ensure_demo_match()
        self.stdout.write(
            self.style.SUCCESS(
                f"Demo match ready: id='{demo.id}' ({demo.team_a.name} vs {demo.team_b.name})"
            )
        )
