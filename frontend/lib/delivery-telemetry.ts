import type { BallEvent } from "@/types/match";

export interface DeliveryTelemetry {
  speedKmh: number;
  lengthLabel: "Yorker" | "Full" | "Good Length" | "Short";
  lineLabel: "Wide Off" | "Off Stump" | "Middle" | "Leg Stump";
  shotName: string;
  zoneName: string;
  side: "Off" | "Leg" | "Straight";
  /** Angle in degrees around full 360° oval (0 = straight down ground / bowler end, 90 = off side, 270 = leg side). */
  angleDeg: number;
  /** Target distance from center crease on oval (0.0–1.12; >1.0 clears boundary rope for 6!). */
  radiusRatio: number;
  /** Zoomed Pitch Map normalized bounce coordinates (0..1 across width, 0..1 bowler->batter). */
  pitchX: number;
  pitchY: number;
  /** Color matching Midnight Cricket tokens. */
  color: string;
  explanation: string;
}

const FOUR_SHOTS = [
  { shot: "Cover Drive", zone: "Extra Cover", angle: 58, side: "Off" as const, len: "Full" as const, line: "Off Stump" as const, note: "Leans forward, opens the bat face, and pierces extra cover along the carpet." },
  { shot: "Pull Shot", zone: "Deep Mid-Wicket", angle: 288, side: "Leg" as const, len: "Short" as const, line: "Middle" as const, note: "Rocks onto the back foot early and whips it crisply in front of square." },
  { shot: "Straight Drive", zone: "Long Off", angle: 16, side: "Straight" as const, len: "Full" as const, line: "Middle" as const, note: "Holds a balanced head position and punches cleanly past the bowler." },
  { shot: "Square Cut", zone: "Deep Point", angle: 96, side: "Off" as const, len: "Short" as const, line: "Wide Off" as const, note: "Uses width outside off and slices firmly behind square with high bat speed." },
  { shot: "On Drive", zone: "Long On", angle: 342, side: "Straight" as const, len: "Full" as const, line: "Leg Stump" as const, note: "Full flow of the bat sends it speeding straight past mid-on." },
  { shot: "Sweep Shot", zone: "Fine Leg", angle: 238, side: "Leg" as const, len: "Good Length" as const, line: "Leg Stump" as const, note: "Gets down on one knee and sweeps hard behind square." },
];

const SIX_SHOTS = [
  { shot: "Lofted Straight Drive", zone: "Sightscreen", angle: 6, side: "Straight" as const, len: "Full" as const, line: "Middle" as const, note: "Clears the front leg and launches it dead straight far over the rope." },
  { shot: "Slog Sweep", zone: "Deep Mid-Wicket", angle: 298, side: "Leg" as const, len: "Good Length" as const, line: "Middle" as const, note: "Generates massive hip rotation and deposits it deep into the mid-wicket stands." },
  { shot: "Inside-Out Loft", zone: "Long Off", angle: 38, side: "Off" as const, len: "Full" as const, line: "Off Stump" as const, note: "Makes room, gets under the ball, and lofts gracefully over wide long-off." },
  { shot: "Hook Shot", zone: "Square Leg Stands", angle: 266, side: "Leg" as const, len: "Short" as const, line: "Middle" as const, note: "Picks up the bouncer early and hooks cleanly high over the square-leg boundary." },
  { shot: "Upper Cut", zone: "Third Man", angle: 128, side: "Off" as const, len: "Short" as const, line: "Wide Off" as const, note: "Rides the bounce and deflects it over the slip cordon all the way for six." },
];

const SINGLE_DOUBLE_SHOTS = [
  { shot: "Push to Mid-Off", zone: "Mid-Off", angle: 34, side: "Off" as const, len: "Good Length" as const, line: "Off Stump" as const, note: "Soft hands into the gap allow an easy strike rotation." },
  { shot: "Clip off Pads", zone: "Mid-Wicket", angle: 310, side: "Leg" as const, len: "Full" as const, line: "Leg Stump" as const, note: "Wrists roll smoothly to tuck it past the diving inner-ring fielder." },
  { shot: "Late Dab", zone: "Third Man", angle: 138, side: "Off" as const, len: "Good Length" as const, line: "Wide Off" as const, note: "Guides it late off the face of the bat behind point." },
  { shot: "Flick Behind Square", zone: "Fine Leg", angle: 228, side: "Leg" as const, len: "Full" as const, line: "Leg Stump" as const, note: "Uses the bowler's pace and turns it neatly toward fine leg." },
  { shot: "Back-Foot Punch", zone: "Cover Point", angle: 82, side: "Off" as const, len: "Short" as const, line: "Off Stump" as const, note: "Controls the bounce cleanly into the cover-point outfield." },
];

