"""
Idempotent seed command for our 5 original KRIKBUZZ LIVE clubs and balanced 11-player demo squads.
Every club contains a proper cricket Playing XI:
  - 3 Specialist Batters
  - 1 Wicketkeeper-Batter
  - 3 Allrounders (seam + spin + batting variety)
  - 4 Specialist Bowlers (pace + spin attack)
Total: 5 teams × 11 players = 55 original fictional players (zero fabricated real-world stats).
"""

from django.core.management.base import BaseCommand
from django.db import transaction

from players.models import Player
from teams.models import Team, TeamPlayer

SEED_CLUBS = [
    {
        "external_id": "kb-club-deccan-falcons",
        "name": "Deccan Falcons",
        "short_name": "DF",
        "country": "India",
        "logo_url": "/assets/teams/team-1.webp",
        "players": [
            # Batters (3)
            ("kb-p-df-01", "Aarav Reddy", "Batter", "Right-hand bat", ""),
            ("kb-p-df-03", "Karthik Varma", "Batter", "Left-hand bat", ""),
            ("kb-p-df-06", "Devansh Joshi", "Batter", "Right-hand bat", ""),
            # Wicketkeeper (1)
            ("kb-p-df-02", "Vihaan Rao", "Wicketkeeper", "Right-hand bat", ""),
            # Allrounders (3)
            ("kb-p-df-04", "Siddharth Nair", "Allrounder", "Right-hand bat", "Right-arm medium-fast"),
            ("kb-p-df-05", "Rohan Kulkarni", "Allrounder", "Left-hand bat", "Slow left-arm orthodox"),
            ("kb-p-df-09", "Tarun Naidu", "Allrounder", "Right-hand bat", "Right-arm offbreak"),
            # Bowlers (4)
            ("kb-p-df-07", "Pranav Deshmukh", "Bowler", "Right-hand bat", "Right-arm fast"),
            ("kb-p-df-08", "Nikhil Menon", "Bowler", "Right-hand bat", "Right-arm legbreak"),
            ("kb-p-df-10", "Sashank Goud", "Bowler", "Left-hand bat", "Left-arm fast-medium"),
            ("kb-p-df-11", "Harsha Babu", "Bowler", "Right-hand bat", "Right-arm fast"),
        ],
    },
    {
        "external_id": "kb-club-western-stallions",
        "name": "Western Stallions",
        "short_name": "WS",
        "country": "India",
        "logo_url": "/assets/teams/team-2.webp",
        "players": [
            # Batters (3)
            ("kb-p-ws-01", "Kabir Sawant", "Batter", "Right-hand bat", ""),
            ("kb-p-ws-04", "Yashwant Chavan", "Batter", "Left-hand bat", ""),
            ("kb-p-ws-07", "Ritesh More", "Batter", "Right-hand bat", ""),
            # Wicketkeeper (1)
            ("kb-p-ws-02", "Mihir Patel", "Wicketkeeper", "Left-hand bat", ""),
            # Allrounders (3)
            ("kb-p-ws-03", "Tanmay Shinde", "Allrounder", "Right-hand bat", "Right-arm fast-medium"),
            ("kb-p-ws-08", "Atharva Pawar", "Allrounder", "Left-hand bat", "Slow left-arm orthodox"),
            ("kb-p-ws-09", "Jayesh Naik", "Allrounder", "Right-hand bat", "Right-arm legbreak"),
            # Bowlers (4)
            ("kb-p-ws-05", "Omkar Gokhale", "Bowler", "Right-hand bat", "Left-arm fast"),
            ("kb-p-ws-06", "Samarth Bhat", "Bowler", "Right-hand bat", "Right-arm offbreak"),
            ("kb-p-ws-10", "Darshan Desai", "Bowler", "Right-hand bat", "Right-arm fast"),
            ("kb-p-ws-11", "Kedar Kulkarni", "Bowler", "Left-hand bat", "Left-arm wrist spin"),
        ],
    },
    {
        "external_id": "kb-club-himalayan-panthers",
        "name": "Himalayan Panthers",
        "short_name": "HP",
        "country": "India",
        "logo_url": "/assets/teams/team-3.webp",
        "players": [
            # Batters (3)
            ("kb-p-hp-01", "Raghav Thakur", "Batter", "Right-hand bat", ""),
            ("kb-p-hp-06", "Kunal Sharma", "Batter", "Right-hand bat", ""),
            ("kb-p-hp-07", "Mayank Verma", "Batter", "Left-hand bat", ""),
            # Wicketkeeper (1)
            ("kb-p-hp-03", "Vikram Rawat", "Wicketkeeper", "Right-hand bat", ""),
            # Allrounders (3)
            ("kb-p-hp-02", "Anirudh Negi", "Allrounder", "Left-hand bat", "Right-arm medium"),
            ("kb-p-hp-08", "Sankalp Bisht", "Allrounder", "Right-hand bat", "Right-arm offbreak"),
            ("kb-p-hp-09", "Dhruv Malhotra", "Allrounder", "Left-hand bat", "Left-arm medium-fast"),
            # Bowlers (4)
            ("kb-p-hp-04", "Harshvardhan Gill", "Bowler", "Right-hand bat", "Right-arm fast"),
            ("kb-p-hp-05", "Surya Chauhan", "Bowler", "Left-hand bat", "Left-arm wrist spin"),
            ("kb-p-hp-10", "Aryan Sandhu", "Bowler", "Right-hand bat", "Right-arm fast-medium"),
            ("kb-p-hp-11", "Nitin Dogra", "Bowler", "Right-hand bat", "Right-arm legbreak"),
        ],
    },
    {
        "external_id": "kb-club-kalinga-cobras",
        "name": "Kalinga Cobras",
        "short_name": "KC",
        "country": "India",
        "logo_url": "/assets/teams/team-4.webp",
        "players": [
            # Batters (3)
            ("kb-p-kc-01", "Arjun Mohanty", "Batter", "Left-hand bat", ""),
            ("kb-p-kc-04", "Deepak Swain", "Batter", "Right-hand bat", ""),
            ("kb-p-kc-08", "Ishan Patnaik", "Batter", "Left-hand bat", ""),
            # Wicketkeeper (1)
            ("kb-p-kc-02", "Ritvik Panda", "Wicketkeeper", "Right-hand bat", ""),
            # Allrounders (3)
            ("kb-p-kc-03", "Sujit Nayak", "Allrounder", "Right-hand bat", "Right-arm offbreak"),
            ("kb-p-kc-05", "Chirag Das", "Allrounder", "Left-hand bat", "Left-arm medium-fast"),
            ("kb-p-kc-09", "Subham Sahu", "Allrounder", "Right-hand bat", "Right-arm medium"),
            # Bowlers (4)
            ("kb-p-kc-06", "Varun Mishra", "Bowler", "Right-hand bat", "Right-arm fast"),
            ("kb-p-kc-07", "Tejas Behera", "Bowler", "Right-hand bat", "Right-arm legbreak"),
            ("kb-p-kc-10", "Manas Tripathy", "Bowler", "Left-hand bat", "Left-arm fast"),
            ("kb-p-kc-11", "Rakesh Jena", "Bowler", "Right-hand bat", "Slow left-arm orthodox"),
        ],
    },
    {
        "external_id": "kb-club-bengal-roar",
        "name": "Bengal Roar",
        "short_name": "BR",
        "country": "India",
        "logo_url": "/assets/teams/team-5.webp",
        "players": [
            # Batters (3)
            ("kb-p-br-01", "Sourabh Sen", "Batter", "Left-hand bat", ""),
            ("kb-p-br-06", "Nilotpal Dutta", "Batter", "Right-hand bat", ""),
            ("kb-p-br-07", "Abhirup Ghosh", "Batter", "Left-hand bat", ""),
            # Wicketkeeper (1)
            ("kb-p-br-02", "Rishabh Bose", "Wicketkeeper", "Right-hand bat", ""),
            # Allrounders (3)
            ("kb-p-br-03", "Aniket Chatterjee", "Allrounder", "Right-hand bat", "Right-arm medium"),
            ("kb-p-br-08", "Sayak Banerjee", "Allrounder", "Left-hand bat", "Slow left-arm orthodox"),
            ("kb-p-br-09", "Tanmoy Saha", "Allrounder", "Right-hand bat", "Right-arm fast-medium"),
            # Bowlers (4)
            ("kb-p-br-04", "Parth Mukherjee", "Bowler", "Right-hand bat", "Right-arm fast-medium"),
            ("kb-p-br-05", "Debjit Roy", "Bowler", "Left-hand bat", "Slow left-arm orthodox"),
            ("kb-p-br-10", "Shuvam Mondal", "Bowler", "Right-hand bat", "Right-arm fast"),
            ("kb-p-br-11", "Sayan Kar", "Bowler", "Right-hand bat", "Right-arm legbreak"),
        ],
    },
]


class Command(BaseCommand):
    help = "Seed the 5 original KRIKBUZZ LIVE cricket clubs with balanced 11-player squads."

    @transaction.atomic
    def handle(self, *args, **options):
        teams_count = 0
        players_count = 0

        for club in SEED_CLUBS:
            team, _ = Team.objects.update_or_create(
                external_id=club["external_id"],
                defaults={
                    "name": club["name"],
                    "short_name": club["short_name"],
                    "country": club["country"],
                    "logo_url": club["logo_url"],
                },
            )
            teams_count += 1

            for ext_id, name, role, bat_style, bowl_style in club["players"]:
                player, _ = Player.objects.update_or_create(
                    external_id=ext_id,
                    defaults={
                        "name": name,
                        "country": "India",
                        "role": role,
                        "batting_style": bat_style,
                        "bowling_style": bowl_style,
                    },
                )
                TeamPlayer.objects.update_or_create(
                    team=team,
                    player=player,
                    season="2026",
                    defaults={"squad_label": "Playing XI"},
                )
                players_count += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"Seeded {teams_count} clubs and {players_count} fictional demo squad players."
            )
        )
