"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  Bot,
  Pause,
  Play,
  Radio,
  StepForward,
} from "lucide-react";
import { BroadcastEventOverlay } from "@/components/matches/broadcast-event-overlay";
import { ChatPanel } from "@/components/matches/chat-panel";
import { LeaderboardPanel } from "@/components/matches/leaderboard-panel";
import { PredictionsPanel } from "@/components/matches/predictions-panel";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMatchSocket, type BallMeta, type SocketStatus } from "@/hooks/use-match-socket";
import { readAuthSession, subscribeAuthSession } from "@/lib/auth-storage";
import { tabPanelVariants } from "@/lib/motion";
import {
  controlSimulator,
  fetchBallsSince,
  fetchMatchDetail,
} from "@/services/matches";
import { fetchChatMessages, fetchLeaderboard } from "@/services/social";
import type { BallEvent, MatchDetailResponse } from "@/types/match";
import type { ChatMessageItem, LeaderboardEntry } from "@/types/social";

type TabId = "commentary" | "scorecard" | "predictions" | "leaderboard" | "chat" | "ask";

const TABS: Array<{ id: TabId; label: string }> = [
  { id: "commentary", label: "Commentary" },
  { id: "scorecard", label: "Scorecard" },
  { id: "predictions", label: "Predictions" },
  { id: "leaderboard", label: "Leaderboard" },
  { id: "chat", label: "Fan Chat" },
  { id: "ask", label: "Ask AI" },
];

function bubbleClass(ball: BallEvent): string {
  if (ball.is_wicket) {
    return "border-danger/60 bg-danger text-danger-fg";
  }
  if (ball.batter_runs === 6) {
    return "border-highlight/60 bg-highlight text-highlight-fg";
  }
  if (ball.batter_runs === 4) {
    return "border-accent/60 bg-accent text-accent-fg";
  }
  if (!ball.is_legal) {
    return "border-highlight/40 bg-highlight/15 text-highlight";
  }
  if (ball.total_runs === 0) {
    return "border-border bg-elevated text-ink-muted";
  }
  return "border-border bg-surface text-ink";
}

function eventBannerText(ball: BallEvent | null): { text: string; tone: string } | null {
  if (!ball) return null;
  if (ball.is_wicket) {
    return { text: `WICKET! ${ball.batter_name}`, tone: "bg-danger text-danger-fg" };
  }
  if (ball.batter_runs === 6) {
    return { text: `MASSIVE SIX!`, tone: "bg-highlight text-highlight-fg" };
  }
  if (ball.batter_runs === 4) {
    return { text: `FOUR! BOUNDARY`, tone: "bg-accent text-accent-fg" };
  }
  return null;
}

function socketBadgeProps(status: SocketStatus): {
  label: string;
  variant: "live" | "highlight" | "wicket" | "neutral";
} {
  if (status === "live") return { label: "WS Live", variant: "live" };
  if (status === "reconnecting") return { label: "Reconnecting", variant: "highlight" };
  if (status === "offline") return { label: "WS Offline", variant: "wicket" };
  return { label: "Connecting", variant: "neutral" };
}

