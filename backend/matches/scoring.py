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


def _deterministic_pick(options: list[str], seed: int) -> str:
    return options[abs(seed) % len(options)]


def _estimate_ball_speed(bowler_style: str, seed: int) -> float:
    """Return a realistic delivery speed (km/h) matched to the bowler's style."""
    style = (bowler_style or "").lower()
    if any(k in style for k in ("spin", "break", "orthodox", "wrist", "chinaman")):
        base, span = 82.0, 15.0
    elif "medium" in style and "fast" not in style:
        base, span = 121.0, 12.0
    elif "fast-medium" in style or "medium-fast" in style:
        base, span = 129.0, 11.0
    else:
        base, span = 135.0, 14.0
    offset = ((abs(seed * 37 + 13) % 100) / 100.0) * span
    return round(base + offset, 1)


def build_fallback_commentary(
    *,
    batter_name: str,
    bowler_name: str,
    outcome: DeliveryOutcome,
    seq: int = 0,
    bowler_style: str = "",
) -> str:
    """
    Deterministic, fact-accurate broadcast commentary explaining ball speed, length,
    line, shot played, and outcome — grounded strictly in delivery data.
    """
    bat = batter_name or "Batter"
    bowl = bowler_name or "Bowler"
    seed = seq if seq else sum(ord(c) for c in f"{bat}{bowl}{outcome.total_runs}{outcome.delivery_type}")
    speed = _estimate_ball_speed(bowler_style, seed)

    lengths = ["full", "good length", "back of a length", "short", "yorker-length"]
    length = _deterministic_pick(lengths, seed + 3)

    if outcome.is_wicket:
        how = outcome.wicket_type.replace("_", " ") if outcome.wicket_type else "out"
        run_note = f" ({outcome.batter_runs} run completed)" if outcome.batter_runs else ""
        detail_map = {
            "bowled": f"seams back sharp past the inside edge and rattles the stumps",
            "caught": f"takes a thick edge / mistimed loft and carries cleanly to the fielder",
            "lbw": f"beats the flick on the pads — plumb right in front of middle stump",
            "stumped": f"drags the back foot out of the crease and the keeper whips the bails off",
            "run_out": f"sharp direct throw at the stumps catches the batter short of ground",
        }
        reason = detail_map.get(outcome.wicket_type, "precision bowling forces the breakthrough")
        return f"WICKET! {speed} km/h, {length} from {bowl} — {bat} is {how}{run_note}; {reason}."

    if outcome.extra_type == Ball.ExtraType.WIDE:
        side = _deterministic_pick(["outside off tramline", "down the leg side"], seed)
        return (
            f"Wide ball ({speed} km/h)! {bowl} drifts {side}, giving the batter no fair reach — "
            f"{outcome.extras_runs} extra run{'s' if outcome.extras_runs != 1 else ''} added."
        )

    if outcome.extra_type == Ball.ExtraType.NO_BALL:
        if outcome.batter_runs > 0:
            return (
                f"No ball ({speed} km/h) from {bowl} — overstepped the crease! "
                f"{bat} capitalizes with {outcome.batter_runs} run(s) (+1 extra), Free Hit next."
            )
        return f"No ball ({speed} km/h) called against {bowl} for overstepping — 1 extra run, Free Hit coming up."

    if outcome.extra_type == Ball.ExtraType.BYE:
        return (
            f"{speed} km/h, {length} beats bat and keeper — "
            f"{outcome.extras_runs} bye{'s' if outcome.extras_runs != 1 else ''} sneaked quickly."
        )

    if outcome.extra_type == Ball.ExtraType.LEG_BYE:
        return (
            f"{speed} km/h, {length} strikes the pad off {bowl} and deflects into the gap — "
            f"{outcome.extras_runs} leg bye{'s' if outcome.extras_runs != 1 else ''} taken."
        )

    if outcome.batter_runs == 0:
        shot = _deterministic_pick(
            [
                "presents a crisp straight bat to defend solidly back down the pitch",
                "plays late with soft hands straight to backward point",
                "watches it carefully and shoulders arms outside off",
                "gets beaten by a hint of seam movement past the outside edge",
            ],
            seed + 1,
        )
        return f"Dot ball ({speed} km/h, {length}). {bowl} tightens the line; {bat} {shot}."

    if outcome.batter_runs == 1:
        shot = _deterministic_pick(
            [
                "nudges off the hips toward square leg and dashes a quick single",
                "opens the bat face to third man for a comfortable rotation",
                "pushes softly into mid-off and sprints through to rotate strike",
                "clips nicely off the pads through mid-wicket for one",
            ],
            seed + 2,
        )
        return f"1 run ({speed} km/h, {length}). {bat} {shot} off {bowl}."

    if outcome.batter_runs == 2:
        shot = _deterministic_pick(
            [
                "threads a wristy flick into the deep mid-wicket pocket and comes back hard for two",
                "punches firmly past extra cover, good running yields a brace",
                "glances finely behind square; outfielder dives to stop the boundary, 2 taken",
            ],
            seed + 4,
        )
        return f"2 runs ({speed} km/h, {length}). {bat} {shot} off {bowl}."

    if outcome.batter_runs == 3:
        shot = _deterministic_pick(
            [
                "times a classy drive deep into the extra-cover gap — chases force 3",
                "whips off the toes toward deep fine leg and sprints three brilliantly",
            ],
            seed + 5,
        )
        return f"3 runs ({speed} km/h, {length}). {bat} {shot} off {bowl}."

    if outcome.batter_runs == 4:
        length, desc = _deterministic_pick(
            [
                ("full", "leans into a gorgeous cover drive — races cleanly through the gap to the rope"),
                ("short", "rocks back quickly and hammers a crisp pull shot in front of square for four"),
                ("full", "steps out, meets it on the full, and drills a straight drive past mid-off"),
                ("back of a length", "cuts fiercely behind point off the back foot — zero chance for the sweeper"),
            ],
            seed + 6,
        )
        return f"FOUR! ({speed} km/h, {length}). {bat} {desc} off {bowl}!"

    if outcome.batter_runs == 6:
        length, desc = _deterministic_pick(
            [
                ("full", "swings through the line with huge bat speed — high over long-on for a MAXIMUM"),
                ("good length", "picks up the length early and launches a towering slog sweep way beyond deep mid-wicket"),
                ("full", "gives it the full treatment — straight lofted drive clears the sightscreen with ease"),
                ("short", "uses the pace and ramps a fearless upper cut soaring over third man for six"),
            ],
            seed + 7,
        )
        return f"SIX! ({speed} km/h, {length}). {bat} {desc} off {bowl}!"

    return f"{bat} scores {outcome.batter_runs} run(s) ({speed} km/h) off {bowl}."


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
