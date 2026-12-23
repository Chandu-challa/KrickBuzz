"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, Shield, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchPlayerDetail } from "@/services/directory";
import type { PlayerDetail } from "@/types/directory";

export function PlayerDetailView({ id }: { id: string }) {
  const [state, setState] = React.useState<{
    id: string;
    player: PlayerDetail | null;
    error: string | null;
  }>({ id: "", player: null, error: null });

  React.useEffect(() => {
    let active = true;
    fetchPlayerDetail(id)
      .then((res) => {
        if (active) setState({ id, player: res, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          setState({
            id,
            player: null,
            error: err instanceof Error ? err.message : "Could not load player.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  const loading = state.id !== id;
  const player = loading ? null : state.player;
  const error = loading ? null : state.error;

  return (
    <div className="mx-auto max-w-5xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/players"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Players
      </Link>

      {loading && <Skeleton className="h-52 w-full" />}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && player && (
        <>
          <Card className="flex flex-wrap items-center gap-6 p-6 sm:p-8">
            <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-elevated text-accent">
              {player.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={player.image_url}
                  alt={player.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <UserRound className="h-10 w-10" aria-hidden="true" />
              )}
            </span>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-3xl font-extrabold tracking-tight text-ink">
                  {player.name}
                </h1>
                <Badge variant="accent">{player.role || "Role unlisted"}</Badge>
              </div>
              <p className="text-sm text-ink-secondary">
                {player.country || "Nationality unavailable"}
              </p>
            </div>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card className="space-y-1 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Batting Style
              </p>
              <p className="text-base font-bold text-ink">
                {player.batting_style || "Not provided by source"}
              </p>
            </Card>
            <Card className="space-y-1 p-5">
              <p className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Bowling Style
              </p>
              <p className="text-base font-bold text-ink">
                {player.bowling_style || "Not provided by source"}
              </p>
            </Card>
          </div>

          <section className="space-y-4">
            <h2 className="text-xl font-bold text-ink">Squad History</h2>
            {player.teams.length === 0 ? (
              <Card className="py-8 text-center text-sm text-ink-secondary">
                No squad history recorded yet.
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2">
                {player.teams.map((entry) => (
                  <Link
                    key={`${entry.team_id}-${entry.season}`}
                    href={`/teams/${entry.team_id}`}
                  >
                    <Card
                      variant="interactive"
                      className="flex items-center gap-3.5 p-4"
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-white p-1">
                        {entry.team_logo_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={entry.team_logo_url}
                            alt={entry.team_name}
                            className="h-full w-full object-contain"
                          />
                        ) : (
                          <Shield className="h-5 w-5 text-[#081525]" />
                        )}
                      </span>
                      <div>
                        <p className="text-sm font-bold text-ink">
                          {entry.team_name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          Season {entry.season}
                          {entry.squad_label ? ` · ${entry.squad_label}` : ""}
                        </p>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>

          <Card className="border-highlight/30 bg-highlight/5 p-4 text-xs text-ink-secondary">
            Career statistics are shown only when verified from an external data
            source. KRIKBUZZ LIVE never fabricates player statistics.
          </Card>
        </>
      )}
    </div>
  );
}
