"use client";

import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, useScroll, useTransform } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { CricketFieldCanvas } from "@/components/effects/cricket-field-canvas";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useMatchSocket } from "@/hooks/use-match-socket";
import {
  FEATURED_TEAMS,
  HERO_MATCH_PREVIEW,
  UPCOMING_MATCH_PREVIEWS,
} from "@/lib/data/preview";
import { BROADCAST_EASE, wordReveal } from "@/lib/motion";
import { fetchMatchDetail, fetchMatches } from "@/services/matches";
import type { BallEvent, InningsSummary, MatchSummary } from "@/types/match";

const safeRise = {
  hidden: { opacity: 1, y: 16 },
  visible: { opacity: 1, y: 0 },
};

const platformFeatures = [
  {
    icon: "bolt" as const,
    title: "Zero-Gap WebSocket Feed",
    description:
      "Every delivery is persisted to PostgreSQL first, then pushed over Django Channels with sequence-ordered replay on reconnect.",
    badge: "Real-Time",
    badgeVariant: "accent" as const,
    iconTint: "text-accent border-accent/25 bg-accent/10",
  },
  {
    icon: "sparkles" as const,
    title: "Grounded AI Match Assistant",
    description:
      "Ask the Match answers strictly from verified database snapshots — never inventing runs, wickets, or player stats.",
    badge: "Gemini AI",
    badgeVariant: "highlight" as const,
    iconTint: "text-highlight border-highlight/25 bg-highlight/10",
  },
  {
    icon: "trophy" as const,
    title: "Over Predictions & Leaderboard",
    description:
      "Predict runs before each over begins (0–5, 6–10, 11+). Exact hits earn 10 points; adjacent buckets earn 3.",
    badge: "Competitive",
    badgeVariant: "highlight" as const,
    iconTint: "text-highlight border-highlight/25 bg-highlight/10",
  },
  {
    icon: "chatSquare" as const,
    title: "Moderated Fan Chat",
    description:
      "Live match chat protected by server-side rate limits (5 msgs / 10s) and AI moderation returning HTTP 422 on abusive content.",
    badge: "Safe Chat",
    badgeVariant: "wicket" as const,
    iconTint: "text-danger border-danger/25 bg-danger/10",
  },
];

