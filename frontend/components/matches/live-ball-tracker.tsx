"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { getDeliveryTelemetry } from "@/lib/delivery-telemetry";
import type { BallEvent } from "@/types/match";

type TrackerMode = "ground" | "pitch" | "wagon";

interface LiveBallTrackerProps {
  ball: BallEvent | null;
  recentBalls?: BallEvent[];
}

const CX = 240;
const CY = 128;
const RX = 186;
const RY = 104;

function polarPoint(angleDeg: number, radiusRatio: number): { x: number; y: number } {
  // 0° points UP (straight down the ground toward bowler/sightscreen), 90° = Off side (right), 270° = Leg side (left).
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: CX + Math.cos(rad) * RX * radiusRatio,
    y: CY + Math.sin(rad) * RY * radiusRatio,
  };
}

function getBigBadge(ball: BallEvent | null): {
  label: string;
  headline: string;
  tone: string;
  bg: string;
} {
  if (!ball) {
    return {
      label: "—",
      headline: "Ready for next ball",
      tone: "text-ink-muted",
      bg: "border-border bg-elevated text-ink-muted",
    };
  }
  if (ball.is_wicket) {
    return {
      label: "W",
      headline: `WICKET! ${ball.wicket_type.replace("_", " ").toUpperCase() || "OUT"}`,
      tone: "text-danger",
      bg: "border-danger/60 bg-danger text-white shadow-[0_0_24px_rgba(255,83,100,0.45)]",
    };
  }
  if (ball.batter_runs === 6) {
    return {
      label: "6",
      headline: "MAXIMUM SIX!",
      tone: "text-highlight",
      bg: "border-highlight/60 bg-highlight text-[#211500] shadow-[0_0_26px_rgba(245,185,66,0.48)]",
    };
  }
  if (ball.batter_runs === 4) {
    return {
      label: "4",
      headline: "BOUNDARY FOUR!",
      tone: "text-accent",
      bg: "border-accent/60 bg-accent text-[#031C14] shadow-[0_0_24px_rgba(0,214,143,0.45)]",
    };
  }
  if (ball.extra_type === "WIDE") {
    return {
      label: ball.extras_runs > 1 ? `${ball.extras_runs}WD` : "WD",
      headline: `WIDE (+${ball.extras_runs})`,
      tone: "text-highlight",
      bg: "border-highlight/50 bg-highlight/20 text-highlight",
    };
  }
  if (ball.extra_type === "NO_BALL") {
    return {
      label: ball.batter_runs > 0 ? `NB+${ball.batter_runs}` : "NB",
      headline: `NO BALL (+${ball.total_runs})`,
      tone: "text-highlight",
      bg: "border-highlight/50 bg-highlight/20 text-highlight",
    };
  }
  if (ball.extra_type === "BYE" || ball.extra_type === "LEG_BYE") {
    const tag = ball.extra_type === "BYE" ? "B" : "LB";
    return {
      label: `${ball.extras_runs}${tag}`,
      headline: `${ball.extra_type === "BYE" ? "BYE" : "LEG BYE"} (+${ball.extras_runs})`,
      tone: "text-ink",
      bg: "border-border bg-elevated text-ink",
    };
  }
  if (ball.total_runs > 0) {
    return {
      label: String(ball.total_runs),
      headline: `${ball.total_runs} RUN${ball.total_runs === 1 ? "" : "S"}`,
      tone: "text-ink",
      bg: "border-accent/35 bg-surface text-ink",
    };
  }
  return {
    label: "0",
    headline: "DOT BALL",
    tone: "text-ink-secondary",
    bg: "border-border bg-elevated text-ink-secondary",
  };
}

/**
 * Full 360° Oval Cricket Ground Live Tracker with 3 broadcast views:
 * - Ground: Complete oval stadium, concentric turf rings, 30-yard circle, pitch & animated ball trajectory.
 * - Pitch: Zoomed Hawk-Eye pitch map with Yorker/Full/Good/Short zones + last 10 bounce spots.
 * - Wagon: Full-ground wagon wheel of current innings shots with Off vs Leg side breakdown.
 */
