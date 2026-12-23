"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, MapPin, Radio } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchMatches } from "@/services/matches";
import type { MatchSummary } from "@/types/match";

export function MatchesHub() {
  const [matches, setMatches] = React.useState<MatchSummary[]>([]);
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
          setError(err instanceof Error ? err.message : "Could not load matches.");
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-accent">
            Live &amp; Upcoming
          </p>
          <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
            Match Centre Hub
          </h1>
          <p className="max-w-xl text-sm text-ink-secondary">
            Follow live simulated deliveries, ball-by-ball commentary, and
            computed scorecards straight from PostgreSQL.
          </p>
        </div>

        <Link href="/matches/demo">
          <Button variant="primary" size="sm" shimmer>
            <Radio className="h-4 w-4" aria-hidden="true" />
            Open Demo Match
          </Button>
        </Link>
      </div>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <div>
            <p className="font-semibold">Unable to load matches</p>
            <p className="mt-0.5 text-xs opacity-90">
              {error} — run <code className="font-mono">manage.py seed_demo_match</code> and ensure Django is running.
            </p>
          </div>
        </div>
      )}

      {loading && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[1, 2, 3].map((n) => (
            <Skeleton key={n} className="h-52 w-full" />
          ))}
        </div>
      )}

      {!loading && !error && matches.length === 0 && (
        <Card className="py-14 text-center text-sm text-ink-secondary">
          No matches found yet. Run{" "}
          <code className="font-mono text-accent">manage.py seed_demo_match</code>{" "}
          to initialize the <code className="font-mono">demo</code> match.
        </Card>
      )}

      {!loading && !error && matches.length > 0 && (
        <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {matches.map((match) => {
            const inn = match.current_innings;
            const isLive = match.status === "LIVE";
            return (
              <Link key={match.id} href={`/matches/${match.id}`} className="group">
                <Card
                  variant="interactive"
                  className="kb-card-elevate flex h-full flex-col gap-4 p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <Badge variant={isLive ? "live" : match.status === "PAUSED" ? "highlight" : "neutral"}>
                      {match.status}
                    </Badge>
                    <span className="font-mono text-xs text-ink-muted">
                      {match.match_type} · {match.id}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {[match.team_a, match.team_b].map((team) => {
                      const isBatting = inn?.batting_team.id === team.id;
                      return (
                        <div key={team.id} className="flex items-center justify-between gap-3">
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
                          {isBatting && inn ? (
                            <span className="shrink-0 font-mono text-sm font-extrabold text-ink">
                              {inn.total_runs}/{inn.wickets}{" "}
                              <span className="text-xs font-medium text-ink-muted">
                                ({inn.overs})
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

                  <div className="mt-auto flex items-center justify-between border-t border-border pt-3 text-xs text-ink-secondary">
                    <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
                      <MapPin className="h-3.5 w-3.5 shrink-0 text-accent" aria-hidden="true" />
                      <span className="truncate">{match.venue || "TBD"}</span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-accent transition-transform group-hover:translate-x-1" aria-hidden="true" />
                  </div>
                </Card>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