export function LandingContent() {
  const { scrollY } = useScroll();
  const parallaxY = useTransform(scrollY, [0, 600], [0, 72]);
  const parallaxScale = useTransform(scrollY, [0, 600], [1.02, 1.1]);

  // Hydrate the landing hero scorecard & fixtures with REAL live backend data.
  const [liveDemo, setLiveDemo] = React.useState<{
    innings: InningsSummary | null;
    result: string;
    lastSeq: number;
    simRunning: boolean;
  }>({ innings: null, result: "", lastSeq: 0, simRunning: false });
  const [liveFixtures, setLiveFixtures] = React.useState<MatchSummary[]>([]);
  const [lastHeroBall, setLastHeroBall] = React.useState<BallEvent | null>(null);

  React.useEffect(() => {
    let active = true;
    Promise.allSettled([fetchMatchDetail("demo"), fetchMatches()]).then(
      ([demoRes, listRes]) => {
        if (!active) return;
        if (demoRes.status === "fulfilled") {
          setLiveDemo({
            innings: demoRes.value.match.current_innings,
            result: demoRes.value.match.result_summary ?? "",
            lastSeq: demoRes.value.last_seq,
            simRunning: demoRes.value.match.simulator_running,
          });
          const latest = demoRes.value.recent_balls?.at(-1) ?? null;
          if (latest) setLastHeroBall(latest);
        }
        if (listRes.status === "fulfilled") {
          const nonDemo = listRes.value.matches.filter((m) => m.id !== "demo");
          // Show completed thrillers + upcoming first (top 3).
          nonDemo.sort((a, b) =>
            a.status === "COMPLETED" && b.status !== "COMPLETED" ? -1 : 1
          );
          setLiveFixtures(nonDemo.slice(0, 3));
        }
      }
    );
    return () => {
      active = false;
    };
  }, []);

  const handleHeroBall = React.useCallback((ball: BallEvent) => {
    setLastHeroBall(ball);
    setLiveDemo((prev) => ({
      ...prev,
      lastSeq: Math.max(prev.lastSeq, ball.seq),
      simRunning: true,
      innings: prev.innings
        ? {
            ...prev.innings,
            total_runs: ball.score.total_runs,
            wickets: ball.score.wickets,
            legal_balls: ball.score.legal_balls,
            overs: ball.score.overs,
            crr: ball.score.crr,
          }
        : prev.innings,
    }));
  }, []);

  const { status: heroWsStatus } = useMatchSocket({
    matchId: "demo",
    initialLastSeq: liveDemo.lastSeq,
    enabled: liveDemo.lastSeq > 0,
    onBall: handleHeroBall,
  });

  const heroInn = liveDemo.innings;
  const heroTeamA = heroInn?.batting_team;
  const heroTeamB = heroInn?.bowling_team;

  return (
    <main className="flex-1 overflow-x-hidden">
      {/* =================================================================
          HERO SECTION — Floodlit Stadium + Parallax + Split-Text Reveal
         ================================================================= */}
      <section className="relative isolate overflow-hidden bg-[#081525]">
        {/* GPU-composited scroll parallax stadium backdrop */}
        <motion.div
          style={{ y: parallaxY, scale: parallaxScale }}
          className="kb-bg-breath pointer-events-none absolute inset-0 z-0 will-change-transform"
        >
          <Image
            src="/assets/backgrounds/hero-stadium.webp"
            alt="Cricket stadium under floodlights at night"
            fill
            priority
            sizes="100vw"
            className="object-cover object-center opacity-55"
          />
        </motion.div>

        {/* Layered cricket stadium overlays */}
        <div className="kb-stage-overlay pointer-events-none absolute inset-0 z-[1]" />
        <div className="kb-pitch-overlay pointer-events-none absolute inset-0 z-[1]" />
        <div className="kb-beam-emerald pointer-events-none absolute -left-1/4 -top-1/3 z-[1] h-[140%] w-[55%]" />
        <div className="kb-beam-gold pointer-events-none absolute -bottom-1/3 -right-1/4 z-[1] h-[120%] w-[45%]" />

        {/* Subtle cricket wagon-wheel trajectories, pitch oval & boundary ripples */}
        <CricketFieldCanvas intensity="subtle" />

        <div className="relative z-10 mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 sm:px-6 md:py-24 lg:grid-cols-12 lg:gap-12 lg:px-8 lg:py-28">
          <motion.div
            variants={safeRise}
            initial="hidden"
            animate="visible"
            transition={{ duration: 0.45, ease: "easeOut" }}
            className="space-y-6 lg:col-span-7"
          >
            <div className="inline-flex items-center gap-2.5 rounded-full border border-[#00D68F]/30 bg-[#00D68F]/10 px-3.5 py-1.5 backdrop-blur-sm">
              <span className="kb-live-dot h-2 w-2 rounded-full bg-[#00D68F]" />
              <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#00D68F]">
                Midnight Cricket · Real-Time Match Centre
              </span>
            </div>

            <motion.h1
              initial="hidden"
              animate="visible"
              transition={{ staggerChildren: 0.06 }}
              className="text-4xl font-extrabold leading-[1.08] tracking-tight text-white sm:text-5xl lg:text-6xl"
            >
              <span className="inline-flex flex-wrap gap-x-3">
                {["Every", "ball", "live."].map((word) => (
                  <motion.span
                    key={word}
                    variants={wordReveal}
                    className="inline-block"
                  >
                    {word}
                  </motion.span>
                ))}
              </span>
              <br />
              <span className="inline-flex flex-wrap gap-x-3">
                {["Every", "stat", "verified."].map((word) => (
                  <motion.span
                    key={`l2-${word}`}
                    variants={wordReveal}
                    transition={{ duration: 0.45, ease: BROADCAST_EASE }}
                    className="inline-block bg-gradient-to-r from-[#00D68F] via-[#5EEBB9] to-[#F5B942] bg-clip-text text-transparent"
                  >
                    {word}
                  </motion.span>
                ))}
              </span>
            </motion.h1>

            <p className="max-w-xl text-base leading-relaxed text-[#B9C8D9] sm:text-lg">
              Experience low-latency ball-by-ball cricket commentary, sequence-safe
              WebSocket streaming, over-by-over predictions, and an AI assistant
              grounded directly in PostgreSQL match data.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Link href="/register">
                <Button
                  variant="primary"
                  size="lg"
                  shimmer
                  className="bg-[#00D68F] text-[#041B13] hover:bg-[#00e297]"
                >
                  Create Fan Account
                  <AppIcon name="arrowRight" size="xs" />
                </Button>
              </Link>
              <Link href="/login">
                <Button
                  variant="secondary"
                  size="lg"
                  className="border-white/20 bg-[#11243A]/80 text-white backdrop-blur-sm hover:border-[#00D68F]/60 hover:text-[#00D68F]"
                >
                  Sign In
                </Button>
              </Link>
            </div>

            <div className="flex flex-wrap items-center gap-x-6 gap-y-2.5 pt-2 text-xs font-medium text-[#B9C8D9]">
              <span className="inline-flex items-center gap-1.5">
                <AppIcon name="activity" size="xs" className="text-[#00D68F]" />
                Django Channels WebSockets
              </span>
              <span className="inline-flex items-center gap-1.5">
                <AppIcon name="shieldCheck" size="xs" className="text-[#F5B942]" />
                Server-Verified Roles &amp; Scoring
              </span>
              <span className="inline-flex items-center gap-1.5">
                <AppIcon name="sparkles" size="xs" className="text-[#00D68F]" />
                Non-Blocking Gemini AI
              </span>
            </div>
          </motion.div>

          {/* HERO PREVIEW SCORECARD (with real TeamLogos crests!) */}
          <motion.div
            id="live"
            variants={safeRise}
            initial="hidden"
            animate="visible"
            transition={{ duration: 0.5, delay: 0.1, ease: "easeOut" }}
            className="lg:col-span-5"
          >
            <div className="relative overflow-hidden rounded-3xl border border-[#00D68F]/25 bg-[#11243A]/88 p-5 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.75)] backdrop-blur-xl sm:p-6">
              <div className="kb-accent-shimmer-bar pointer-events-none absolute left-0 right-0 top-0 h-[1.5px]" />

              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div className="flex items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00D68F]/35 bg-[#00D68F]/15 px-2.5 py-1 text-[10.5px] font-semibold uppercase tracking-wider text-[#00D68F]">
                    <span className="kb-live-dot h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
                    {heroWsStatus === "live" ? "Live Stream Active" : "Demo Match"}
                  </span>
                  <span className="font-mono text-xs text-[#A9B8CA]">
                    #{liveDemo.lastSeq || "demo"}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-[#00D68F]">
                  {heroInn ? `Inn ${heroInn.innings_number}` : "WSS Ready"}
                </span>
              </div>

              <div className="mt-5 space-y-3.5">
                {/* Team A (LIVE DB data when loaded, preview fallback during cold wake) */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#00D68F]/20 bg-[#081525]/70 p-3.5">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/20 bg-white p-1 shadow-sm">
                      <Image
                        src={heroTeamA?.logo_url || HERO_MATCH_PREVIEW.teamA.logo}
                        alt={heroTeamA?.name || HERO_MATCH_PREVIEW.teamA.name}
                        width={48}
                        height={48}
                        className="h-full w-full object-contain"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-bold text-white">
                        {heroTeamA?.name || HERO_MATCH_PREVIEW.teamA.name}
                      </p>
                      <p className="text-xs text-[#00D68F]">Batting live</p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-2xl font-extrabold tabular-nums text-white sm:text-3xl">
                      {heroInn ? `${heroInn.total_runs}/${heroInn.wickets}` : "— / —"}
                    </p>
                    <p className="font-mono text-[11px] text-[#A9B8CA]">
                      {heroInn ? `${heroInn.overs} ov · CRR ${heroInn.crr.toFixed(2)}` : "0.0 ov · CRR —"}
                    </p>
                  </div>
                </div>

                {/* Team B */}
                <div className="flex items-center justify-between gap-3 rounded-2xl border border-white/5 bg-[#081525]/45 p-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-white/15 bg-white p-1 shadow-sm">
                      <Image
                        src={heroTeamB?.logo_url || HERO_MATCH_PREVIEW.teamB.logo}
                        alt={heroTeamB?.name || HERO_MATCH_PREVIEW.teamB.name}
                        width={44}
                        height={44}
                        className="h-full w-full object-contain"
                      />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#D6E4F0]">
                        {heroTeamB?.name || HERO_MATCH_PREVIEW.teamB.name}
                      </p>
                      <p className="text-xs text-[#74869B]">Bowling</p>
                    </div>
                  </div>
                  <span className="shrink-0 rounded-lg border border-white/10 bg-[#172D46]/80 px-2.5 py-1 font-mono text-[11px] text-[#A9B8CA]">
                    {liveDemo.result ? "Chasing" : "In field"}
                  </span>
                </div>

                {/* Latest live ball ticker */}
                {lastHeroBall && (
                  <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-[#071626] px-3 py-2 text-xs">
                    <span
                      className={`flex h-7 min-w-7 shrink-0 items-center justify-center rounded-lg font-mono text-xs font-extrabold ${
                        lastHeroBall.is_wicket
                          ? "bg-[#FF5364] text-white"
                          : lastHeroBall.batter_runs === 6
                            ? "bg-[#F5B942] text-[#211500]"
                            : lastHeroBall.batter_runs === 4
                              ? "bg-[#00D68F] text-[#031C14]"
                              : "bg-white/10 text-white"
                      }`}
                    >
                      {lastHeroBall.label}
                    </span>
                    <p className="truncate text-[#D6E4F0]">
                      {lastHeroBall.commentary}
                    </p>
                  </div>
                )}
              </div>

              <Link
                href="/matches/demo"
                className="mt-4 flex items-center justify-between gap-2 rounded-xl border border-[#00D68F]/40 bg-[#00D68F]/15 px-4 py-3 text-xs font-bold text-[#00D68F] transition-colors hover:bg-[#00D68F]/25"
              >
                <span>Watch Full Live Match Centre</span>
                <AppIcon name="arrowRight" size="xs" />
              </Link>
            </div>
          </motion.div>
        </div>

        {/* Smooth bottom divider seam (looks crisp in both Light & Dark mode) */}
        <div
          aria-hidden="true"
          className="h-[1px] w-full bg-gradient-to-r from-transparent via-[#00D68F]/40 to-transparent"
        />
      </section>

      {/* VERIFIED ENGINEERING METRICS STRIP (100% factual, verified counts) */}
      <section className="border-b border-border bg-surface/80 py-5">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 sm:px-6 md:grid-cols-4 lg:px-8">
          {[
            { value: "10", label: "Unique Matchups", sub: "Live, Past & Upcoming" },
            { value: "55", label: "Players (5 × 11 XI)", sub: "Balanced Squads" },
            { value: "64/64", label: "Automated Tests", sub: "Django + WS + AI" },
            { value: "< 1s", label: "Live WS Fan-Out", sub: "Upstash Redis Pub/Sub" },
          ].map((stat) => (
            <div key={stat.label} className="text-center md:text-left">
              <p className="font-mono text-xl font-extrabold text-accent sm:text-2xl">
                {stat.value}
              </p>
              <p className="text-xs font-bold text-ink">{stat.label}</p>
              <p className="text-[11px] text-ink-muted">{stat.sub}</p>
            </div>
          ))}
        </div>
      </section>

      {/* =================================================================
          RECENT RESULTS & UPCOMING FIXTURES (Real backend data when loaded)
         ================================================================= */}
      <section id="upcoming" className="relative py-16 sm:py-20">
        <div className="kb-outfield-stripes pointer-events-none absolute inset-0 opacity-75" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                Match Discovery
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                {liveFixtures.length > 0 ? "Recent Results & Fixtures" : "Upcoming Match Previews"}
              </h2>
            </div>
            <Link href="/matches">
              <Badge variant="accent" className="cursor-pointer hover:brightness-110">
                View All Matches →
              </Badge>
            </Link>
          </div>

          <div className="mt-8 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
            {liveFixtures.length > 0
              ? liveFixtures.map((match, idx) => (
                  <motion.div
                    key={match.id}
                    variants={safeRise}
                    initial="hidden"
                    whileInView="visible"
                    viewport={{ once: true, amount: 0.15 }}
                    transition={{ duration: 0.35, delay: idx * 0.05 }}
                  >
                    <Link href={`/matches/${match.id}`} className="block h-full">
                      <Card
                        variant="interactive"
                        className="kb-card-elevate relative flex h-full flex-col gap-4 overflow-hidden p-5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge variant={match.status === "COMPLETED" ? "highlight" : "neutral"}>
                            {match.status === "COMPLETED" ? "RESULT" : match.match_type}
                          </Badge>
                          <span className="font-mono text-xs text-ink-muted">
                            {match.overs_limit} ov
                          </span>
                        </div>

                        <div className="space-y-2.5">
                          {[match.team_a, match.team_b].map((team) => {
                            const innScore = match.innings_scores?.find(
                              (s) => s.batting_team.id === team.id
                            );
                            return (
                              <div key={team.id} className="flex items-center justify-between gap-2">
                                <div className="flex min-w-0 items-center gap-2.5">
                                  <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-1">
                                    {team.logo_url && (
                                      <Image
                                        src={team.logo_url}
                                        alt={team.name}
                                        width={36}
                                        height={36}
                                        className="h-full w-full object-contain"
                                      />
                                    )}
                                  </span>
                                  <span className="truncate text-sm font-bold text-ink">
                                    {team.name}
                                  </span>
                                </div>
                                <span className="shrink-0 font-mono text-sm font-extrabold text-ink">
                                  {innScore ? `${innScore.total_runs}/${innScore.wickets} (${innScore.overs})` : "—"}
                                </span>
                              </div>
                            );
                          })}
                        </div>

                        {match.result_summary && (
                          <p className="rounded-lg border border-highlight/30 bg-highlight/10 px-2.5 py-1.5 text-xs font-semibold text-highlight">
                            {match.result_summary}
                          </p>
                        )}

                        <p className="mt-auto flex items-center gap-1.5 border-t border-border pt-3 text-xs text-ink-secondary">
                          <AppIcon name="stadium" size="xs" tone="accent" />
                          <span className="truncate">{match.venue}</span>
                        </p>
                      </Card>
                    </Link>
                  </motion.div>
                ))
              : UPCOMING_MATCH_PREVIEWS.map((match, idx) => (
              <motion.div
                key={match.id}
                variants={safeRise}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
              >
                <Card
                  variant="interactive"
                  className="kb-card-elevate relative flex h-full flex-col gap-5 overflow-hidden p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant="highlight">{match.format}</Badge>
                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-muted">
                      <AppIcon name="schedule" size="xs" />
                      {match.statusLabel}
                    </span>
                  </div>

                  {/* Teams Row with Crests */}
                  <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                    <div className="flex flex-col items-center gap-2 text-center">
                      <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-1 shadow-sm">
                        <Image
                          src={match.teamA.logo}
                          alt={match.teamA.name}
                          width={56}
                          height={56}
                          className="h-full w-full object-contain"
                        />
                      </span>
                      <p className="text-xs font-bold leading-snug text-ink sm:text-[13px]">
                        {match.teamA.name}
                      </p>
                    </div>

                    <span className="rounded-full border border-border bg-elevated px-2.5 py-1 font-mono text-[10px] font-bold uppercase text-ink-muted">
                      vs
                    </span>

                    <div className="flex flex-col items-center gap-2 text-center">
                      <span className="flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-1 shadow-sm">
                        <Image
                          src={match.teamB.logo}
                          alt={match.teamB.name}
                          width={56}
                          height={56}
                          className="h-full w-full object-contain"
                        />
                      </span>
                      <p className="text-xs font-bold leading-snug text-ink sm:text-[13px]">
                        {match.teamB.name}
                      </p>
                    </div>
                  </div>

                  <p className="mt-auto flex items-center gap-1.5 border-t border-border pt-3 text-xs text-ink-secondary">
                    <AppIcon name="stadium" size="xs" tone="accent" />
                    {match.venue}
                  </p>
                </Card>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================
          FEATURED TEAMS (All 5 optimized TeamLogos crests!)
         ================================================================= */}
      <section id="teams" className="border-y border-border bg-surface/55 py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
                Team Directory
              </p>
              <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Featured Cricket Clubs
              </h2>
            </div>
            <Link
              href="/teams"
              className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
            >
              <AppIcon name="players" size="xs" />
              Browse full Teams Directory →
            </Link>
          </div>

          <div className="mt-8 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
            {FEATURED_TEAMS.map((team, idx) => (
              <motion.div
                key={team.id}
                variants={safeRise}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.35, delay: idx * 0.04 }}
              >
                <Link href="/teams" className="block h-full">
                <Card
                  variant="interactive"
                  className="kb-card-elevate group flex h-full flex-col items-center gap-3.5 p-5 text-center"
                >
                  <span className="relative flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-2 shadow-sm transition-transform duration-300 group-hover:scale-105 group-hover:border-accent/50">
                    <Image
                      src={team.logo}
                      alt={`${team.name} crest`}
                      width={96}
                      height={96}
                      className="h-full w-full object-contain"
                    />
                  </span>
                  <div className="space-y-0.5">
                    <p className="text-sm font-bold text-ink group-hover:text-accent">
                      {team.name}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {team.homeCity} · 11-Player XI
                    </p>
                  </div>
                </Card>
                </Link>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* =================================================================
          PLATFORM FEATURES
         ================================================================= */}
      <section id="features" className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Built for Reliability
          </p>
          <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
            Engineered Beyond a Static Scoreboard
          </h2>
          <p className="text-sm text-ink-secondary sm:text-base">
            Every core system is designed for correctness under disconnects,
            concurrent fans, and external AI outages.
          </p>
        </div>

        <div className="mt-8 grid gap-5 sm:grid-cols-2">
          {platformFeatures.map((feature, idx) => (
              <motion.div
                key={feature.title}
                variants={safeRise}
                initial="hidden"
                whileInView="visible"
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
              >
                <Card
                  variant="elevated"
                  className="kb-card-elevate h-full space-y-3.5 border-border bg-surface p-6 hover:border-accent/45"
                >
                  <div className="flex items-center justify-between gap-3">
                    <span
                      className={`flex h-11 w-11 items-center justify-center rounded-xl border ${feature.iconTint}`}
                    >
                      <AppIcon name={feature.icon} size="md" />
                    </span>
                    <Badge variant={feature.badgeVariant}>{feature.badge}</Badge>
                  </div>
                  <h3 className="text-lg font-bold text-ink">{feature.title}</h3>
                  <p className="text-sm leading-relaxed text-ink-secondary">
                    {feature.description}
                  </p>
                </Card>
              </motion.div>
          ))}
        </div>
      </section>

      {/* =================================================================
          BOTTOM CALL TO ACTION
         ================================================================= */}
      <section className="mx-auto max-w-7xl px-4 pb-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-3xl border border-accent/35 bg-surface p-8 shadow-[var(--kb-card-shadow)] sm:p-10">
          <div className="kb-accent-shimmer-bar pointer-events-none absolute left-0 right-0 top-0 h-[2px]" />
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 md:flex-row md:items-center">
            <div className="max-w-xl space-y-2">
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-highlight">
                Ready for Kickoff
              </p>
              <h2 className="text-2xl font-extrabold text-ink sm:text-3xl">
                Join KRIKBUZZ LIVE as a fan.
              </h2>
              <p className="text-sm text-ink-secondary">
                Create your account to prepare for live predictions, leaderboard
                rankings, moderated match chat, and grounded AI Q&amp;A.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/register">
                <Button variant="primary" size="lg" shimmer>
                  Get Started
                  <AppIcon name="arrowRight" size="xs" />
                </Button>
              </Link>
              <Link href="/login">
                <Button variant="secondary" size="lg">
                  Sign In
                </Button>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
