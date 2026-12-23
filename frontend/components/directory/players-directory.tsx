"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ChevronLeft, ChevronRight, Search, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchPlayers } from "@/services/directory";
import type { PlayerSummary } from "@/types/directory";

const PAGE_SIZE = 12;
const ROLE_OPTIONS = ["", "Batter", "Bowler", "Allrounder", "Wicketkeeper"];

export function PlayersDirectory() {
  const [query, setQuery] = React.useState("");
  const [role, setRole] = React.useState("");
  const [page, setPage] = React.useState(1);
  const [players, setPlayers] = React.useState<PlayerSummary[]>([]);
  const [total, setTotal] = React.useState(0);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let active = true;
    const timer = window.setTimeout(() => {
      setLoading(true);
      setError(null);
      fetchPlayers({ q: query, role, page, page_size: PAGE_SIZE })
        .then((res) => {
          if (!active) return;
          setPlayers(res.results);
          setTotal(res.count);
        })
        .catch((err: unknown) => {
          if (!active) return;
          setError(
            err instanceof Error
              ? err.message
              : "Could not load players from backend API."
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
  }, [query, role, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Cricket Directory
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Players
          </h1>
          <p className="max-w-xl text-sm text-ink-secondary">
            Verified directory records only — no fabricated career statistics.
          </p>
        </div>
        <Link href="/teams">
          <Button variant="secondary" size="sm">
            Browse Teams
          </Button>
        </Link>
      </div>

      <div className="grid gap-3 rounded-2xl border border-border bg-surface p-4 sm:grid-cols-[1fr_200px]">
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-ink-muted"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search players by name or country..."
            aria-label="Search players"
            className="h-11 w-full rounded-xl border border-border bg-canvas pl-10 pr-4 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
          />
        </div>

        <select
          value={role}
          onChange={(e) => {
            setRole(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by player role"
          className="h-11 w-full rounded-xl border border-border bg-canvas px-3 text-sm text-ink focus:border-accent focus:outline-none"
        >
          <option value="">All roles</option>
          {ROLE_OPTIONS.filter(Boolean).map((opt) => (
            <option key={opt} value={opt}>
              {opt}
            </option>
          ))}
        </select>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {loading && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <Skeleton key={n} className="h-28 w-full" />
          ))}
        </div>
      )}

      {!loading && !error && players.length === 0 && (
        <Card className="flex flex-col items-center gap-3 py-14 text-center">
          <UserRound className="h-10 w-10 text-ink-muted" aria-hidden="true" />
          <p className="text-base font-bold text-ink">No matching players found</p>
          <p className="text-xs text-ink-secondary">
            Try adjusting your search or role filter.
          </p>
        </Card>
      )}

      {!loading && !error && players.length > 0 && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {players.map((player) => (
              <Link key={player.id} href={`/players/${player.id}`} className="group">
                <Card
                  variant="interactive"
                  className="kb-card-elevate flex h-full items-center gap-4 p-4"
                >
                  <span className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-elevated text-accent">
                    {player.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={player.image_url}
                        alt={player.name}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <UserRound className="h-6 w-6" aria-hidden="true" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1 space-y-1">
                    <h2 className="truncate text-sm font-bold text-ink group-hover:text-accent">
                      {player.name}
                    </h2>
                    <p className="text-xs text-ink-secondary">
                      {player.country || "Country unavailable"}
                    </p>
                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                      <Badge variant={player.role === "Bowler" ? "highlight" : "accent"}>
                        {player.role || "Unlisted"}
                      </Badge>
                    </div>
                  </div>
                </Card>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-border pt-4">
              <p className="text-xs text-ink-muted">
                Page {page} of {totalPages} · {total} players
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                  Prev
                </Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
