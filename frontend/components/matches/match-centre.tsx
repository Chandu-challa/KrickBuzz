"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { AskMatchPanel } from "@/components/matches/ask-match-panel";
import { BroadcastEventOverlay } from "@/components/matches/broadcast-event-overlay";
import { ChatPanel } from "@/components/matches/chat-panel";
import { LeaderboardPanel } from "@/components/matches/leaderboard-panel";
import { LiveBallTracker } from "@/components/matches/live-ball-tracker";
import { PredictionsPanel } from "@/components/matches/predictions-panel";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useMatchSocket, type BallMeta, type SocketStatus } from "@/hooks/use-match-socket";
import { readAuthSession, subscribeAuthSession } from "@/lib/auth-storage";
import { getDeliveryTelemetry } from "@/lib/delivery-telemetry";
import { tabPanelVariants } from "@/lib/motion";
import {
  controlSimulator,
  fetchBallsSince,
  fetchMatchDetail,
} from "@/services/matches";
import { fetchChatMessages, fetchLeaderboard } from "@/services/social";
import type { BallEvent, MatchDetailResponse } from "@/types/match";
import type {
  ChatMessageItem,
  CommentaryUpdateEvent,
  LeaderboardEntry,
} from "@/types/social";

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
  const [copiedLink, setCopiedLink] = React.useState(false);
  const [selectedInnings, setSelectedInnings] = React.useState<number | null>(null);
  const [commentaryInnings, setCommentaryInnings] = React.useState<number | "all">("all");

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
    const data = await fetchMatchDetail(matchId);
    if (!mountedRef.current) return;
    setDetail(data);
    lastSeqRef.current = data.last_seq;
    setInitialLastSeq(data.last_seq);
    setBalls(data.recent_balls ?? []);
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
        // Cap in-memory window so long-lived tabs stay fast.
        return merged.length > 200 ? merged.slice(-200) : merged;
      });
      const newest = incoming[incoming.length - 1];
      lastSeqRef.current = Math.max(lastSeqRef.current, newest.seq);

      // Instantly sync the big scoreboard counters from the live ball payload (zero lag!).
      setDetail((prev) => {
        if (!prev || !prev.match.current_innings) return prev;
        if (newest.innings !== prev.match.current_innings.innings_number) return prev;
        const updatedScore = {
          total_runs: newest.score.total_runs,
          wickets: newest.score.wickets,
          legal_balls: newest.score.legal_balls,
          overs: newest.score.overs,
          crr: newest.score.crr,
        };
        return {
          ...prev,
          last_seq: Math.max(prev.last_seq, newest.seq),
          innings: prev.innings.map((item) =>
            item.innings_number === newest.innings
              ? { ...item, ...updatedScore }
              : item
          ),
          match: {
            ...prev.match,
            status: "LIVE",
            current_innings: {
              ...prev.match.current_innings,
              ...updatedScore,
            },
          },
        };
      });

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
      // Also refresh leaderboard when an over completes (works even without Redis pubsub).
      if (newest.is_legal && newest.ball_in_over === 6) {
        void fetchLeaderboard(matchId)
          .then((lbRes) => {
            if (mountedRef.current) setLeaderboard(lbRes.leaderboard);
          })
          .catch(() => undefined);
      }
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

  const handleCommentaryUpdate = React.useCallback(
    (update: CommentaryUpdateEvent) => {
      setBalls((prev) =>
        prev.map((b) =>
          b.seq === update.seq
            ? {
                ...b,
                commentary: update.commentary,
                commentary_status: update.commentary_status,
              }
            : b
        )
      );
    },
    []
  );

  React.useEffect(() => {
    let active = true;
    Promise.all([
      fetchMatchDetail(matchId),
      fetchLeaderboard(matchId).catch(() => ({ match_id: matchId, leaderboard: [] })),
      fetchChatMessages(matchId).catch(() => ({ messages: [] })),
    ])
      .then(([data, lbRes, chatRes]) => {
        if (!active) return;
        setDetail(data);
        lastSeqRef.current = data.last_seq;
        setInitialLastSeq(data.last_seq);
        setBalls(data.recent_balls ?? []);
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
    onCommentary: handleCommentaryUpdate,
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
          <AppIcon name="arrowLeft" size="xs" />
          Back to Matches
        </Link>
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-5 text-sm text-danger"
        >
          <AppIcon name="alertCircle" size="md" className="mt-0.5" />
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

  const handleShareLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedLink(true);
      window.setTimeout(() => {
        if (mountedRef.current) setCopiedLink(false);
      }, 2000);
    } catch {
      // Clipboard may be blocked on insecure origins.
    }
  };

  const { match, current_stats } = detail;
  const inn = match.current_innings;
  const allInnings = detail.innings ?? [];
  const headerInnings = allInnings.slice(-2);
  const pairFirst = headerInnings.length >= 2 ? headerInnings[0] : null;
  const pairSecond = headerInnings.length >= 2 ? headerInnings[1] : null;
  const mainDisplayInnings =
    pairFirst && inn
      ? inn.innings_number === pairFirst.innings_number
        ? 1
        : 2
      : 1;

  // Derive live chase target, balls remaining, result, and RRR synchronously
  // from the active pair so WebSocket ticks never go out of sync by 1 ball.
  let liveResultSummary = match.result_summary ?? "";
  let liveRrr: number | null = typeof match.rrr === "number" ? match.rrr : null;
  if (pairFirst && pairSecond && pairFirst.is_completed) {
    if (pairSecond.is_completed) {
      if (pairSecond.total_runs > pairFirst.total_runs) {
        const wktsLeft = Math.max(1, 10 - pairSecond.wickets);
        liveResultSummary = `${pairSecond.batting_team.name} won by ${wktsLeft} wicket${wktsLeft !== 1 ? "s" : ""}`;
      } else if (pairFirst.total_runs > pairSecond.total_runs) {
        const margin = pairFirst.total_runs - pairSecond.total_runs;
        liveResultSummary = `${pairFirst.batting_team.name} won by ${margin} run${margin !== 1 ? "s" : ""}`;
      } else {
        liveResultSummary = "Match tied";
      }
      liveRrr = null;
    } else {
      const target = pairFirst.total_runs + 1;
      const runsNeeded = target - pairSecond.total_runs;
      const ballsLeft = Math.max(0, match.overs_limit * 6 - pairSecond.legal_balls);
      if (runsNeeded <= 0) {
        const wktsLeft = Math.max(1, 10 - pairSecond.wickets);
        liveResultSummary = `${pairSecond.batting_team.name} won by ${wktsLeft} wicket${wktsLeft !== 1 ? "s" : ""}`;
        liveRrr = 0;
      } else {
        const chasingShort =
          pairSecond.batting_team.short_name || pairSecond.batting_team.name;
        liveResultSummary = `Target ${target} · ${chasingShort} need ${runsNeeded} off ${ballsLeft} ball${ballsLeft !== 1 ? "s" : ""}`;
        liveRrr = ballsLeft > 0 ? Number(((runsNeeded * 6) / ballsLeft).toFixed(2)) : 0;
      }
    }
  }
  const activeInnNumber =
    selectedInnings !== null &&
    allInnings.some((i) => i.innings_number === selectedInnings)
      ? selectedInnings
      : inn?.innings_number ?? allInnings[allInnings.length - 1]?.innings_number ?? 1;
  const activeInnStats =
    detail.innings_stats?.[String(activeInnNumber)] ?? current_stats;
  const latestBall = balls.length > 0 ? balls[balls.length - 1] : null;
  const currentOverNum = inn ? Math.floor(inn.legal_balls / 6) + 1 : 1;
  const thisOverBalls = balls.filter(
    (b) =>
      inn &&
      b.innings === inn.innings_number &&
      b.over_number === currentOverNum
  );
  const thisOverRuns = thisOverBalls.reduce((sum, b) => sum + b.total_runs, 0);
  const activeBatters = current_stats.batting
    .filter((b) => !b.out)
    .slice(-2);
  const currentBowler =
    latestBall
      ? current_stats.bowling.find((bw) => bw.name === latestBall.bowler_name) ??
        current_stats.bowling[current_stats.bowling.length - 1]
      : current_stats.bowling[current_stats.bowling.length - 1];
  const projectedScore =
    inn && inn.legal_balls > 0
      ? Math.round(inn.crr * match.overs_limit)
      : null;

  // Derived strictly from persisted deliveries for selected scorecard innings.
  const currentInningsBalls = inn
    ? balls.filter((b) => b.innings === inn.innings_number)
    : [];
  const selectedInningsBalls = balls.filter(
    (b) => b.innings === activeInnNumber
  );
  const fallOfWickets = selectedInningsBalls
    .filter((b) => b.is_wicket)
    .map((b, idx) => ({
      seq: b.seq,
      wicketNum: idx + 1,
      score: `${b.score.total_runs}/${b.score.wickets}`,
      over: `${b.over_number}.${b.ball_in_over}`,
      batter: b.batter_name,
    }));
  const overRunsMap = new Map<number, { runs: number; wickets: number }>();
  for (const b of selectedInningsBalls) {
    const existing = overRunsMap.get(b.over_number) ?? { runs: 0, wickets: 0 };
    existing.runs += b.total_runs;
    if (b.is_wicket) existing.wickets += 1;
    overRunsMap.set(b.over_number, existing);
  }
  const overBreakdown = Array.from(overRunsMap.entries())
    .sort((a, b) => a[0] - b[0])
    .slice(-12);
  const maxOverRuns = Math.max(10, ...overBreakdown.map(([, d]) => d.runs));

  const recent12 = balls.slice(-12);
  const filteredCommentaryBalls =
    commentaryInnings === "all"
      ? balls
      : balls.filter((b) => b.innings === commentaryInnings);
  const newestFirst = [...filteredCommentaryBalls].reverse();
  const banner = eventBannerText(flashBall);
  const isAdmin = session?.user.role === "ADMIN";

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Top breadcrumb */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-4">
          <Link
            href="/matches/live"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent"
          >
            <AppIcon name="arrowLeft" size="xs" />
            Live Matches
          </Link>
          <span className="h-3.5 w-px bg-border" aria-hidden="true" />
          <Link
            href="/matches"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent"
          >
            <AppIcon name="scoreboard" size="xs" />
            All Matches
          </Link>
        </div>
        <div className="flex items-center gap-2.5">
          <Badge variant={socketBadgeProps(wsStatus).variant}>
            {socketBadgeProps(wsStatus).label}
          </Badge>
          <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-ink-muted">
            <AppIcon name="live" size="xs" tone="accent" />
            seq #{balls.length > 0 ? balls[balls.length - 1].seq : 0}
          </span>
          <button
            type="button"
            onClick={() => void handleShareLink()}
            aria-label="Copy match share link"
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border bg-surface px-2.5 py-1 text-[11px] font-semibold text-ink-secondary transition-colors hover:border-accent/50 hover:text-accent"
          >
            <AppIcon name={copiedLink ? "check" : "share"} size="xs" tone={copiedLink ? "accent" : "inherit"} />
            {copiedLink ? "Copied!" : "Share"}
          </button>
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
              {match.id === "demo"
                ? `T20 Match #${match.series_match_number ?? 1}`
                : match.match_type}{" "}
              · {match.venue || "Stadium TBD"}
            </span>
            {match.phase_label && match.status === "LIVE" && (
              <Badge variant={match.phase_label === "POWERPLAY" ? "highlight" : "accent"}>
                {match.phase_label}
              </Badge>
            )}
            {match.simulator_running && (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/35 bg-accent/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-accent">
                <span className="kb-live-dot h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                Auto-Live Streaming
              </span>
            )}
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
                {mainDisplayInnings === 1 ? "1st Innings" : "2nd Innings"} · Batting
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
              {typeof liveRrr === "number" && (
                <>
                  <span>·</span>
                  <span>
                    RRR:{" "}
                    <strong className="text-accent">
                      {liveRrr.toFixed(2)}
                    </strong>
                  </span>
                </>
              )}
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

        {/* Toss / Opening Decision Strip */}
        {match.toss_summary && (
          <div className="mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-highlight/25 bg-highlight/5 px-3.5 py-2 text-xs text-ink-secondary">
            <AppIcon name="award" size="xs" tone="highlight" />
            <span className="font-semibold text-highlight">Toss:</span>
            <span>{match.toss_summary}</span>
            {match.phase_label === "POWERPLAY" && (
              <span className="ml-auto rounded-md border border-accent/30 bg-accent/10 px-2 py-0.5 text-[10.5px] font-semibold text-accent">
                Fielding circle: max 2 outside
              </span>
            )}
          </div>
        )}

        {/* BOTH INNINGS SCORES SUMMARY + RESULT / TARGET BANNER */}
        {headerInnings.length >= 2 && (
          <div className="mt-4 space-y-2.5 border-t border-border/70 pt-4">
            <div className="grid gap-2.5 sm:grid-cols-2">
              {headerInnings.map((item, idx) => {
                const isActiveCard = item.innings_number === activeInnNumber;
                const displayInn = headerInnings.length >= 2 ? idx + 1 : 1;
                return (
                  <button
                    key={item.innings_number}
                    type="button"
                    onClick={() => {
                      setSelectedInnings(item.innings_number);
                      setTab("scorecard");
                    }}
                    className={`flex cursor-pointer items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors ${
                      isActiveCard
                        ? "border-accent/45 bg-accent/10"
                        : "border-border bg-elevated/40 hover:border-accent/30"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        {displayInn === 1 ? "1st Innings" : "2nd Innings"}{" "}
                        {item.is_completed ? "· Completed" : "· Live"}
                      </p>
                      <p className="truncate text-sm font-bold text-ink">
                        {item.batting_team.name}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-base font-extrabold text-ink">
                      {item.total_runs}/{item.wickets}{" "}
                      <span className="text-xs font-medium text-ink-muted">
                        ({item.overs})
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
            {liveResultSummary && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-center text-xs font-bold sm:text-sm ${
                  match.status === "COMPLETED"
                    ? "border-highlight/40 bg-highlight/10 text-highlight"
                    : "border-accent/35 bg-accent/10 text-accent"
                }`}
              >
                {liveResultSummary}
              </div>
            )}
          </div>
        )}

        {/* Full 360° Ground / Pitch Map / Wagon Wheel Tracker & Runs Display */}
        <LiveBallTracker ball={latestBall} recentBalls={currentInningsBalls} />

        {/* Daily Fan Live Crease Strip (Current Batters, Bowler & Projected Score) */}
        <div className="mt-4 grid gap-3 md:grid-cols-3">
          <div className="rounded-xl border border-border bg-elevated/45 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-accent">
              At the Crease
            </p>
            {activeBatters.length === 0 ? (
              <p className="mt-1 text-xs text-ink-muted">Awaiting batters</p>
            ) : (
              <div className="mt-1.5 space-y-1">
                {activeBatters.map((bat) => {
                  const onStrike = latestBall?.batter_name === bat.name;
                  return (
                    <div
                      key={bat.name}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="truncate font-semibold text-ink">
                        {bat.name}
                        {onStrike && <span className="ml-1 text-accent">*</span>}
                      </span>
                      <span className="shrink-0 font-mono text-ink-secondary">
                        <strong className="text-ink">{bat.runs}</strong> ({bat.balls}) · SR{" "}
                        {bat.strike_rate.toFixed(0)}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-border bg-elevated/45 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-highlight">
              Current Bowler
            </p>
            {currentBowler ? (
              <div className="mt-1.5 flex items-center justify-between gap-2 text-xs">
                <span className="truncate font-semibold text-ink">
                  {currentBowler.name}
                </span>
                <span className="shrink-0 font-mono text-ink-secondary">
                  {currentBowler.overs}-{currentBowler.runs}-
                  <strong className="text-danger">{currentBowler.wickets}</strong>{" "}
                  · Econ {currentBowler.economy.toFixed(1)}
                </span>
              </div>
            ) : (
              <p className="mt-1 text-xs text-ink-muted">Awaiting bowler</p>
            )}
            <p className="mt-1.5 text-[11px] text-ink-muted">
              This over ({currentOverNum}):{" "}
              <strong className="font-mono text-ink">{thisOverRuns}</strong> run
              {thisOverRuns === 1 ? "" : "s"}
            </p>
          </div>

          <div className="rounded-xl border border-border bg-elevated/45 p-3">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
              Match Pace
            </p>
            <div className="mt-1.5 flex items-baseline justify-between gap-2">
              <span className="text-xs text-ink-secondary">
                Projected ({match.overs_limit} ov)
              </span>
              <span className="font-mono text-lg font-extrabold text-highlight">
                {projectedScore !== null ? projectedScore : "—"}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Derived strictly at current run rate ({(inn?.crr ?? 0).toFixed(2)})
            </p>
          </div>
        </div>

        {/* CREX-style Recent Balls Bubble Strip + This Over */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-border pt-4">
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
              <AppIcon name="play" size="xs" />
              Start
            </Button>
            <Button
              variant="danger"
              size="sm"
              disabled={simBusy || !match.simulator_running}
              onClick={() => handleSimAction("stop")}
            >
              <AppIcon name="pause" size="xs" />
              Stop
            </Button>
            <Button
              variant="highlight"
              size="sm"
              isLoading={simBusy}
              onClick={() => handleSimAction("step")}
            >
              <AppIcon name="step" size="xs" />
              Bowl 1 Ball
            </Button>
          </div>
        </Card>
      )}

      {/* DESKTOP 2-COLUMN BROADCAST LAYOUT (Left: Tabs + Panels, Right: Sticky Live Pulse Rail) */}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
      <div className="min-w-0 space-y-5">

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
          {allInnings.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setCommentaryInnings("all")}
                className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold ${
                  commentaryInnings === "all"
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-border bg-surface text-ink-secondary hover:text-ink"
                }`}
              >
                All Innings
              </button>
              {allInnings.map((item) => (
                <button
                  key={item.innings_number}
                  type="button"
                  onClick={() => setCommentaryInnings(item.innings_number)}
                  className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-semibold ${
                    commentaryInnings === item.innings_number
                      ? "border-accent bg-accent text-accent-fg"
                      : "border-border bg-surface text-ink-secondary hover:text-ink"
                  }`}
                >
                  Inn {item.innings_number} · {item.batting_team.short_name || item.batting_team.name}
                </button>
              ))}
            </div>
          )}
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
            newestFirst.map((b) => {
              const tel = getDeliveryTelemetry(b);
              return (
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
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-mono font-bold text-ink">
                          Inn {b.innings} · Ov {b.over_number}.{b.ball_in_over}
                        </span>
                        <span className="font-mono text-ink-muted">#{b.seq}</span>
                        <Badge variant="highlight" className="px-2 py-0 text-[10px]">
                          {tel.speedKmh} km/h
                        </Badge>
                        <Badge variant="neutral" className="px-2 py-0 text-[10px]">
                          {tel.lengthLabel} · {tel.zoneName}
                        </Badge>
                        <Badge variant={b.commentary_status === "AI" ? "accent" : "neutral"} className="px-2 py-0 text-[10px]">
                          {b.commentary_status}
                        </Badge>
                      </div>
                      <p className="text-sm leading-relaxed text-ink">
                        {b.commentary}
                      </p>
                      <p className="text-xs text-ink-muted">
                        <strong className="text-ink-secondary">{tel.shotName}</strong> · {b.bowler_name} to {b.batter_name} · Total {b.total_runs} run
                        {b.total_runs === 1 ? "" : "s"}
                      </p>
                    </div>
                  </Card>
                </motion.div>
              );
            })
          )}
        </section>
      )}

      {tab === "scorecard" && (
        <div className="space-y-6">
          {allInnings.length > 1 && (
            <div className="flex flex-wrap items-center gap-2">
              {allInnings.map((item) => {
                const selected = item.innings_number === activeInnNumber;
                return (
                  <button
                    key={item.innings_number}
                    type="button"
                    onClick={() => setSelectedInnings(item.innings_number)}
                    className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
                      selected
                        ? "border-accent bg-accent text-accent-fg"
                        : "border-border bg-surface text-ink-secondary hover:border-accent/40 hover:text-ink"
                    }`}
                  >
                    Innings {item.innings_number}: {item.batting_team.name}{" "}
                    <span className="ml-1 font-mono">
                      {item.total_runs}/{item.wickets} ({item.overs})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="grid gap-6 lg:grid-cols-2">
          <Card className="overflow-hidden p-0">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="text-sm font-bold uppercase tracking-wider text-accent">
                Batting Summary (Innings {activeInnNumber})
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
                  {activeInnStats.batting.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-8 text-center text-xs text-ink-muted">
                        No batting records yet.
                      </td>
                    </tr>
                  ) : (
                    activeInnStats.batting.map((row) => (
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
                Bowling Summary (Innings {activeInnNumber})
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
                  {activeInnStats.bowling.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="px-5 py-8 text-center text-xs text-ink-muted">
                        No bowling records yet.
                      </td>
                    </tr>
                  ) : (
                    activeInnStats.bowling.map((row) => (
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

          {/* Fall of Wickets */}
          <Card className="space-y-3 p-5">
            <h2 className="text-sm font-bold uppercase tracking-wider text-danger">
              Fall of Wickets
            </h2>
            {fallOfWickets.length === 0 ? (
              <p className="text-xs text-ink-muted">No wickets have fallen yet in this innings.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {fallOfWickets.map((fow) => (
                  <span
                    key={fow.seq}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-danger/30 bg-danger/10 px-3 py-1.5 text-xs"
                  >
                    <strong className="font-mono text-danger">{fow.score}</strong>
                    <span className="text-ink">{fow.batter}</span>
                    <span className="font-mono text-[11px] text-ink-muted">({fow.over})</span>
                  </span>
                ))}
              </div>
            )}
          </Card>

          {/* Over-by-Over Runs Breakdown (derived strictly from DB balls) */}
          <Card className="space-y-4 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-bold uppercase tracking-wider text-accent">
                Over-by-Over Runs
              </h2>
              <span className="text-[11px] text-ink-muted">
                Latest {overBreakdown.length} over{overBreakdown.length === 1 ? "" : "s"} · Gold = 12+ runs · Red dot = Wicket
              </span>
            </div>
            {overBreakdown.length === 0 ? (
              <p className="text-xs text-ink-muted">No overs recorded yet.</p>
            ) : (
              <div className="flex h-36 items-end gap-2 overflow-x-auto pt-4">
                {overBreakdown.map(([ov, data]) => {
                  const pct = Math.max(8, Math.round((data.runs / maxOverRuns) * 100));
                  const barColor =
                    data.wickets > 0
                      ? "bg-danger/85"
                      : data.runs >= 12
                        ? "bg-highlight"
                        : "bg-accent";
                  return (
                    <div key={ov} className="flex min-w-[34px] flex-1 flex-col items-center gap-1.5">
                      <span className="font-mono text-[11px] font-bold text-ink">
                        {data.runs}
                      </span>
                      <div className="flex h-24 w-full items-end justify-center rounded-lg bg-elevated/50 px-1">
                        <div
                          className={`relative w-full rounded-t-md transition-all duration-300 ${barColor}`}
                          style={{ height: `${pct}%` }}
                          title={`Over ${ov}: ${data.runs} runs, ${data.wickets} wicket(s)`}
                        >
                          {data.wickets > 0 && (
                            <span
                              className="absolute -top-2 left-1/2 h-2 w-2 -translate-x-1/2 rounded-full bg-danger ring-2 ring-surface"
                              aria-label={`${data.wickets} wicket`}
                            />
                          )}
                        </div>
                      </div>
                      <span className="font-mono text-[10px] text-ink-muted">
                        O{ov}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>
        </div>
      )}

      {tab === "predictions" && (
        <PredictionsPanel
          matchId={match.id}
          token={session?.token ?? null}
          lastSeq={balls.length > 0 ? balls[balls.length - 1].seq : 0}
          currentOverNumber={currentOverNum}
          currentOverRuns={thisOverRuns}
          currentOverLegalBalls={inn ? inn.legal_balls % 6 : 0}
          userRank={
            session
              ? leaderboard.find((e) => e.user_id === session.user.id)?.rank ?? null
              : null
          }
          userPoints={
            session
              ? leaderboard.find((e) => e.user_id === session.user.id)?.points ?? null
              : null
          }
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

      {tab === "ask" && <AskMatchPanel matchId={match.id} />}
      </motion.div>
      </AnimatePresence>

      </div>

      {/* RIGHT STICKY LIVE PULSE SIDEBAR (Desktop) */}
      <aside aria-label="Live match pulse" className="space-y-4 lg:sticky lg:top-24">
        {/* Mini Live Leaderboard Top 3 */}
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-highlight">
              <AppIcon name="trophy" size="xs" />
              Top Predictors
            </span>
            <button
              type="button"
              onClick={() => setTab("leaderboard")}
              className="cursor-pointer text-[11px] font-semibold text-accent hover:underline"
            >
              View all
            </button>
          </div>
          {leaderboard.length === 0 ? (
            <p className="text-xs text-ink-muted">
              No scores yet — predict the next over to claim #1!
            </p>
          ) : (
            <div className="space-y-2">
              {leaderboard.slice(0, 3).map((entry) => (
                <div
                  key={entry.user_id}
                  className="flex items-center justify-between rounded-xl border border-border bg-elevated/45 px-3 py-2 text-xs"
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <span className="font-mono font-extrabold text-highlight">
                      #{entry.rank}
                    </span>
                    <span className="truncate font-semibold text-ink">
                      {entry.name}
                    </span>
                  </span>
                  <span className="shrink-0 font-mono font-extrabold text-accent">
                    {entry.points} pts
                  </span>
                </div>
              ))}
            </div>
          )}
          <Button
            variant="highlight"
            size="sm"
            className="w-full"
            onClick={() => setTab("predictions")}
          >
            <AppIcon name="predict" size="xs" />
            Predict Next Over
          </Button>
        </Card>

        {/* Quick Fan Chat Card */}
        <Card className="space-y-3 p-4">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
              <AppIcon name="chat" size="xs" />
              Fan Chat
            </span>
            <Badge variant="neutral" className="px-2 py-0 text-[10px]">
              {chatMessages.length} msgs
            </Badge>
          </div>
          {chatMessages.length === 0 ? (
            <p className="text-xs text-ink-muted">
              Join live fans with AI moderation &amp; 5/10s rate limit.
            </p>
          ) : (
            <div className="space-y-1.5">
              {chatMessages.slice(-2).map((msg) => (
                <div
                  key={`side-${msg.id}`}
                  className="rounded-lg border border-border bg-elevated/40 px-2.5 py-1.5 text-xs"
                >
                  <span className="font-bold text-ink">{msg.user_name}: </span>
                  <span className="text-ink-secondary">{msg.text}</span>
                </div>
              ))}
            </div>
          )}
          <Button
            variant="secondary"
            size="sm"
            className="w-full"
            onClick={() => setTab("chat")}
          >
            <AppIcon name="send" size="xs" />
            Open Fan Chat
          </Button>
        </Card>

        {/* Quick Grounded AI Card */}
        <Card className="space-y-2.5 border-accent/30 bg-accent/5 p-4">
          <div className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-accent">
            <AppIcon name="sparkles" size="xs" />
            Ask the Match AI
          </div>
          <p className="text-xs leading-relaxed text-ink-secondary">
            Get instant factual answers grounded strictly in live match data — never invented stats.
          </p>
          <Button
            variant="primary"
            size="sm"
            className="w-full"
            onClick={() => setTab("ask")}
          >
            <AppIcon name="bot" size="xs" />
            Ask a Question
          </Button>
        </Card>

        {/* Stream Health Micro-Card */}
        <div className="flex items-center justify-between rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[11px]">
          <span className="inline-flex items-center gap-1.5 text-ink-secondary">
            <AppIcon name="activity" size="xs" tone="accent" />
            Stream Status
          </span>
          <span className="font-mono font-bold text-accent">
            {socketBadgeProps(wsStatus).label} · #{balls.length > 0 ? balls[balls.length - 1].seq : 0}
          </span>
        </div>
      </aside>
      </div>

      {/* Non-blocking live FOUR / SIX / WICKET celebration overlay (suppressed on replay) */}
      <BroadcastEventOverlay ball={flashBall} />
    </div>
  );
}