export function LiveBallTracker({ ball, recentBalls = [] }: LiveBallTrackerProps) {
  const prefersReduced = useReducedMotion();
  const [mode, setMode] = React.useState<TrackerMode>("ground");
  const [replayCount, setReplayCount] = React.useState(0);

  const badge = getBigBadge(ball);
  const telemetry = ball ? getDeliveryTelemetry(ball) : null;
  const animKey = `${ball?.seq ?? "idle"}-${replayCount}-${mode}`;

  const targetPt = telemetry ? polarPoint(telemetry.angleDeg, telemetry.radiusRatio) : { x: CX, y: CY };
  const isSix = ball?.batter_runs === 6;
  const isFour = ball?.batter_runs === 4;
  const isWicket = Boolean(ball?.is_wicket);

  // Recent wagon-wheel shots for current innings (up to last 60 deliveries)
  const wagonShots = recentBalls
    .filter((b) => !b.is_wicket && b.batter_runs > 0)
    .slice(-60)
    .map((b) => {
      const t = getDeliveryTelemetry(b);
      return { ball: b, t, end: polarPoint(t.angleDeg, t.radiusRatio) };
    });

  const offCount = wagonShots.filter((s) => s.t.side === "Off").length;
  const legCount = wagonShots.filter((s) => s.t.side === "Leg").length;
  const totalSide = Math.max(1, offCount + legCount);
  const offPct = Math.round((offCount / totalSide) * 100);

  // Pitch map history (last 10 balls)
  const pitchDots = recentBalls.slice(-10).map((b) => ({
    ball: b,
    t: getDeliveryTelemetry(b),
  }));

  // Control point for lofted parabola on SIX or subtle curve on 4
  const midX = (CX + targetPt.x) / 2;
  const midY = (CY + targetPt.y) / 2 - (isSix ? 42 : isFour ? 12 : 6);
  const shotPathD = `M ${CX} ${CY + 8} Q ${midX} ${midY} ${targetPt.x} ${targetPt.y}`;

  return (
    <div className="mt-6 grid items-stretch gap-4 rounded-2xl border border-border/80 bg-[#081525]/92 p-3.5 sm:p-4 lg:grid-cols-[1fr_290px]">
      {/* LEFT: Whole Ground / Pitch Map / Wagon Wheel Canvas */}
      <div className="flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#071626]">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2 text-[10px]">
          <div className="flex items-center gap-1 rounded-lg bg-white/[0.04] p-0.5">
            {([
              { id: "ground", label: "Full Ground" },
              { id: "pitch", label: "Pitch Map" },
              { id: "wagon", label: "Wagon Wheel" },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setMode(item.id)}
                className={`cursor-pointer rounded-md px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider transition-colors ${
                  mode === item.id
                    ? "bg-[#00D68F] text-[#031C14]"
                    : "text-[#A9B8CA] hover:text-white"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {telemetry && (
              <span className="inline-flex items-center gap-1 rounded-full border border-[#F5B942]/35 bg-[#F5B942]/12 px-2 py-0.5 font-mono text-[10px] font-bold text-[#F5B942]">
                {telemetry.speedKmh} km/h
              </span>
            )}
            {ball && (
              <button
                type="button"
                onClick={() => setReplayCount((n) => n + 1)}
                aria-label="Replay delivery animation"
                className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2 py-0.5 text-[10px] font-semibold text-[#D6E4F0] transition-colors hover:border-[#00D68F]/50 hover:text-[#00D68F]"
              >
                <AppIcon name="refresh" size="xs" className="h-3 w-3" />
                Replay
              </button>
            )}
          </div>
        </div>

        {/* SVG Stage */}
        <div className="relative flex-1">
          {mode !== "pitch" ? (
            <svg
              viewBox="0 0 480 256"
              role="img"
              aria-label={
                mode === "ground"
                  ? "Full oval cricket ground live ball tracker"
                  : "360 degree wagon wheel shot chart"
              }
              className="h-[225px] w-full sm:h-[260px]"
              preserveAspectRatio="xMidYMid meet"
            >
              <defs>
                <radialGradient id="kb-oval-turf" cx="50%" cy="50%" r="55%">
                  <stop offset="0%" stopColor="#144A3B" />
                  <stop offset="55%" stopColor="#0E382E" />
                  <stop offset="100%" stopColor="#082420" />
                </radialGradient>
                <filter id="kb-glow-ball" x="-70%" y="-70%" width="240%" height="240%">
                  <feGaussianBlur stdDeviation="2.8" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              </defs>

              {/* Outer stadium bowl apron */}
              <rect x="0" y="0" width="480" height="256" fill="#061321" />
              <ellipse cx={CX} cy={CY} rx={RX + 28} ry={RY + 20} fill="#0A1D2E" stroke="rgba(255,255,255,0.08)" strokeWidth="1" />

              {/* Lush oval turf */}
              <ellipse cx={CX} cy={CY} rx={RX + 10} ry={RY + 8} fill="url(#kb-oval-turf)" />
              {/* Concentric mown grass bands */}
              <ellipse cx={CX} cy={CY} rx={RX - 24} ry={RY - 14} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="16" />
              <ellipse cx={CX} cy={CY} rx={RX - 68} ry={RY - 40} fill="none" stroke="rgba(255,255,255,0.04)" strokeWidth="16" />

              {/* Boundary rope */}
              <ellipse
                cx={CX}
                cy={CY}
                rx={RX}
                ry={RY}
                fill="none"
                stroke={isFour ? "#00D68F" : isSix ? "#F5B942" : "rgba(255,255,255,0.38)"}
                strokeWidth={isFour || isSix ? 2.5 : 1.5}
              />

              {/* 30-yard powerplay inner circle */}
              <ellipse
                cx={CX}
                cy={CY}
                rx={RX * 0.48}
                ry={RY * 0.48}
                fill="none"
                stroke="rgba(255,255,255,0.28)"
                strokeWidth="1"
                strokeDasharray="4 4"
              />

              {/* Center 22-yard pitch */}
              <rect x={CX - 9} y={CY - 22} width="18" height="44" rx="2.5" fill="#D4B483" opacity="0.65" stroke="rgba(255,255,255,0.4)" strokeWidth="0.8" />
              <line x1={CX - 11} y1={CY - 16} x2={CX + 11} y2={CY - 16} stroke="#FFFFFF" strokeWidth="1" opacity="0.8" />
              <line x1={CX - 11} y1={CY + 16} x2={CX + 11} y2={CY + 16} stroke="#FFFFFF" strokeWidth="1" opacity="0.8" />
              {/* Bowler & Batter stumps */}
              <circle cx={CX} cy={CY - 18} r="1.8" fill={isWicket ? "#FF5364" : "#FFFFFF"} />
              <circle cx={CX} cy={CY + 18} r="1.8" fill={isWicket ? "#FF5364" : "#FFFFFF"} />

              {/* Fielding zone compass labels */}
              <g fill="rgba(214,228,240,0.48)" fontSize="8" fontFamily="monospace" textAnchor="middle">
                <text x={CX} y={CY - RY - 6}>STRAIGHT / SIGHTSCREEN</text>
                <text x={CX} y={CY + RY + 13}>KEEPER / FINE LEG</text>
                <text x={CX + RX - 28} y={CY - 52}>COVER</text>
                <text x={CX + RX + 14} y={CY + 3}>POINT</text>
                <text x={CX + RX - 28} y={CY + 62}>3RD MAN</text>
                <text x={CX - RX + 24} y={CY - 52}>LONG ON</text>
                <text x={CX - RX - 18} y={CY + 3}>SQ LEG</text>
                <text x={CX - RX + 22} y={CY + 62}>FINE LEG</text>
              </g>

              {/* Historical Wagon-Wheel lines (bright in Wagon mode, subtle in Ground mode) */}
              {wagonShots.map((s) => (
                <line
                  key={`ww-${s.ball.seq}`}
                  x1={CX}
                  y1={CY + 8}
                  x2={s.end.x}
                  y2={s.end.y}
                  stroke={s.t.color}
                  strokeWidth={
                    mode === "wagon"
                      ? s.ball.batter_runs >= 4
                        ? 2
                        : 1.2
                      : 0.9
                  }
                  opacity={mode === "wagon" ? (s.ball.batter_runs >= 4 ? 0.85 : 0.48) : 0.2}
                />
              ))}

              {/* Active delivery trajectory in Ground mode */}
              {mode === "ground" && ball && telemetry && (
                <>
                  {/* Ball travel down the 22-yard pitch first */}
                  <motion.line
                    key={`pitchline-${animKey}`}
                    x1={CX}
                    y1={CY - 16}
                    x2={CX}
                    y2={CY + 14}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                    opacity="0.7"
                    initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                    animate={{ pathLength: 1 }}
                    transition={{ duration: 0.28 }}
                  />

                  {/* Shot arc from center pitch across full ground */}
                  {!isWicket && (
                    <motion.path
                      key={`shot-${animKey}`}
                      d={shotPathD}
                      fill="none"
                      stroke={telemetry.color}
                      strokeWidth={isFour || isSix ? 3 : 2}
                      strokeLinecap="round"
                      initial={prefersReduced ? { pathLength: 1 } : { pathLength: 0 }}
                      animate={{ pathLength: 1 }}
                      transition={{ duration: isSix ? 0.95 : 0.72, delay: 0.2, ease: "easeOut" }}
                    />
                  )}

                  {/* Moving stitched cricket ball */}
                  <motion.g
                    key={`ball-${animKey}`}
                    filter="url(#kb-glow-ball)"
                    initial={
                      prefersReduced
                        ? { x: isWicket ? CX : targetPt.x, y: isWicket ? CY + 14 : targetPt.y }
                        : { x: CX, y: CY - 16, scale: 0.9 }
                    }
                    animate={
                      prefersReduced
                        ? { x: isWicket ? CX : targetPt.x, y: isWicket ? CY + 14 : targetPt.y }
                        : isWicket
                          ? { x: [CX, CX], y: [CY - 16, CY + 16], scale: [0.9, 1.35] }
                          : {
                              x: [CX, CX, midX, targetPt.x],
                              y: [CY - 16, CY + 8, midY, targetPt.y],
                              scale: isSix ? [0.9, 1, 1.55, 1.1] : [0.9, 1, 1.15, 1],
                            }
                    }
                    transition={{ duration: isWicket ? 0.52 : isSix ? 1.08 : 0.85, ease: [0.22, 1, 0.36, 1] }}
                  >
                    <circle
                      cx="0"
                      cy="0"
                      r="6.2"
                      fill={isSix ? "#F5B942" : isFour ? "#00D68F" : "#FF4757"}
                      stroke="#FFFFFF"
                      strokeWidth="1.2"
                    />
                    <path d="M -4 -1 Q 0 1.5 4 -1" fill="none" stroke="#FFFFFF" strokeWidth="0.9" strokeDasharray="1.5 1.2" />
                  </motion.g>

                  {/* Impact / Boundary / Wicket shockwave ring */}
                  {!prefersReduced && (isFour || isSix || isWicket) && (
                    <motion.circle
                      key={`ring-${animKey}`}
                      cx={isWicket ? CX : targetPt.x}
                      cy={isWicket ? CY + 16 : targetPt.y}
                      r="8"
                      fill="none"
                      stroke={telemetry.color}
                      strokeWidth="2.5"
                      initial={{ scale: 0.3, opacity: 0 }}
                      animate={{ scale: [0.3, 2.8], opacity: [0.95, 0] }}
                      transition={{ duration: 0.65, delay: isWicket ? 0.35 : 0.72 }}
                    />
                  )}
                </>
              )}

              {/* Wagon Wheel legend corner chip */}
              {mode === "wagon" && (
                <g transform="translate(14, 16)">
                  <rect width="128" height="44" rx="8" fill="rgba(8,21,37,0.85)" stroke="rgba(255,255,255,0.12)" />
                  <text x="10" y="17" fill="#A9B8CA" fontSize="8.5" fontFamily="monospace">
                    {wagonShots.length} SCORING SHOTS
                  </text>
                  <text x="10" y="33" fill="#00D68F" fontSize="9.5" fontWeight="bold" fontFamily="monospace">
                    OFF {offPct}% · LEG {100 - offPct}%
                  </text>
                </g>
              )}

              {/* Simulated Telemetry honesty watermark */}
              <text x="466" y="246" fill="rgba(169,184,202,0.45)" fontSize="7.5" textAnchor="end" fontFamily="monospace">
                SIMULATED HAWKEYE TRACKER
              </text>
            </svg>
          ) : (
            /* ZOOMED HAWK-EYE PITCH MAP */
            <svg
              viewBox="0 0 480 256"
              role="img"
              aria-label="Zoomed cricket pitch map showing ball length and bounce spots"
              className="h-[225px] w-full sm:h-[260px]"
              preserveAspectRatio="xMidYMid meet"
            >
              <rect x="0" y="0" width="480" height="256" fill="#071B1E" />
              {/* Pitch length bands */}
              <rect x="130" y="22" width="220" height="212" rx="10" fill="#D4B483" opacity="0.22" stroke="rgba(255,255,255,0.22)" />
              <rect x="130" y="22" width="220" height="68" fill="#FF5364" opacity="0.16" />
              <rect x="130" y="90" width="220" height="64" fill="#F5B942" opacity="0.16" />
              <rect x="130" y="154" width="220" height="44" fill="#00D68F" opacity="0.18" />
              <rect x="130" y="198" width="220" height="36" fill="#38BDF8" opacity="0.22" />

              {/* Stump lines (Off / Middle / Leg) */}
              <line x1="226" y1="22" x2="226" y2="234" stroke="rgba(255,255,255,0.16)" strokeDasharray="4 4" />
              <line x1="240" y1="22" x2="240" y2="234" stroke="rgba(255,255,255,0.24)" strokeDasharray="4 4" />
              <line x1="254" y1="22" x2="254" y2="234" stroke="rgba(255,255,255,0.16)" strokeDasharray="4 4" />

              {/* Zone labels */}
              <g fill="rgba(214,228,240,0.72)" fontSize="9.5" fontFamily="monospace">
                <text x="118" y="60" textAnchor="end">SHORT</text>
                <text x="118" y="126" textAnchor="end">GOOD</text>
                <text x="118" y="180" textAnchor="end">FULL</text>
                <text x="118" y="220" textAnchor="end">YORKER</text>
              </g>
              <g fill="rgba(214,228,240,0.55)" fontSize="8.5" fontFamily="monospace" textAnchor="middle">
                <text x="176" y="14">WIDE OFF</text>
                <text x="240" y="14">STUMPS</text>
                <text x="304" y="14">LEG SIDE</text>
                <text x="240" y="249">BATTER CREASE · LAST {pitchDots.length} BALLS</text>
              </g>

              {/* Historical pitch bounce markers */}
              {pitchDots.map(({ ball: b, t }) => {
                const px = 130 + t.pitchX * 220;
                const py = 22 + t.pitchY * 212;
                const isLatest = ball?.seq === b.seq;
                return (
                  <g key={`pm-${b.seq}`}>
                    <motion.circle
                      cx={px}
                      cy={py}
                      r={isLatest ? 11 : 5.5}
                      fill={t.color}
                      stroke="#FFFFFF"
                      strokeWidth={isLatest ? 2 : 1}
                      opacity={isLatest ? 1 : 0.6}
                      initial={isLatest && !prefersReduced ? { scale: 0.2 } : false}
                      animate={{ scale: 1 }}
                      transition={{ duration: 0.3 }}
                    />
                    {isLatest && (
                      <text x={px} y={py + 3.5} fill="#081525" fontSize="8.5" fontWeight="bold" textAnchor="middle" fontFamily="monospace">
                        {b.label}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
      </div>

      {/* RIGHT: Runs Display + Ball Speed + Shot Explanation */}
      <AnimatePresence mode="wait">
        <motion.div
          key={`outcome-${ball?.seq ?? "idle"}`}
          initial={prefersReduced ? { opacity: 1 } : { scale: 0.96, y: 4 }}
          animate={{ scale: 1, y: 0 }}
          exit={{ opacity: 0.25 }}
          transition={{ duration: 0.2 }}
          className="flex flex-col justify-between gap-3 rounded-xl border border-white/10 bg-[#0D2136] p-4"
        >
          <div className="flex items-center gap-3.5">
            <span
              className={`flex h-16 min-w-16 items-center justify-center rounded-2xl border px-3 font-mono text-3xl font-black tabular-nums ${badge.bg}`}
            >
              {badge.label}
            </span>
            <div className="min-w-0 flex-1 space-y-0.5">
              <p className={`text-xs font-extrabold uppercase tracking-wider ${badge.tone}`}>
                {badge.headline}
              </p>
              <p className="truncate text-xs font-semibold text-white">
                {ball ? `${ball.bowler_name} → ${ball.batter_name}` : "Waiting for first ball"}
              </p>
              <p className="font-mono text-[11px] text-[#A9B8CA]">
                {ball ? `Ov ${ball.over_number}.${ball.ball_in_over} · #${ball.seq}` : "Start simulator or bowl"}
              </p>
            </div>
          </div>

          {telemetry ? (
            <>
              <div className="grid grid-cols-2 gap-2 border-y border-white/10 py-3">
                <div className="rounded-lg bg-white/[0.04] px-2.5 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#74869B]">
                    Ball Speed
                  </p>
                  <p className="font-mono text-sm font-extrabold text-[#F5B942]">
                    {telemetry.speedKmh} <span className="text-[10px] font-medium">km/h</span>
                  </p>
                </div>
                <div className="rounded-lg bg-white/[0.04] px-2.5 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#74869B]">
                    Length / Line
                  </p>
                  <p className="truncate text-xs font-bold text-white">
                    {telemetry.lengthLabel}
                  </p>
                  <p className="truncate text-[10px] text-[#A9B8CA]">{telemetry.lineLabel}</p>
                </div>
                <div className="col-span-2 rounded-lg bg-white/[0.04] px-2.5 py-2">
                  <p className="text-[9.5px] font-semibold uppercase tracking-wider text-[#74869B]">
                    Shot Played &amp; Zone
                  </p>
                  <p className="text-xs font-bold text-[#00D68F]">
                    {telemetry.shotName}{" "}
                    <span className="font-normal text-[#A9B8CA]">→ {telemetry.zoneName}</span>
                  </p>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#A9B8CA]">
                    How It Was Played
                  </span>
                  <Badge variant="neutral" className="px-1.5 py-0 text-[9px]">
                    Simulated
                  </Badge>
                </div>
                <p className="text-xs leading-relaxed text-[#E2E8F0]">
                  {telemetry.explanation}
                </p>
              </div>
            </>
          ) : (
            <p className="rounded-lg bg-white/[0.04] p-3 text-xs leading-relaxed text-[#A9B8CA]">
              Live ball speed, pitch length, shot type, and ground trajectory appear here automatically as each delivery arrives.
            </p>
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}
