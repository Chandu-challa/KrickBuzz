"""
Pure, UI-independent cricket scoring engine.

Rules enforced:
- Legal balls (DOT, 1, 2, 3, 4, 6, WICKET, BYE, LEG_BYE) advance legal_balls by 1.
- Wides and No-balls do NOT advance legal_balls.
- Extras contribute to team totals (total_runs = batter_runs + extras_runs).
- Run rate and overs display are always derived from integer legal_balls.
"""

from dataclasses import dataclass
import random

from matches.models import Ball

WICKET_TYPES = ["bowled", "caught", "lbw", "stumped", "run_out"]


@dataclass(frozen=True)
class DeliveryOutcome:
    delivery_type: str
    extra_type: str
    batter_runs: int
    extras_runs: int
    is_legal: bool
    is_wicket: bool = False
    wicket_type: str = ""

    @property
    def total_runs(self) -> int:
        return self.batter_runs + self.extras_runs


@dataclass(frozen=True)
class AppliedBallState:
    over_number: int
    ball_in_over: int
    new_total_runs: int
    new_wickets: int
    new_legal_balls: int
    over_completed: bool
    innings_completed: bool


def format_overs(legal_balls: int) -> str:
    """Convert integer legal balls to cricket overs display (e.g. 27 -> '4.3')."""
    completed, rem = divmod(max(0, legal_balls), 6)
    return f"{completed}.{rem}"


def compute_run_rate(total_runs: int, legal_balls: int) -> float:
    """Calculate current run rate using exact integer legal balls."""
    if legal_balls <= 0:
        return 0.0
    return round((total_runs * 6) / legal_balls, 2)