const DOT_SHOTS = [
  { shot: "Forward Defence", zone: "Bowler", angle: 12, side: "Straight" as const, len: "Good Length" as const, line: "Off Stump" as const, note: "Solid dead-bat defensive block right under the eyes." },
  { shot: "Leave Outside Off", zone: "Keeper", angle: 170, side: "Off" as const, len: "Good Length" as const, line: "Wide Off" as const, note: "Watches closely and shoulders arms safely to the keeper." },
  { shot: "Play & Miss", zone: "Keeper", angle: 182, side: "Off" as const, len: "Good Length" as const, line: "Off Stump" as const, note: "Tight seam movement beats the outside edge cleanly." },
  { shot: "Yorker Dig-Out", zone: "Mid-On", angle: 346, side: "Straight" as const, len: "Yorker" as const, line: "Middle" as const, note: "Gets the bat down in time to jam out a sharp yorker." },
];

function extractSpeedFromCommentary(commentary: string): number | null {
  const match = commentary.match(/(\d{2,3}(?:\.\d+)?)\s*km\/h/i);
  if (!match) return null;
  const val = Number(match[1]);
  return Number.isFinite(val) && val >= 70 && val <= 165 ? val : null;
}

/**
 * Deterministic simulated Hawkeye telemetry derived strictly from persisted BallEvent fields.
 * Guarantees refreshing the page produces identical shot zones, ball speed, and pitch dots.
 */
