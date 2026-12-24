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

type FilterTab = "all" | "LIVE" | "COMPLETED" | "UPCOMING";

function MatchCard({ match }: { match: MatchSummary }) {
  const scores = match.innings_scores?.length
    ? match.innings_scores
    : match.current_innings
      ? [match.current_innings]
      : [];
  const isLive = match.status === "LIVE";
  const isCompleted = match.status === "COMPLETED";

  return (
    <Link href={`/matches/${match.id}`} className="group">
      <Card
        variant="interactive"
        className="kb-card-elevate flex h-full flex-col gap-4 p-5"
      >
        <div className="flex items-center justify-between gap-2">
          <Badge
            variant={
              isLive
                ? "live"
                : isCompleted
                  ? "highlight"
                  : match.status === "PAUSED"
                    ? "accent"
                    : "neutral"
            }
          >
            {isCompleted ? "RESULT" : match.status}
          </Badge>
          <span className="font-mono text-[11px] text-ink-muted">
            {match.match_type} · {match.overs_limit} ov
          </span>
        </div>

        {/* Both teams with BOTH innings scores when available */}
        <div className="space-y-3">
          {[match.team_a, match.team_b].map((team) => {
            const teamInn = scores.find((i) => i.batting_team.id === team.id);
            return (
              <div
                key={team.id}
                className="flex items-center justify-between gap-3"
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
                  <span className="truncate text-sm font-bold text-ink group-hover:text-accent">
                    {team.name}
                  </span>
                </div>
                {teamInn ? (
                  <span className="shrink-0 font-mono text-sm font-extrabold text-ink">
                    {teamInn.total_runs}/{teamInn.wickets}{" "}
                    <span className="text-xs font-medium text-ink-muted">
                      ({teamInn.overs})
                    </span>
                  </span>
                ) : (
                  <span className="shrink-0 font-mono text-xs text-ink-muted">
                    —
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* Winner / Chase Target Banner */}
        {match.result_summary && (
          <p
            className={`rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
              isCompleted
                ? "border-highlight/30 bg-highlight/10 text-highlight"
                : "border-accent/30 bg-accent/10 text-accent"
            }`}
          >
            {match.result_summary}
          </p>
        )}

        <div className="mt-auto flex items-center justify-between border-t border-border pt-3 text-xs text-ink-secondary">
          <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
            <AppIcon name="stadium" size="xs" tone="accent" />
            <span className="truncate">{match.venue || "TBD"}</span>
          </span>
          <AppIcon
            name="arrowRight"
            size="xs"
            tone="accent"
            className="transition-transform group-hover:translate-x-1"
          />
        </div>
      </Card>
    </Link>
  );
}

export function MatchesHub() {
  const [matches, setMatches] = React.useState<MatchSummary[]>([]);
  const [filter, setFilter] = React.useState<FilterTab>("all");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    fetchMatches()
      .then((res) => {
        if (active) setMatches(res.matches);
      })
      .catch((err: unknown) => {
        if (active) {
          setError(
            err instanceof Error ? err.message : "Could not load matches."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const liveMatches = matches.filter(
    (m) => m.status === "LIVE" || m.status === "PAUSED"
  );
  const pastMatches = matches.filter((m) => m.status === "COMPLETED");
  const upcomingMatches = matches.filter((m) => m.status === "UPCOMING");

  const tabs: Array<{ id: FilterTab; label: string; count: number }> = [
    { id: "all", label: "All Fixtures", count: matches.length },
    { id: "LIVE", label: "Live", count: liveMatches.length },
    { id: "COMPLETED", label: "Past Results", count: pastMatches.length },
    { id: "UPCOMING", label: "Upcoming", count: upcomingMatches.length },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Full Round-Robin Schedule · 5 Clubs · 10 Matchups
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Match Centre Hub
          </h1>
          <p className="max-w-xl text-sm text-ink-secondary">
            Watch the live demo stream, review completed two-innings results with full scorecards, and explore every remaining team combination.
          </p>
        </div>

        <Link href="/matches/demo">
          <Button variant="primary" size="sm" shimmer>
            <AppIcon name="live" size="xs" />
            Open Demo Match
          </Button>
        </Link>
      </div>

      {/* Filter Tabs */}
      {!loading && !error && matches.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tabs.map((t) => {
            const active = filter === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? "border-accent bg-accent text-accent-fg"
                    : "border-border bg-surface text-ink-secondary hover:border-accent/40 hover:text-ink"
                }`}
              >
                {t.label}{" "}
                <span className="ml-1 font-mono opacity-80">({t.count})</span>
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
          <div>
            <p className="font-semibold">Unable to load matches</p>
            <p className="mt-0.5 text-xs opacity-90">
              {error} — run{" "}
              <code className="font-mono">manage.py seed_demo_match</code> and
              ensure Django is running.
            </p>
          </div>
        </div>
      )}

      {loading && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-52 w-full" />
          ))}
        </div>
      )}

      {!loading && !error && matches.length === 0 && (
        <Card className="py-14 text-center text-sm text-ink-secondary">
          No matches found yet. Run{" "}
          <code className="font-mono text-accent">manage.py seed_demo_match</code>{" "}
          to initialize the schedule.
        </Card>
      )}

      {!loading && !error && matches.length > 0 && (
        <div className="space-y-10">
          {(filter === "all" || filter === "LIVE") && liveMatches.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <AppIcon name="live" size="sm" tone="accent" pulse />
                <h2 className="text-lg font-extrabold text-ink">
                  Live Now ({liveMatches.length})
                </h2>
              </div>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {liveMatches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </section>
          )}

          {(filter === "all" || filter === "COMPLETED") && pastMatches.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <AppIcon name="trophy" size="sm" tone="highlight" />
                <h2 className="text-lg font-extrabold text-ink">
                  Past Played Matches &amp; Results ({pastMatches.length})
                </h2>
              </div>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {pastMatches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </section>
          )}

          {(filter === "all" || filter === "UPCOMING") && upcomingMatches.length > 0 && (
            <section className="space-y-4">
              <div className="flex items-center gap-2">
                <AppIcon name="schedule" size="sm" tone="secondary" />
                <h2 className="text-lg font-extrabold text-ink">
                  Remaining Team Combinations / Upcoming ({upcomingMatches.length})
                </h2>
              </div>
              <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {upcomingMatches.map((m) => (
                  <MatchCard key={m.id} match={m} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