def apply_delivery(
    *,
    total_runs: int,
    wickets: int,
    legal_balls: int,
    overs_limit: int,
    outcome: DeliveryOutcome,
) -> AppliedBallState:
    """
    Apply a single delivery to the current innings state and return updated counters.
    Pure function — performs zero DB or network I/O so it is trivially unit-testable.
    """
    if outcome.total_runs < 0 or outcome.batter_runs < 0 or outcome.extras_runs < 0:
        raise ValueError("Runs cannot be negative.")
    if outcome.is_wicket and wickets >= 10:
        raise ValueError("Cannot record a wicket when innings already has 10 wickets.")

    # Current over is 1-indexed based on legal balls already bowled before this delivery.
    over_number = (legal_balls // 6) + 1
    ball_in_over = (legal_balls % 6) + 1

    new_legal_balls = legal_balls + (1 if outcome.is_legal else 0)
    new_total_runs = total_runs + outcome.total_runs
    new_wickets = wickets + (1 if outcome.is_wicket else 0)

    over_completed = outcome.is_legal and (new_legal_balls % 6 == 0)
    max_legal_balls = max(1, overs_limit) * 6
    innings_completed = (new_wickets >= 10) or (new_legal_balls >= max_legal_balls)

    return AppliedBallState(
        over_number=over_number,
        ball_in_over=ball_in_over,
        new_total_runs=new_total_runs,
        new_wickets=new_wickets,
        new_legal_balls=new_legal_balls,
        over_completed=over_completed,
        innings_completed=innings_completed,
    )


def build_fallback_commentary(
    *,
    batter_name: str,
    bowler_name: str,
    outcome: DeliveryOutcome,
) -> str:
    """
    Deterministic, fact-accurate commentary grounded exclusively in delivery data.
    Used immediately on broadcast and whenever Gemini AI is unavailable.
    """
    bat = batter_name or "Batter"
    bowl = bowler_name or "Bowler"

    if outcome.is_wicket:
        how = outcome.wicket_type.replace("_", " ") if outcome.wicket_type else "out"
        run_note = f" ({outcome.batter_runs} run completed)" if outcome.batter_runs else ""
        return f"WICKET! {bat} is {how} off {bowl}{run_note}."

    if outcome.extra_type == Ball.ExtraType.WIDE:
        if outcome.extras_runs > 1:
            return f"Wide ball from {bowl}, {outcome.extras_runs} extras conceded."
        return f"Wide! {bowl} strays down the line, 1 extra run."

    if outcome.extra_type == Ball.ExtraType.NO_BALL:
        if outcome.batter_runs > 0:
            return f"No ball by {bowl}! {bat} takes {outcome.batter_runs} off it — free hit coming up."
        return f"No ball called against {bowl}, 1 extra run."

    if outcome.extra_type == Ball.ExtraType.BYE:
        return f"{outcome.extras_runs} bye{'s' if outcome.extras_runs != 1 else ''} taken off {bowl}."

    if outcome.extra_type == Ball.ExtraType.LEG_BYE:
        return f"{outcome.extras_runs} leg bye{'s' if outcome.extras_runs != 1 else ''} off the pads."

    if outcome.batter_runs == 0:
        return f"Dot ball. {bowl} keeps it tight to {bat}."
    if outcome.batter_runs == 1:
        return f"Quick single taken by {bat} off {bowl}."
    if outcome.batter_runs == 2:
        return f"Good running between the wickets — {bat} picks up 2."
    if outcome.batter_runs == 3:
        return f"Well timed into the gap! {bat} runs 3 off {bowl}."
    if outcome.batter_runs == 4:
        return f"FOUR! {bat} drives {bowl} cleanly to the boundary."
    if outcome.batter_runs == 6:
        return f"SIX! {bat} launches {bowl} high over the rope!"

    return f"{bat} scores {outcome.batter_runs} run(s) off {bowl}."


def generate_random_delivery(rng: random.Random | None = None) -> DeliveryOutcome:
    """Weighted realistic cricket delivery generator for the demo simulator."""
    gen = rng or random
    roll = gen.random()

    if roll < 0.28:
        return DeliveryOutcome(Ball.DeliveryType.DOT, Ball.ExtraType.NONE, 0, 0, True)
    if roll < 0.56:
        return DeliveryOutcome(Ball.DeliveryType.SINGLE, Ball.ExtraType.NONE, 1, 0, True)
    if roll < 0.67:
        return DeliveryOutcome(Ball.DeliveryType.DOUBLE, Ball.ExtraType.NONE, 2, 0, True)
    if roll < 0.69:
        return DeliveryOutcome(Ball.DeliveryType.TRIPLE, Ball.ExtraType.NONE, 3, 0, True)
    if roll < 0.80:
        return DeliveryOutcome(Ball.DeliveryType.FOUR, Ball.ExtraType.NONE, 4, 0, True)
    if roll < 0.86:
        return DeliveryOutcome(Ball.DeliveryType.SIX, Ball.ExtraType.NONE, 6, 0, True)
    if roll < 0.91:
        wtype = gen.choice(WICKET_TYPES)
        # Occasional run-out with 1 run completed before the dismissal
        b_runs = 1 if (wtype == "run_out" and gen.random() < 0.25) else 0
        return DeliveryOutcome(
            Ball.DeliveryType.WICKET,
            Ball.ExtraType.NONE,
            b_runs,
            0,
            True,
            is_wicket=True,
            wicket_type=wtype,
        )
    if roll < 0.945:
        extra = 1 if gen.random() < 0.9 else 2
        return DeliveryOutcome(Ball.DeliveryType.WIDE, Ball.ExtraType.WIDE, 0, extra, False)
    if roll < 0.97:
        b_runs = gen.choice([0, 0, 1, 4])
        return DeliveryOutcome(Ball.DeliveryType.NO_BALL, Ball.ExtraType.NO_BALL, b_runs, 1, False)
    if roll < 0.985:
        return DeliveryOutcome(
            Ball.DeliveryType.BYE, Ball.ExtraType.BYE, 0, gen.choice([1, 2]), True
        )
    return DeliveryOutcome(
        Ball.DeliveryType.LEG_BYE, Ball.ExtraType.LEG_BYE, 0, gen.choice([1, 2]), True
    )


def format_ball_bubble(ball: Ball) -> str:
    """Short CREX-style display label for a ball outcome bubble."""
    if ball.is_wicket:
        return "W"
    if ball.extra_type == Ball.ExtraType.WIDE:
        return "Wd" if ball.extras_runs == 1 else f"Wd{ball.extras_runs}"
    if ball.extra_type == Ball.ExtraType.NO_BALL:
        return "Nb" if ball.batter_runs == 0 else f"Nb+{ball.batter_runs}"
    if ball.extra_type == Ball.ExtraType.BYE:
        return f"B{ball.extras_runs}"
    if ball.extra_type == Ball.ExtraType.LEG_BYE:
        return f"Lb{ball.extras_runs}"
    return str(ball.batter_runs)
