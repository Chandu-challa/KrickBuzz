"use client";

import * as React from "react";
import Link from "next/link";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { readAuthSession, subscribeAuthSession } from "@/lib/auth-storage";
import { checkBackendHealth } from "@/services/api";
import { fetchPlayers, fetchTeams, syncDirectory } from "@/services/directory";
import { controlSimulator, fetchMatchDetail, fetchMatches } from "@/services/matches";
import type { MatchSummary } from "@/types/match";

export function AdminDashboard() {
  const session = React.useSyncExternalStore(
    subscribeAuthSession,
    readAuthSession,
    () => null
  );

  const [loading, setLoading] = React.useState(true);
  const [health, setHealth] = React.useState<"ok" | "error" | "checking">("checking");
  const [matches, setMatches] = React.useState<MatchSummary[]>([]);
  const [teamsCount, setTeamsCount] = React.useState(0);
  const [playersCount, setPlayersCount] = React.useState(0);
  const [demoLastSeq, setDemoLastSeq] = React.useState(0);
  const [simBusyId, setSimBusyId] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<{ tone: "accent" | "danger" | "highlight"; text: string } | null>(null);
  const [syncBusy, setSyncBusy] = React.useState(false);
  const [syncPlayers, setSyncPlayers] = React.useState(false);

  const loadDashboard = React.useCallback(async () => {
    setLoading(true);
    try {
      const [healthRes, matchRes, teamsRes, playersRes, demoRes] = await Promise.allSettled([
        checkBackendHealth(),
        fetchMatches(),
        fetchTeams({ page: 1, page_size: 1 }),
        fetchPlayers({ page: 1, page_size: 1 }),
        fetchMatchDetail("demo"),
      ]);

      setHealth(
        healthRes.status === "fulfilled" && healthRes.value.status === "ok"
          ? "ok"
          : "error"
      );
      if (matchRes.status === "fulfilled") setMatches(matchRes.value.matches);
      if (teamsRes.status === "fulfilled") setTeamsCount(teamsRes.value.count);
      if (playersRes.status === "fulfilled") setPlayersCount(playersRes.value.count);
      if (demoRes.status === "fulfilled") setDemoLastSeq(demoRes.value.last_seq);
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    if (session?.user.role !== "ADMIN") return;
    let active = true;
    Promise.allSettled([
      checkBackendHealth(),
      fetchMatches(),
      fetchTeams({ page: 1, page_size: 1 }),
      fetchPlayers({ page: 1, page_size: 1 }),
      fetchMatchDetail("demo"),
    ])
      .then(([healthRes, matchRes, teamsRes, playersRes, demoRes]) => {
        if (!active) return;
        setHealth(
          healthRes.status === "fulfilled" && healthRes.value.status === "ok"
            ? "ok"
            : "error"
        );
        if (matchRes.status === "fulfilled") setMatches(matchRes.value.matches);
        if (teamsRes.status === "fulfilled") setTeamsCount(teamsRes.value.count);
        if (playersRes.status === "fulfilled") setPlayersCount(playersRes.value.count);
        if (demoRes.status === "fulfilled") setDemoLastSeq(demoRes.value.last_seq);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [session?.user.role]);

  const handleSimAction = async (
    matchId: string,
    action: "start" | "stop" | "step"
  ) => {
    if (!session?.token) return;
    setSimBusyId(`${matchId}:${action}`);
    setNotice(null);
    try {
      const res = await controlSimulator(matchId, action, session.token);
      setNotice({
        tone: "accent",
        text:
          action === "step" && res.ball
            ? `Match "${matchId}": bowled seq #${res.ball.seq} (${res.ball.label}) — ${res.ball.commentary}`
            : `Match "${matchId}": simulator ${res.simulator_running ? "started" : "paused"}.`,
      });
      await loadDashboard();
    } catch (err: unknown) {
      setNotice({
        tone: "danger",
        text: err instanceof Error ? err.message : "Simulator action failed.",
      });
    } finally {
      setSimBusyId(null);
    }
  };

  const handleSync = async () => {
    if (!session?.token) return;
    setSyncBusy(true);
    setNotice(null);
    try {
      const res = await syncDirectory(
        { teams_offset: 0, players_offset: 0, sync_players: syncPlayers },
        session.token
      );
      setNotice({
        tone: "accent",
        text: `Directory sync complete: ${res.teams_created ?? 0} teams created, ${res.teams_updated ?? 0} updated, ${res.players_created ?? 0} players created.`,
      });
      await loadDashboard();
    } catch (err: unknown) {
      setNotice({
        tone: "highlight",
        text:
          err instanceof Error
            ? err.message
            : "External directory sync failed (check CRICKET_API_KEY in backend/.env).",
      });
    } finally {
      setSyncBusy(false);
    }
  };

  if (!session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <AppIcon name="lock" size="xl" tone="highlight" />
          <h1 className="text-xl font-extrabold text-ink">Admin Sign-In Required</h1>
          <p className="text-sm text-ink-secondary">
            Sign in with an administrator account to manage the match simulator, directory sync, and system health. All operations are strictly verified on the Django backend.
          </p>
          <Link href="/login" className="mt-2">
            <Button variant="primary">
              <AppIcon name="user" size="xs" />
              Sign In
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  if (session.user.role !== "ADMIN") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Card className="flex flex-col items-center gap-3 border-danger/40 bg-danger/5 p-10 text-center">
          <AppIcon name="shieldCheck" size="xl" tone="danger" />
          <h1 className="text-xl font-extrabold text-ink">Access Restricted</h1>
          <p className="text-sm text-ink-secondary">
            Your account ({session.user.email}) has role <strong>{session.user.role}</strong>. Administrator privileges are required for this console and enforced server-side via SimpleJWT + DRF permissions.
          </p>
          <Link href="/matches/demo" className="mt-2">
            <Button variant="secondary">
              <AppIcon name="arrowLeft" size="xs" />
              Return to Live Match
            </Button>
          </Link>
        </Card>
      </div>
    );
  }

  const demoMatch = matches.find((m) => m.id === "demo");

  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Badge variant="highlight">
              <AppIcon name="dashboard" size="xs" />
              Admin Console
            </Badge>
            <Badge variant={health === "ok" ? "live" : "wicket"}>
              API {health === "ok" ? "Healthy" : health === "checking" ? "Checking" : "Error"}
            </Badge>
          </div>
          <h1 className="text-2xl font-extrabold text-ink sm:text-3xl">
            Operations &amp; Simulator Control
          </h1>
          <p className="text-sm text-ink-secondary">
            Backend-authorized controls for demo match simulation, external directory sync, and platform status.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={() => void loadDashboard()}>
          <AppIcon name="refresh" size="xs" spin={loading} />
          Refresh Status
        </Button>
      </div>

      {notice && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-2xl border p-4 text-xs sm:text-sm ${
            notice.tone === "accent"
              ? "border-accent/40 bg-accent/10 text-accent"
              : notice.tone === "highlight"
                ? "border-highlight/40 bg-highlight/10 text-highlight"
                : "border-danger/40 bg-danger/10 text-danger"
          }`}
        >
          <AppIcon
            name={
              notice.tone === "accent"
                ? "checkCircle"
                : notice.tone === "highlight"
                  ? "warning"
                  : "alertCircle"
            }
            size="sm"
            className="mt-0.5"
          />
          <span>{notice.text}</span>
        </div>
      )}

      {/* KPI Row */}
      {loading && matches.length === 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Card className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Matches
              </span>
              <AppIcon name="scoreboard" size="sm" tone="accent" />
            </div>
            <p className="font-mono text-3xl font-extrabold text-ink">
              <AnimatedCounter value={matches.length} />
            </p>
            <p className="text-xs text-ink-secondary">Demo + scheduled fixtures</p>
          </Card>

          <Card className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Teams / Players
              </span>
              <AppIcon name="teams" size="sm" tone="highlight" />
            </div>
            <p className="font-mono text-3xl font-extrabold text-ink">
              <AnimatedCounter value={teamsCount} />
              <span className="mx-1.5 text-ink-muted">/</span>
              <AnimatedCounter value={playersCount} />
            </p>
            <p className="text-xs text-ink-secondary">Persisted directory records</p>
          </Card>

          <Card className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Demo Last Seq
              </span>
              <AppIcon name="activity" size="sm" tone="accent" />
            </div>
            <p className="font-mono text-3xl font-extrabold text-ink">
              #<AnimatedCounter value={demoLastSeq} />
            </p>
            <p className="text-xs text-ink-secondary">Monotonic ball sequence cursor</p>
          </Card>

          <Card className="space-y-2 p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Demo Simulator
              </span>
              <AppIcon
                name="live"
                size="sm"
                tone={demoMatch?.simulator_running ? "accent" : "muted"}
                pulse={Boolean(demoMatch?.simulator_running)}
              />
            </div>
            <p className="font-mono text-2xl font-extrabold text-ink">
              {demoMatch?.simulator_running ? "RUNNING" : "PAUSED"}
            </p>
            <p className="text-xs text-ink-secondary">
              Worker polls DB flag each tick
            </p>
          </Card>
        </div>
      )}

      {/* Match Management & Simulator Controls */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-4">
          <div className="flex items-center gap-2">
            <AppIcon name="server" size="sm" tone="accent" />
            <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
              Match Simulator Controls
            </h2>
          </div>
          <span className="font-mono text-[11px] text-ink-muted">
            POST /api/matches/&#123;id&#125;/simulate
          </span>
        </div>

        <div className="divide-y divide-border">
          {matches.map((m) => (
            <div
              key={m.id}
              className="flex flex-wrap items-center justify-between gap-4 px-5 py-4"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <Link
                    href={`/matches/${m.id}`}
                    className="font-bold text-ink hover:text-accent"
                  >
                    {m.team_a.name} vs {m.team_b.name}
                  </Link>
                  <Badge variant={m.status === "LIVE" ? "live" : "neutral"}>
                    {m.status}
                  </Badge>
                  <Badge variant={m.simulator_running ? "accent" : "neutral"}>
                    {m.simulator_running ? "Sim ON" : "Sim OFF"}
                  </Badge>
                </div>
                <p className="font-mono text-xs text-ink-muted">
                  ID: {m.id} · {m.match_type} · {m.venue || "TBD"} · Score:{" "}
                  {m.current_innings
                    ? `${m.current_innings.total_runs}/${m.current_innings.wickets} (${m.current_innings.overs} ov)`
                    : "Not started"}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variant="primary"
                  size="sm"
                  disabled={simBusyId !== null || m.simulator_running}
                  isLoading={simBusyId === `${m.id}:start`}
                  onClick={() => void handleSimAction(m.id, "start")}
                >
                  <AppIcon name="play" size="xs" />
                  Start
                </Button>
                <Button
                  variant="danger"
                  size="sm"
                  disabled={simBusyId !== null || !m.simulator_running}
                  isLoading={simBusyId === `${m.id}:stop`}
                  onClick={() => void handleSimAction(m.id, "stop")}
                >
                  <AppIcon name="pause" size="xs" />
                  Stop
                </Button>
                <Button
                  variant="highlight"
                  size="sm"
                  disabled={simBusyId !== null}
                  isLoading={simBusyId === `${m.id}:step`}
                  onClick={() => void handleSimAction(m.id, "step")}
                >
                  <AppIcon name="step" size="xs" />
                  Bowl 1
                </Button>
              </div>
            </div>
          ))}
        </div>
      </Card>

      {/* External Directory Sync */}
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <AppIcon name="database" size="sm" tone="highlight" />
              <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
                External Cricket Directory Sync
              </h2>
            </div>
            <p className="text-xs text-ink-secondary">
              Pulls team/player records from CricketData.org (100 hits/day free tier) via Django only. API keys never reach browser code. If <code className="font-mono">CRICKET_API_KEY</code> is unset, the backend returns HTTP 503 cleanly.
            </p>
          </div>
          <Badge variant="neutral">ADMIN Only</Badge>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 border-t border-border pt-4">
          <label className="flex cursor-pointer items-center gap-2 text-xs text-ink-secondary">
            <input
              type="checkbox"
              checked={syncPlayers}
              onChange={(e) => setSyncPlayers(e.target.checked)}
              className="h-4 w-4 rounded border-border accent-[var(--kb-accent)]"
            />
            Also synchronize player pages (uses extra API quota)
          </label>
          <Button
            variant="secondary"
            size="sm"
            isLoading={syncBusy}
            onClick={() => void handleSync()}
          >
            <AppIcon name="refresh" size="xs" spin={syncBusy} />
            Run Directory Sync
          </Button>
        </div>
      </Card>
    </div>
  );
}
