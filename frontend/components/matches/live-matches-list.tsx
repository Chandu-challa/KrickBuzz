"use client";

import * as React from "react";
import Link from "next/link";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchMatches } from "@/services/matches";
import type { MatchSummary } from "@/types/match";

const POLL_INTERVAL_MS = 10000;

function LiveMatchCard({ match }: { match: MatchSummary }) {
  const scores = match.innings_scores?.length
    ? match.innings_scores
    : match.current_innings
      ? [match.current_innings]
      : [];
  const activeInn = match.current_innings;
  const isLive = match.status === "LIVE";

  return (
    <Link href={`/matches/${match.id}`} className="group block h-full">
      <Card
        variant="interactive"
        className="kb-card-elevate relative flex h-full flex-col gap-4 overflow-hidden border-accent/25 p-5 hover:border-accent/55"
      >
        <div className="kb-accent-shimmer-bar pointer-events-none absolute left-0 right-0 top-0 h-[1.5px]" />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Badge variant={isLive ? "live" : "highlight"}>
              {match.status}
            </Badge>
            {match.simulator_running && (
              <span className="inline-flex items-center gap-1 rounded-full border border-accent/35 bg-accent/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-accent">
                <span
                  className="kb-live-dot h-1.5 w-1.5 rounded-full bg-accent"
                  aria-hidden="true"
                />
                Auto-Live
              </span>
            )}
          </div>
          <span className="font-mono text-[11px] text-ink-muted">
            {match.match_type} · {match.overs_limit} ov
          </span>
        </div>

        {/* Both teams with live scores */}
        <div className="space-y-3">
          {[match.team_a, match.team_b].map((team) => {
            const teamInn = scores.find((i) => i.batting_team.id === team.id);
            const isBattingNow =
              activeInn !== null && activeInn.batting_team.id === team.id;

            return (
              <div
                key={team.id}
                className={`flex items-center justify-between gap-3 rounded-xl border px-3 py-2.5 ${
                  isBattingNow
                    ? "border-accent/30 bg-accent/5"
                    : "border-border/60 bg-elevated/35"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-1">
                    {team.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={team.logo_url}
                        alt={team.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="font-mono text-xs font-extrabold text-[#081525]">
                        {team.short_name || team.name.slice(0, 2)}
                      </span>
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink group-hover:text-accent">
                      {team.name}
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      {isBattingNow
                        ? "Batting now"
                        : teamInn
                          ? `Innings ${teamInn.innings_number}`
                          : "Yet to bat"}
                    </p>
                  </div>
                </div>

                {teamInn ? (
                  <div className="shrink-0 text-right">
                    <p className="font-mono text-base font-extrabold tabular-nums text-ink">
                      {teamInn.total_runs}/{teamInn.wickets}
                    </p>
                    <p className="font-mono text-[10.5px] text-ink-muted">
                      {teamInn.overs} ov
                      {isBattingNow ? ` · CRR ${teamInn.crr.toFixed(2)}` : ""}
                    </p>
                  </div>
                ) : (
                  <span className="shrink-0 font-mono text-xs text-ink-muted">
                    —
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {match.result_summary && (
          <p className="rounded-lg border border-highlight/30 bg-highlight/10 px-3 py-1.5 text-xs font-semibold text-highlight">
            {match.result_summary}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between gap-3 border-t border-border pt-3 text-xs">
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate text-ink-secondary">
            <AppIcon name="stadium" size="xs" tone="accent" />
            <span className="truncate">{match.venue || "TBD"}</span>
          </span>
          <span className="inline-flex shrink-0 items-center gap-1 font-bold text-accent">
            Watch Live Score
            <AppIcon
              name="arrowRight"
              size="xs"
              className="transition-transform group-hover:translate-x-1"
            />
          </span>
        </div>
      </Card>
    </Link>
  );
}

export function LiveMatchesList() {
  const [matches, setMatches] = React.useState<MatchSummary[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = React.useState<Date | null>(null);

  const loadLiveMatches = React.useCallback(async (isManual = false) => {
    if (isManual) setRefreshing(true);
    try {
      const res = await fetchMatches();
      const active = res.matches.filter(
        (m) => m.status === "LIVE" || m.status === "PAUSED"
      );
      setMatches(active);
      setError(null);
      setLastUpdated(new Date());
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : "Could not load live matches."
      );
    } finally {
      setLoading(false);
      if (isManual) setRefreshing(false);
    }
  }, []);

  React.useEffect(() => {
    let active = true;
    fetchMatches()
      .then((res) => {
        if (!active) return;
        setMatches(
          res.matches.filter(
            (m) => m.status === "LIVE" || m.status === "PAUSED"
          )
        );
        setError(null);
        setLastUpdated(new Date());
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Could not load live matches."
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    const intervalId = window.setInterval(() => {
      if (active) void loadLiveMatches(false);
    }, POLL_INTERVAL_MS);

    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [loadLiveMatches]);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-accent/30 bg-accent/10 px-3 py-1">
            <span
              className="kb-live-dot h-1.5 w-1.5 rounded-full bg-accent"
              aria-hidden="true"
            />
            <span className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              Real-Time Match Selection
            </span>
          </div>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Live Matches
          </h1>
          <p className="max-w-xl text-sm text-ink-secondary">
            Pick any match currently in progress to open its live scoreboard,
            ball-by-ball commentary, predictions, and fan chat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            isLoading={refreshing}
            onClick={() => void loadLiveMatches(true)}
          >
            <AppIcon name="refresh" size="xs" spin={refreshing} />
            Refresh
          </Button>
          <Link href="/matches">
            <Button variant="ghost" size="sm">
              <AppIcon name="scoreboard" size="xs" />
              All Fixtures &amp; Table
            </Button>
          </Link>
        </div>
      </div>

      {/* Live status strip */}
      {!loading && !error && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border bg-surface/75 px-4 py-3 text-xs">
          <div className="flex items-center gap-2 font-semibold text-ink">
            <AppIcon name="live" size="xs" tone="accent" pulse={matches.length > 0} />
            <span>
              {matches.length} {matches.length === 1 ? "match" : "matches"} live
              now
            </span>
          </div>
          <span className="font-mono text-[11px] text-ink-muted">
            Auto-refreshes every 10s
            {lastUpdated
              ? ` · Updated ${lastUpdated.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}`
              : ""}
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
          <div className="space-y-1">
            <p className="font-semibold">Unable to load live matches</p>
            <p className="text-xs opacity-90">{error}</p>
          </div>
        </div>
      )}

      {loading && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-64 w-full" />
          ))}
        </div>
      )}

      {!loading && !error && matches.length === 0 && (
        <Card className="flex flex-col items-center gap-4 px-6 py-16 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-elevated text-ink-muted">
            <AppIcon name="live" size="lg" />
          </span>
          <div className="max-w-md space-y-1">
            <h2 className="text-lg font-bold text-ink">
              No live matches right now
            </h2>
            <p className="text-sm text-ink-secondary">
              Check back when a match goes live, or browse past results,
              upcoming fixtures, and the tournament points table.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
            <Button
              variant="secondary"
              size="sm"
              isLoading={refreshing}
              onClick={() => void loadLiveMatches(true)}
            >
              <AppIcon name="refresh" size="xs" spin={refreshing} />
              Check Again
            </Button>
            <Link href="/matches">
              <Button variant="primary" size="sm">
                <AppIcon name="scoreboard" size="xs" />
                Browse All Matches
              </Button>
            </Link>
          </div>
        </Card>
      )}

      {!loading && !error && matches.length > 0 && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {matches.map((match) => (
            <LiveMatchCard key={match.id} match={match} />
          ))}
        </div>
      )}
    </div>
  );
}
