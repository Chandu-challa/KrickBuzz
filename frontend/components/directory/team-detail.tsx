"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowLeft, UserRound } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { fetchTeamDetail } from "@/services/directory";
import type { TeamDetail } from "@/types/directory";

export function TeamDetailView({ id }: { id: string }) {
  const [state, setState] = React.useState<{
    id: string;
    team: TeamDetail | null;
    error: string | null;
  }>({ id: "", team: null, error: null });

  React.useEffect(() => {
    let active = true;
    fetchTeamDetail(id)
      .then((res) => {
        if (active) setState({ id, team: res, error: null });
      })
      .catch((err: unknown) => {
        if (active) {
          setState({
            id,
            team: null,
            error: err instanceof Error ? err.message : "Could not load team.",
          });
        }
      });
    return () => {
      active = false;
    };
  }, [id]);

  const loading = state.id !== id;
  const team = loading ? null : state.team;
  const error = loading ? null : state.error;

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      <Link
        href="/teams"
        className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink-secondary hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Teams
      </Link>

      {loading && <Skeleton className="h-44 w-full" />}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}

      {!loading && !error && team && (
        <>
          <Card className="flex flex-wrap items-center gap-6 p-6 sm:p-8">
            <span className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-2xl border border-border bg-white p-2 shadow-sm">
              {team.logo_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={team.logo_url}
                  alt={team.name}
                  className="h-full w-full object-contain"
                />
              ) : (
                <span className="font-mono text-2xl font-extrabold text-[#081525]">
                  {team.short_name || team.name.slice(0, 2).toUpperCase()}
                </span>
              )}
            </span>

            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h1 className="text-3xl font-extrabold tracking-tight text-ink">
                  {team.name}
                </h1>
                {team.short_name && <Badge variant="neutral">{team.short_name}</Badge>}
              </div>
              <p className="text-sm text-ink-secondary">
                {team.country || "Country unavailable"} · {team.player_count} squad
                member{team.player_count === 1 ? "" : "s"}
              </p>
            </div>
          </Card>

          <section className="space-y-4">
            <h2 className="text-xl font-bold text-ink">Squad Roster</h2>

            {team.squad.length === 0 ? (
              <Card className="py-10 text-center text-sm text-ink-secondary">
                No squad players recorded for this team yet.
              </Card>
            ) : (
              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {team.squad.map((member) => (
                  <Link
                    key={`${member.season}-${member.player.id}`}
                    href={`/players/${member.player.id}`}
                    className="group"
                  >
                    <Card
                      variant="interactive"
                      className="kb-card-elevate flex h-full items-center gap-3.5 p-4"
                    >
                      <span className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-border bg-elevated text-accent">
                        {member.player.image_url ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={member.player.image_url}
                            alt={member.player.name}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <UserRound className="h-5 w-5" aria-hidden="true" />
                        )}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <p className="truncate text-sm font-bold text-ink group-hover:text-accent">
                          {member.player.name}
                        </p>
                        <p className="text-xs text-ink-muted">
                          {member.player.country || "—"} · Season {member.season}
                        </p>
                        <Badge
                          variant={
                            member.player.role === "Bowler" ? "highlight" : "accent"
                          }
                        >
                          {member.player.role || "Unlisted"}
                        </Badge>
                      </div>
                    </Card>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