export function MatchCentre({ matchId }: { matchId: string }) {
  const session = React.useSyncExternalStore(
    subscribeAuthSession,
    readAuthSession,
    () => null
  );

  const [tab, setTab] = React.useState<TabId>("commentary");
  const [detail, setDetail] = React.useState<MatchDetailResponse | null>(null);
  const [balls, setBalls] = React.useState<BallEvent[]>([]);
  const [leaderboard, setLeaderboard] = React.useState<LeaderboardEntry[]>([]);
  const [chatMessages, setChatMessages] = React.useState<ChatMessageItem[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [simBusy, setSimBusy] = React.useState(false);
  const [simNotice, setSimNotice] = React.useState<string | null>(null);
  const [flashBall, setFlashBall] = React.useState<BallEvent | null>(null);

  const lastSeqRef = React.useRef(0);
  const flashTimerRef = React.useRef<number | null>(null);
  const mountedRef = React.useRef(true);
  const [initialLastSeq, setInitialLastSeq] = React.useState(0);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      if (flashTimerRef.current !== null) {
        window.clearTimeout(flashTimerRef.current);
      }
    };
  }, []);

  const triggerFlash = React.useCallback((ball: BallEvent) => {
    if (flashTimerRef.current !== null) {
      window.clearTimeout(flashTimerRef.current);
    }
    setFlashBall(ball);
    flashTimerRef.current = window.setTimeout(() => {
      if (mountedRef.current) setFlashBall(null);
      flashTimerRef.current = null;
    }, 2200);
  }, []);

  const loadSnapshot = React.useCallback(async () => {
    const [data, allBalls] = await Promise.all([
      fetchMatchDetail(matchId),
      fetchBallsSince(matchId, 0),
    ]);
    if (!mountedRef.current) return;
    setDetail(data);
    lastSeqRef.current = data.last_seq;
    setInitialLastSeq(data.last_seq);
    setBalls(allBalls.balls);
  }, [matchId]);

  const mergeIncomingBalls = React.useCallback(
    (incoming: BallEvent[], options?: { celebrate?: boolean }) => {
      if (incoming.length === 0) return;
      setBalls((prev) => {
        const seen = new Set(prev.map((b) => b.seq));
        const merged = [...prev];
        for (const nb of incoming) {
          if (!seen.has(nb.seq)) {
            seen.add(nb.seq);
            merged.push(nb);
          }
        }
        merged.sort((a, b) => a.seq - b.seq);
        return merged;
      });
      const newest = incoming[incoming.length - 1];
      lastSeqRef.current = Math.max(lastSeqRef.current, newest.seq);
      // Only fire FOUR/SIX/WICKET celebration on LIVE single events (never on replay bursts).
      if (options?.celebrate) {
        triggerFlash(newest);
      }
      // Refresh computed batting/bowling tables cleanly after delivery.
      void fetchMatchDetail(matchId)
        .then((fresh) => {
          if (mountedRef.current) setDetail(fresh);
        })
        .catch(() => undefined);
    },
    [matchId, triggerFlash]
  );

  const handleWsBall = React.useCallback(
    (ball: BallEvent, meta: BallMeta) =>
      mergeIncomingBalls([ball], { celebrate: !meta.isReplay }),
    [mergeIncomingBalls]
  );

  const handleGapRecovered = React.useCallback(
    (recovered: BallEvent[]) => mergeIncomingBalls(recovered, { celebrate: false }),
    [mergeIncomingBalls]
  );

  const handleChatMessage = React.useCallback((msg: ChatMessageItem) => {
    setChatMessages((prev) =>
      prev.some((existing) => existing.id === msg.id) ? prev : [...prev, msg]
    );
  }, []);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      fetchMatchDetail(matchId),
      fetchBallsSince(matchId, 0),
      fetchLeaderboard(matchId).catch(() => ({ match_id: matchId, leaderboard: [] })),
      fetchChatMessages(matchId).catch(() => ({ messages: [] })),
    ])
      .then(([data, allBalls, lbRes, chatRes]) => {
        if (!active) return;
        setDetail(data);
        lastSeqRef.current = data.last_seq;
        setInitialLastSeq(data.last_seq);
        setBalls(allBalls.balls);
        setLeaderboard(lbRes.leaderboard);
        setChatMessages(chatRes.messages);
        setError(null);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not load match.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [matchId]);

  // Live Django Channels WebSocket with zero-gap replay, leaderboard & chat events.
  const { status: wsStatus } = useMatchSocket({
    matchId,
    initialLastSeq,
    enabled: !loading && !error,
    onBall: handleWsBall,
    onGapRecovered: handleGapRecovered,
    onLeaderboard: setLeaderboard,
    onChatMessage: handleChatMessage,
  });

  // Safety fallback poll ONLY while WebSocket is offline.
  React.useEffect(() => {
    if (loading || error || wsStatus !== "offline") return;
    const id = window.setInterval(async () => {
      try {
        const res = await fetchBallsSince(matchId, lastSeqRef.current);
        if (res.balls.length > 0) mergeIncomingBalls(res.balls);
      } catch {
        // Keep displaying last verified state.
      }
    }, 3000);
    return () => window.clearInterval(id);
  }, [matchId, loading, error, wsStatus, mergeIncomingBalls]);

  const handleSimAction = async (action: "start" | "stop" | "step") => {
    if (!session?.token) return;
    setSimBusy(true);
    setSimNotice(null);
    try {
      const res = await controlSimulator(matchId, action, session.token);
      if (action === "step" && res.ball) {
        triggerFlash(res.ball);
        setSimNotice(`Bowled seq #${res.ball.seq}: ${res.ball.commentary}`);
      } else {
        setSimNotice(
          res.simulator_running
            ? "Simulator started (keep `manage.py run_simulator` running in backend)."
            : "Simulator paused."
        );
      }
      await loadSnapshot();
    } catch (err: unknown) {
      setSimNotice(err instanceof Error ? err.message : "Simulator action failed.");
    } finally {
      setSimBusy(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-10 sm:px-6 lg:px-8">
        <Skeleton className="h-56 w-full" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  if (error || !detail) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 px-4 py-12">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to Matches
        </Link>
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-5 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-bold">Could not load match &ldquo;{matchId}&rdquo;</p>
            <p className="mt-1 text-xs opacity-90">
              {error || "Match not found."} Run{" "}
              <code className="font-mono">manage.py seed_demo_match</code> in backend/.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const { match, current_stats } = detail;
  const inn = match.current_innings;
  const recent12 = balls.slice(-12);
  const newestFirst = [...balls].reverse();
  const banner = eventBannerText(flashBall);
  const isAdmin = session?.user.role === "ADMIN";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Top breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/matches"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          All Matches
        </Link>
        <div className="flex items-center gap-2.5">
          <Badge variant={socketBadgeProps(wsStatus).variant}>
            {socketBadgeProps(wsStatus).label}
          </Badge>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-muted">
            <Radio className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
            seq #{balls.length > 0 ? balls[balls.length - 1].seq : 0}
          </span>
        </div>
      </div>

      {/* PROMINENT SCOREBOARD HEADER */}
      <section className="relative overflow-hidden rounded-3xl border border-accent/25 bg-surface p-6 shadow-[var(--kb-card-shadow)] sm:p-8">
        <div className="kb-accent-shimmer-bar pointer-events-none absolute left-0 right-0 top-0 h-[2px]" />

        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border pb-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Badge
              variant={
                match.status === "LIVE"
                  ? "live"
                  : match.status === "PAUSED"
                    ? "highlight"
                    : "neutral"
              }
            >
              {match.status}
            </Badge>
            <span className="text-xs font-medium text-ink-secondary">
              {match.match_type} · {match.venue || "Stadium TBD"}
            </span>
          </div>

          <AnimatePresence>
            {banner && (
              <motion.span
                key={flashBall?.seq}
                initial={{ scale: 0.9, y: -4 }}
                animate={{ scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.95 }}
                className={`rounded-full px-3.5 py-1 text-xs font-extrabold uppercase tracking-wider ${banner.tone}`}
              >
                {banner.text}
              </motion.span>
            )}
          </AnimatePresence>
        </div>

        {/* Main Score Row */}
        <div className="mt-6 grid items-center gap-6 md:grid-cols-[1fr_auto_1fr]">
          {/* Team A / Batting */}
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-sm">
              {inn?.batting_team.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={inn.batting_team.logo_url}
                  alt={inn.batting_team.name}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="font-mono text-lg font-extrabold text-[#081525]">
                  {inn?.batting_team.short_name || match.team_a.short_name}
                </span>
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wider text-accent">
                Innings {inn?.innings_number ?? 1} · Batting
              </p>
              <h1 className="truncate text-xl font-extrabold text-ink sm:text-2xl">
                {inn?.batting_team.name ?? match.team_a.name}
              </h1>
            </div>
          </div>

          {/* Center Prominent Score */}
          <div className="text-left md:text-center">
            <motion.p
              key={`${inn?.wickets}-${inn?.legal_balls}`}
              initial={{ scale: 1.03 }}
              animate={{ scale: 1 }}
              transition={{ duration: 0.22 }}
              className="font-mono text-5xl font-extrabold tabular-nums tracking-tight text-ink sm:text-6xl"
            >
              <AnimatedCounter value={inn?.total_runs ?? 0} />
              <span className="text-accent">/</span>
              <AnimatedCounter value={inn?.wickets ?? 0} />
            </motion.p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 font-mono text-sm text-ink-secondary md:justify-center">
              <span>
                Overs: <strong className="text-ink">{inn?.overs ?? "0.0"}</strong>
              </span>
              <span>·</span>
              <span>
                CRR:{" "}
                <strong className="text-highlight">
                  {(inn?.crr ?? 0).toFixed(2)}
                </strong>
              </span>
            </div>
          </div>

          {/* Team B / Bowling */}
          <div className="flex items-center gap-4 md:justify-end md:text-right">
            <div className="min-w-0 md:order-1">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Bowling
              </p>
              <p className="truncate text-lg font-bold text-ink-secondary">
                {inn?.bowling_team.name ?? match.team_b.name}
              </p>
            </div>
            <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-sm md:order-2">
              {inn?.bowling_team.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={inn.bowling_team.logo_url}
                  alt={inn.bowling_team.name}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="font-mono text-base font-extrabold text-[#081525]">
                  {inn?.bowling_team.short_name || match.team_b.short_name}
                </span>
              )}
            </span>
          </div>
        </div>

        {/* CREX-style Recent Balls Bubble Strip */}
        <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-border pt-4">
          <span className="mr-1 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
            Recent
          </span>
          {recent12.length === 0 ? (
            <span className="text-xs text-ink-muted">
              No deliveries bowled yet.
            </span>
          ) : (
            recent12.map((b) => (
              <motion.span
                key={b.seq}
                initial={{ scale: 0.85 }}
                animate={{ scale: 1 }}
                title={`#${b.seq} Ov ${b.over_number}.${b.ball_in_over}: ${b.commentary}`}
                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-full border px-2 font-mono text-xs font-bold ${bubbleClass(
                  b
                )}`}
              >
                {b.label}
              </motion.span>
            ))
          )}
        </div>
      </section>

      {/* ADMIN SIMULATOR CONTROLS (Only shown for ADMIN role; RBAC enforced on backend) */}
      {isAdmin && (
        <Card className="flex flex-wrap items-center justify-between gap-4 border-highlight/35 bg-highlight/5 p-4">
          <div className="space-y-0.5">
            <p className="text-xs font-bold uppercase tracking-wider text-highlight">
              Admin Simulator Controls
            </p>
            <p className="text-xs text-ink-secondary">
              {simNotice ||
                `Status: ${match.simulator_running ? "Running" : "Stopped"} (backend checks DB flag every tick)`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={simBusy || match.simulator_running}
              onClick={() => handleSimAction("start")}
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Start
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={simBusy || !match.simulator_running}
              onClick={() => handleSimAction("stop")}
            >
              <Pause className="h-3.5 w-3.5" aria-hidden="true" />
              Stop
            </Button>
            <Button
              variant="highlight"
              size="sm"
              isLoading={simBusy}
              onClick={() => handleSimAction("step")}
            >
              <StepForward className="h-3.5 w-3.5" aria-hidden="true" />
              Bowl 1 Ball
            </Button>
          </div>
        </Card>
      )}

      {/* ACCESSIBLE TABS */}
      <div
        role="tablist"
        aria-label="Match centre sections"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-border bg-surface p-1.5"
      >
        {TABS.map((item) => {
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(item.id)}
              className={`shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-sm ${
                active
                  ? "bg-accent text-accent-fg"
                  : "text-ink-secondary hover:bg-elevated hover:text-ink"
              }`}
            >
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB PANELS (with subtle broadcast tab transitions) */}
      <AnimatePresence mode="wait">
      <motion.div
        key={tab}
        variants={tabPanelVariants}
        initial="initial"
        animate="animate"
        exit="exit"
      >
      {tab === "commentary" && (
        <section className="space-y-3" aria-live="polite">
          {newestFirst.length === 0 ? (
            <Card className="py-12 text-center text-sm text-ink-secondary">
              Waiting for the first delivery. An admin can click{" "}
              <strong className="text-ink">Bowl 1 Ball</strong> or run{" "}
              <code className="font-mono text-accent">
                manage.py run_simulator --match-id={match.id} --auto-start
              </code>
              .
            </Card>
          ) : (
            newestFirst.map((b) => (
              <motion.div
                key={b.seq}
                initial={{ y: -6 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.18 }}
              >
                <Card className="flex items-start gap-4 p-4">
                  <span
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-extrabold ${bubbleClass(
                      b
                    )}`}
                  >
                    {b.label}
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono font-bold text-ink">
                        Ov {b.over_number}.{b.ball_in_over}
                      </span>
                      <span className="font-mono text-ink-muted">#{b.seq}</span>
                      <Badge variant={b.commentary_status === "AI" ? "highlight" : "neutral"}>
                        {b.commentary_status}
                      </Badge>
                    </div>
                    <p className="text-sm leading-relaxed text-ink">
                      {b.commentary}
                    </p>
                    <p className="text-xs text-ink-muted">
                      {b.bowler_name} to {b.batter_name} · Total {b.total_runs} run
                      {b.total_runs === 1 ? "" : "s"}
                    </p>
                  </div>
                </Card>
              </motion.div>
            ))
          )}
        </section>
      )}

      {tab === "scorecard" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden p-0">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-accent">
                Batting Summary
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-elevated/60 text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-5 py-2.5">Batter</th>
                    <th className="px-3 py-2.5 text-right">R</th>
                    <th className="px-3 py-2.5 text-right">B</th>
                    <th className="px-3 py-2.5 text-right">4s</th>
                    <th className="px-3 py-2.5 text-right">6s</th>
                    <th className="px-5 py-2.5 text-right">SR</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {current_stats.batting.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-xs text-ink-muted">
                        No batting records yet.
                      </td>
                    </tr>
                  ) : (
                    current_stats.batting.map((row) => (
                      <tr key={row.name}>
                        <td className="px-5 py-3">
                          <p className="font-semibold text-ink">{row.name}</p>
                          <p className="text-[11px] text-ink-muted">
                            {row.out ? `out (${row.dismissal})` : "not out"}
                          </p>
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-bold text-ink">
                          {row.runs}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-ink-secondary">
                          {row.balls}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-ink-secondary">
                          {row.fours}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-ink-secondary">
                          {row.sixes}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-highlight">
                          {row.strike_rate.toFixed(1)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>

          <Card className="overflow-hidden p-0">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-highlight">
                Bowling Summary
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-border bg-elevated/60 text-[11px] uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-5 py-2.5">Bowler</th>
                    <th className="px-3 py-2.5 text-right">O</th>
                    <th className="px-3 py-2.5 text-right">R</th>
                    <th className="px-3 py-2.5 text-right">W</th>
                    <th className="px-5 py-2.5 text-right">Econ</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {current_stats.bowling.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-xs text-ink-muted">
                        No bowling records yet.
                      </td>
                    </tr>
                  ) : (
                    current_stats.bowling.map((row) => (
                      <tr key={row.name}>
                        <td className="px-5 py-3 font-semibold text-ink">
                          {row.name}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-ink-secondary">
                          {row.overs}
                        </td>
                        <td className="px-3 py-3 text-right font-mono text-ink-secondary">
                          {row.runs}
                        </td>
                        <td className="px-3 py-3 text-right font-mono font-bold text-danger">
                          {row.wickets}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-accent">
                          {row.economy.toFixed(2)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === "predictions" && (
        <PredictionsPanel
          matchId={match.id}
          token={session?.token ?? null}
          lastSeq={balls.length > 0 ? balls[balls.length - 1].seq : 0}
        />
      )}

      {tab === "leaderboard" && (
        <LeaderboardPanel
          entries={leaderboard}
          currentUserId={session?.user.id}
        />
      )}

      {tab === "chat" && (
        <ChatPanel
          matchId={match.id}
          messages={chatMessages}
          token={session?.token ?? null}
          onMessageAccepted={handleChatMessage}
        />
      )}

      {tab === "ask" && (
        <Card className="flex flex-col items-center gap-2 py-12 text-center">
          <Bot className="h-8 w-8 text-accent" aria-hidden="true" />
          <p className="text-base font-bold text-ink">Ask the Match AI</p>
          <p className="max-w-md text-xs text-ink-secondary">
            Gemini Q&amp;A grounded strictly in PostgreSQL match state connects in{" "}
            <strong>Stage 12</strong>.
          </p>
          <Badge variant="highlight" className="mt-1">
            <AppIcon name="sparkles" size="xs" />
            Non-Blocking AI Architecture
          </Badge>
        </Card>
      )}
      </motion.div>
      </AnimatePresence>

      {/* Non-blocking live FOUR / SIX / WICKET celebration overlay (suppressed on replay) */}
      <BroadcastEventOverlay ball={flashBall} />
    </div>
  );
}