export function getDeliveryTelemetry(ball: BallEvent): DeliveryTelemetry {
  const seed = Math.abs(ball.seq * 31 + ball.total_runs * 7);
  const parsedSpeed = extractSpeedFromCommentary(ball.commentary || "");
  const fallbackSpeed = Number((124 + ((seed * 19) % 23) + ((seed % 9) * 0.1)).toFixed(1));
  const speedKmh = parsedSpeed ?? fallbackSpeed;

  const lineToPitchX: Record<DeliveryTelemetry["lineLabel"], number> = {
    "Wide Off": 0.24,
    "Off Stump": 0.4,
    Middle: 0.52,
    "Leg Stump": 0.68,
  };
  const lenToPitchY: Record<DeliveryTelemetry["lengthLabel"], number> = {
    Short: 0.36,
    "Good Length": 0.58,
    Full: 0.78,
    Yorker: 0.9,
  };

  if (ball.is_wicket) {
    const how = ball.wicket_type.replace("_", " ") || "out";
    const len: DeliveryTelemetry["lengthLabel"] =
      ball.wicket_type === "bowled" || ball.wicket_type === "lbw"
        ? "Full"
        : ball.wicket_type === "stumped"
          ? "Good Length"
          : "Good Length";
    const line: DeliveryTelemetry["lineLabel"] =
      ball.wicket_type === "bowled" ? "Middle" : "Off Stump";
    return {
      speedKmh,
      lengthLabel: len,
      lineLabel: line,
      shotName: `Wicket (${how})`,
      zoneName: ball.wicket_type === "caught" ? "Infield Catch" : "Stumps",
      side: "Straight",
      angleDeg: ball.wicket_type === "caught" ? 64 : 180,
      radiusRatio: ball.wicket_type === "caught" ? 0.48 : 0.08,
      pitchX: lineToPitchX[line],
      pitchY: lenToPitchY[len],
      color: "#FF5364",
      explanation: `Breakthrough! ${ball.batter_name} is dismissed ${how} off ${ball.bowler_name} at ${speedKmh} km/h.`,
    };
  }

  if (ball.extra_type === "WIDE") {
    const wideOff = seed % 2 === 0;
    return {
      speedKmh,
      lengthLabel: "Full",
      lineLabel: wideOff ? "Wide Off" : "Leg Stump",
      shotName: "Wide Delivery",
      zoneName: wideOff ? "Wide Off Tramline" : "Down Leg Side",
      side: wideOff ? "Off" : "Leg",
      angleDeg: wideOff ? 155 : 205,
      radiusRatio: 0.46,
      pitchX: wideOff ? 0.14 : 0.84,
      pitchY: 0.72,
      color: "#F5B942",
      explanation: `Drifts outside the tramline at ${speedKmh} km/h; umpire signals Wide (+${ball.extras_runs}).`,
    };
  }

  if (ball.extra_type === "NO_BALL") {
    const pick = ball.batter_runs >= 4 ? FOUR_SHOTS[seed % FOUR_SHOTS.length] : SINGLE_DOUBLE_SHOTS[seed % SINGLE_DOUBLE_SHOTS.length];
    return {
      speedKmh,
      lengthLabel: "Full",
      lineLabel: pick.line,
      shotName: ball.batter_runs > 0 ? `No Ball · ${pick.shot}` : "Overstep No Ball",
      zoneName: pick.zone,
      side: pick.side,
      angleDeg: pick.angle,
      radiusRatio: ball.batter_runs >= 4 ? 0.96 : ball.batter_runs > 0 ? 0.56 : 0.25,
      pitchX: lineToPitchX[pick.line],
      pitchY: 0.8,
      color: "#F5B942",
      explanation: `Overstepped front crease at ${speedKmh} km/h (+1 extra, Free Hit next).`,
    };
  }

  if (ball.extra_type === "BYE" || ball.extra_type === "LEG_BYE") {
    const isLeg = ball.extra_type === "LEG_BYE";
    return {
      speedKmh,
      lengthLabel: "Good Length",
      lineLabel: isLeg ? "Leg Stump" : "Off Stump",
      shotName: isLeg ? "Off the Pads" : "Missed / Past Keeper",
      zoneName: isLeg ? "Fine Leg" : "Wicketkeeper",
      side: isLeg ? "Leg" : "Off",
      angleDeg: isLeg ? 216 : 162,
      radiusRatio: 0.52,
      pitchX: isLeg ? 0.66 : 0.34,
      pitchY: 0.66,
      color: "#A9B8CA",
      explanation: `Beats the bat at ${speedKmh} km/h; batters scramble ${ball.extras_runs} ${isLeg ? "leg bye" : "bye"}(s).`,
    };
  }

  if (ball.batter_runs === 6) {
    const p = SIX_SHOTS[seed % SIX_SHOTS.length];
    return {
      speedKmh,
      lengthLabel: p.len,
      lineLabel: p.line,
      shotName: p.shot,
      zoneName: p.zone,
      side: p.side,
      angleDeg: p.angle,
      radiusRatio: 1.09,
      pitchX: lineToPitchX[p.line],
      pitchY: lenToPitchY[p.len],
      color: "#F5B942",
      explanation: p.note,
    };
  }

  if (ball.batter_runs === 4) {
    const p = FOUR_SHOTS[seed % FOUR_SHOTS.length];
    return {
      speedKmh,
      lengthLabel: p.len,
      lineLabel: p.line,
      shotName: p.shot,
      zoneName: p.zone,
      side: p.side,
      angleDeg: p.angle,
      radiusRatio: 0.96,
      pitchX: lineToPitchX[p.line],
      pitchY: lenToPitchY[p.len],
      color: "#00D68F",
      explanation: p.note,
    };
  }

  if (ball.batter_runs >= 1) {
    const p = SINGLE_DOUBLE_SHOTS[seed % SINGLE_DOUBLE_SHOTS.length];
    const dist = ball.batter_runs === 1 ? 0.48 : ball.batter_runs === 2 ? 0.68 : 0.82;
    return {
      speedKmh,
      lengthLabel: p.len,
      lineLabel: p.line,
      shotName: p.shot,
      zoneName: p.zone,
      side: p.side,
      angleDeg: p.angle,
      radiusRatio: dist,
      pitchX: lineToPitchX[p.line],
      pitchY: lenToPitchY[p.len],
      color: "#38BDF8",
      explanation: p.note,
    };
  }

  const d = DOT_SHOTS[seed % DOT_SHOTS.length];
  return {
    speedKmh,
    lengthLabel: d.len,
    lineLabel: d.line,
    shotName: d.shot,
    zoneName: d.zone,
    side: d.side,
    angleDeg: d.angle,
    radiusRatio: d.zone === "Keeper" ? 0.14 : 0.2,
    pitchX: lineToPitchX[d.line],
    pitchY: lenToPitchY[d.len],
    color: "#74869B",
    explanation: d.note,
  };
}
