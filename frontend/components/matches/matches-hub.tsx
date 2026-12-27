"use client";

import * as React from "react";
import Link from "next/link";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchMatches, fetchTournamentStandings } from "@/services/matches";
import type {
  MatchSummary,
  PlayoffFixture,
  StandingRow,
  TournamentMeta,
  TournamentRecords,
} from "@/types/match";

type FilterTab = "all" | "LIVE" | "COMPLETED" | "UPCOMING" | "POINTS";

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
  const [standings, setStandings] = React.useState<StandingRow[]>([]);
  const [playoffs, setPlayoffs] = React.useState<PlayoffFixture[]>([]);
  const [meta, setMeta] = React.useState<TournamentMeta | null>(null);
  const [records, setRecords] = React.useState<TournamentRecords | null>(null);
  const [filter, setFilter] = React.useState<FilterTab>("all");
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    Promise.all([
      fetchMatches(),
      fetchTournamentStandings().catch(() => null),
    ])
      .then(([res, stRes]) => {
        if (!active) return;
        setMatches(res.matches);
        if (stRes) {
          setStandings(stRes.standings);
          setPlayoffs(stRes.playoffs ?? []);
          setMeta(stRes.tournament_meta ?? null);
          setRecords(stRes.records);
        }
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
    { id: "POINTS", label: "Points Table", count: standings.length },
    { id: "LIVE", label: "Live", count: liveMatches.length },
    { id: "COMPLETED", label: "Past Results", count: pastMatches.length },
    { id: "UPCOMING", label: "Upcoming", count: upcomingMatches.length },
  ];

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            IPL-Style T20 League · {meta ? `${meta.teams_count} Clubs × 11 XI (${meta.players_total}) · ${meta.league_matches} League + ${meta.playoff_matches} Playoffs` : "5 Clubs · 55 Players · Double Round-Robin"}
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Tournament &amp; Match Centre
          </h1>
          <p className="max-w-xl text-sm text-ink-secondary">
            Double round-robin league (8 matches per team), live Points Table with NRR, Top-4 Playoff Bracket (Q1, Eliminator, Q2, Grand Final), and always-live demo match.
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

      {/* Tournament Highlights Strip (100% DB-derived) */}
      {!loading && !error && records && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Card className="p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Tournament Matches
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-ink">
              {records.completed_matches}
              <span className="ml-1.5 text-xs font-medium text-ink-muted">
                done · {records.upcoming_matches} left
              </span>
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Clubs &amp; Squads
            </p>
            <p className="mt-1 font-mono text-2xl font-extrabold text-accent">
              {standings.length}
              <span className="ml-1.5 text-xs font-medium text-ink-muted">
                × 11 XI
              </span>
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Highest Team Score
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-highlight">
              {records.highest_team_score
                ? `${records.highest_team_score.runs}/${records.highest_team_score.wickets}`
                : "—"}
            </p>
            <p className="truncate text-[11px] text-ink-secondary">
              {records.highest_team_score
                ? `${records.highest_team_score.short_name || records.highest_team_score.team} (${records.highest_team_score.overs} ov)`
                : "No results yet"}
            </p>
          </Card>
          <Card className="p-4">
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Highest Successful Chase
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-accent">
              {records.highest_chase_score
                ? `${records.highest_chase_score.runs}/${records.highest_chase_score.wickets}`
                : "—"}
            </p>
            <p className="truncate text-[11px] text-ink-secondary">
              {records.highest_chase_score
                ? `${records.highest_chase_score.short_name || records.highest_chase_score.team} (Tgt ${records.highest_chase_score.target})`
                : "No chases yet"}
            </p>
          </Card>
        </div>
      )}

      {!loading && !error && matches.length > 0 && (
        <div className="space-y-10">
          {(filter === "all" || filter === "POINTS") && standings.length > 0 && (
            <section className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <AppIcon name="trophy" size="sm" tone="highlight" />
                  <h2 className="text-lg font-extrabold text-ink">
                    Tournament Points Table
                  </h2>
                </div>
                <span className="text-xs text-ink-muted">
                  2 pts win · 1 pt tie · ranked by Pts &amp; NRR (excludes continuous demo)
                </span>
              </div>

              <Card className="overflow-hidden p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[680px] text-left text-xs">
                    <thead>
                      <tr className="border-b border-border bg-elevated/60 text-[10.5px] uppercase tracking-wider text-ink-muted">
                        <th className="px-4 py-3 font-semibold">#</th>
                        <th className="px-4 py-3 font-semibold">Team (XI)</th>
                        <th className="px-3 py-3 text-center font-semibold">P</th>
                        <th className="px-3 py-3 text-center font-semibold">W</th>
                        <th className="px-3 py-3 text-center font-semibold">L</th>
                        <th className="px-3 py-3 text-center font-semibold">T</th>
                        <th className="px-3 py-3 text-center font-semibold">Pts</th>
                        <th className="px-3 py-3 text-right font-semibold">NRR</th>
                        <th className="px-3 py-3 text-right font-semibold">Best</th>
                        <th className="px-4 py-3 text-right font-semibold">Form</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {standings.map((row) => (
                        <tr
                          key={row.team_id}
                          className="transition-colors hover:bg-elevated/40"
                        >
                          <td className="px-4 py-3.5 font-mono font-bold text-ink-muted">
                            {row.rank}
                          </td>
                          <td className="px-4 py-3.5">
                            <Link
                              href={`/teams/${row.team_id}`}
                              className="flex items-center gap-2.5 font-bold text-ink hover:text-accent"
                            >
                              <span className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-border bg-white p-0.5">
                                {row.logo_url ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img
                                    src={row.logo_url}
                                    alt={row.name}
                                    className="h-full w-full object-contain"
                                  />
                                ) : (
                                  <span className="font-mono text-[10px] font-extrabold text-[#081525]">
                                    {row.short_name}
                                  </span>
                                )}
                              </span>
                              <span className="truncate">{row.name}</span>
                              {row.qualified_top4 && (
                                <span
                                  title="Top 4 Playoff Qualification Spot"
                                  className="shrink-0 rounded bg-accent/20 px-1.5 py-0.5 font-mono text-[9.5px] font-extrabold text-accent"
                                >
                                  Q
                                </span>
                              )}
                              <span className="shrink-0 rounded-md border border-border bg-elevated px-1.5 py-0.5 font-mono text-[10px] text-ink-muted">
                                {row.player_count}
                              </span>
                            </Link>
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono text-ink-secondary">
                            {row.played}
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono font-bold text-accent">
                            {row.won}
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono font-bold text-danger">
                            {row.lost}
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono text-ink-muted">
                            {row.tied}
                          </td>
                          <td className="px-3 py-3.5 text-center font-mono text-sm font-extrabold text-highlight">
                            {row.points}
                          </td>
                          <td
                            className={`px-3 py-3.5 text-right font-mono font-semibold ${
                              row.nrr > 0
                                ? "text-accent"
                                : row.nrr < 0
                                  ? "text-danger"
                                  : "text-ink-muted"
                            }`}
                          >
                            {row.nrr > 0 ? "+" : ""}
                            {row.nrr.toFixed(3)}
                          </td>
                          <td className="px-3 py-3.5 text-right font-mono text-ink-secondary">
                            {row.highest_score_display}
                          </td>
                          <td className="px-4 py-3.5">
                            <div className="flex justify-end gap-1">
                              {row.recent_form.length === 0 ? (
                                <span className="font-mono text-ink-muted">—</span>
                              ) : (
                                row.recent_form.map((f, i) => (
                                  <span
                                    key={`${row.team_id}-f-${i}`}
                                    className={`flex h-5 w-5 items-center justify-center rounded font-mono text-[10px] font-extrabold ${
                                      f === "W"
                                        ? "bg-accent/20 text-accent"
                                        : f === "L"
                                          ? "bg-danger/20 text-danger"
                                          : "bg-elevated text-ink-muted"
                                    }`}
                                  >
                                    {f}
                                  </span>
                                ))
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Card>

              {/* IPL-Style 4-Match Playoff Bracket */}
              {playoffs.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <AppIcon name="award" size="sm" tone="accent" />
                      <h3 className="text-base font-extrabold text-ink">
                        Playoffs Bracket (Top 4 Qualify)
                      </h3>
                    </div>
                    <span className="text-xs text-ink-muted">
                      Q1 · Eliminator · Q2 · Grand Final
                    </span>
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    {playoffs.map((pf) => (
                      <Card
                        key={pf.stage}
                        className={`flex flex-col gap-2.5 p-4 ${
                          pf.stage === "GRAND FINAL"
                            ? "border-highlight/45 bg-highlight/5"
                            : "border-border bg-surface"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <Badge
                            variant={
                              pf.stage === "GRAND FINAL"
                                ? "highlight"
                                : pf.stage === "ELIMINATOR"
                                  ? "wicket"
                                  : "accent"
                            }
                          >
                            {pf.stage}
                          </Badge>
                        </div>
                        <p className="text-[11px] font-medium text-ink-muted">
                          {pf.title}
                        </p>
                        <div className="space-y-1.5 rounded-xl border border-border/70 bg-elevated/40 p-2.5 text-xs font-bold text-ink">
                          <p className="truncate">{pf.team_a}</p>
                          <p className="font-mono text-[10px] font-semibold uppercase text-ink-muted">
                            vs
                          </p>
                          <p className="truncate">{pf.team_b}</p>
                        </div>
                        <p className="mt-auto text-[11px] leading-snug text-ink-secondary">
                          {pf.stakes}
                        </p>
                      </Card>
                    ))}
                  </div>
                </div>
              )}
            </section>
          )}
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
