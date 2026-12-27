"use client";

import * as React from "react";
import Link from "next/link";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchTeams } from "@/services/directory";
import { fetchTournamentStandings } from "@/services/matches";
import type { TeamSummary } from "@/types/directory";
import type { StandingRow } from "@/types/match";

const PAGE_SIZE = 12;

export function TeamsDirectory() {
  const [query, setQuery] = React.useState("");
  const [country, setCountry] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [teams, setTeams] = React.useState<TeamSummary[]>([]);
  const [standingsMap, setStandingsMap] = React.useState<Record<number, StandingRow>>({});
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      Promise.all([
        fetchTeams({ q: query, country, page, page_size: PAGE_SIZE }),
        fetchTournamentStandings().catch(() => null),
      ])
        .then(([res, stRes]) => {
          if (!active) return;
          setTeams(res.results);
          setTotal(res.count);
          if (stRes) {
            const map: Record<number, StandingRow> = {};
            for (const row of stRes.standings) map[row.team_id] = row;
            setStandingsMap(map);
          }
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : "Could not load teams from backend API."
          );
        })
        .finally(() => {
          if (active) setLoading(false);
        });
    }, 180);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [query, country, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Cricket Directory
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Teams
          </h1>
          <p className="max-w-xl text-sm text-ink-secondary">
            Browse clubs and synchronized squads stored directly in PostgreSQL.
          </p>
        </div>
        <Link href="/players">
          <Button variant="secondary" size="sm">
            <AppIcon name="players" size="xs" />
            Browse Players
          </Button>
        </Link>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[1fr_200px]">
        <div className="relative flex items-center">
          <AppIcon name="search" size="xs" tone="muted" className="pointer-events-none absolute left-3.5" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search teams by name or short code..."
            aria-label="Search teams"
            className="h-11 w-full rounded-xl border border-border bg-canvas pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <input
          type="text"
          value={country}
          onChange={(e) => {
            setCountry(e.target.value);
            setPage(1);
          }}
          placeholder="Country (e.g. India)"
          aria-label="Filter by country"
          className="h-11 w-full rounded-xl border border-border bg-canvas px-3.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
        />
      </div>

      {/* Error State */}
      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
          <div>
            <p className="font-semibold">Unable to load teams</p>
            <p className="mt-0.5 text-xs opacity-90">
              {error} — ensure Django is running and run{" "}
              <code className="font-mono">manage.py seed_directory</code>.
            </p>
          </div>
        </div>
      )}

      {/* Loading Skeleton */}
      {loading && (
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-44 w-full" />
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && !error && teams.length === 0 && (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <AppIcon name="teams" size="xl" tone="muted" />
          <p className="text-base font-bold text-ink">No matching teams found</p>
          <p className="max-w-md text-xs text-ink-secondary">
            Try clearing your search filter, or run{" "}
            <code className="font-mono text-accent">manage.py seed_directory</code>{" "}
            to populate the 5 original cricket clubs.
          </p>
        </Card>
      )}

      {/* Grid */}
      {!loading && !error && teams.length > 0 && (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {teams.map((team) => (
              <Link key={team.id} href={`/teams/${team.id}`} className="group">
                <Card
                  variant="interactive"
                  className="kb-card-elevate flex h-full items-center gap-4 p-5"
                >
                  <span className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-1.5 shadow-sm transition-transform group-hover:scale-105">
                    {team.logo_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={team.logo_url}
                        alt={team.name}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <span className="font-mono text-lg font-extrabold text-[#081525]">
                        {team.short_name || team.name.slice(0, 2).toUpperCase()}
                      </span>
                    )}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-base font-bold text-ink group-hover:text-accent">
                        {team.name}
                      </h2>
                    </div>
                    <p className="text-xs text-ink-secondary">
                      {team.country || "Country unavailable"}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      <Badge variant="accent">
                        {team.player_count} player{team.player_count === 1 ? "" : "s"}
                      </Badge>
                      {team.short_name && (
                        <Badge variant="neutral">{team.short_name}</Badge>
                      )}
                    </div>
                    {standingsMap[team.id] && (
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-border/70 pt-2 font-mono text-[11px] text-ink-secondary">
                        <span>
                          P <strong className="text-ink">{standingsMap[team.id].played}</strong>
                        </span>
                        <span className="text-accent">
                          W <strong>{standingsMap[team.id].won}</strong>
                        </span>
                        <span className="text-danger">
                          L <strong>{standingsMap[team.id].lost}</strong>
                        </span>
                        <span className="text-highlight">
                          {standingsMap[team.id].points} pts
                        </span>
                        <span className="text-ink-muted">
                          NRR {standingsMap[team.id].nrr >= 0 ? "+" : ""}
                          {standingsMap[team.id].nrr.toFixed(2)}
                        </span>
                      </div>
                    )}
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <p className="text-xs text-ink-muted">
                Page {page} of {totalPages} · {total} teams
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <AppIcon name="chevronLeft" size="xs" />
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <AppIcon name="chevronRight" size="xs" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
