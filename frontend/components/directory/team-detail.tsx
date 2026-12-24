"use client";

import * as React from "react";
import Link from "next/link";
import { AppIcon } from "@/components/ui/app-icon";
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
        <AppIcon name="arrowLeft" size="xs" />
        Back to Teams
      </Link>

      {loading && <Skeleton className="h-44 w-full" />}

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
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

          <section className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-xl font-bold text-ink">
                Squad Roster ({team.squad.length})
              </h2>
              {team.squad.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {[
                    { key: "Batter", label: "BAT", variant: "accent" as const },
                    { key: "Wicketkeeper", label: "WK", variant: "neutral" as const },
                    { key: "Allrounder", label: "AR", variant: "highlight" as const },
                    { key: "Bowler", label: "BWL", variant: "wicket" as const },
                  ].map((item) => {
                    const count = team.squad.filter(
                      (m) => m.player.role === item.key
                    ).length;
                    if (count === 0) return null;
                    return (
                      <Badge key={item.key} variant={item.variant}>
                        {count} {item.label}
                      </Badge>
                    );
                  })}
                </div>
              )}
            </div>

            {team.squad.length === 0 ? (
              <Card className="py-10 text-center text-sm text-ink-secondary">
                No squad players recorded for this team yet.
              </Card>
            ) : (
              (["Batter", "Wicketkeeper", "Allrounder", "Bowler", "Other"] as const).map((role) => {
                const known = new Set(["Batter", "Wicketkeeper", "Allrounder", "Bowler"]);
                const members =
                  role === "Other"
                    ? team.squad.filter((m) => !known.has(m.player.role || ""))
                    : team.squad.filter((m) => m.player.role === role);
                if (members.length === 0) return null;
                const sectionTitle =
                  role === "Batter"
                    ? "Batters"
                    : role === "Wicketkeeper"
                      ? "Wicketkeepers"
                      : role === "Allrounder"
                        ? "Allrounders"
                        : role === "Bowler"
                          ? "Bowlers"
                          : "Other Squad Members";
                return (
                  <div key={role} className="space-y-3">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                      {sectionTitle} ({members.length})
                    </h3>
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                      {members.map((member) => (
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
                                <AppIcon name="user" size="md" />
                              )}
                            </span>
                            <div className="min-w-0 flex-1 space-y-1">
                              <p className="truncate text-sm font-bold text-ink group-hover:text-accent">
                                {member.player.name}
                              </p>
                              <p className="truncate text-[11px] text-ink-muted">
                                {[member.player.batting_style, member.player.bowling_style]
                                  .filter(Boolean)
                                  .join(" · ") || member.player.country || "—"}
                              </p>
                              <div className="flex items-center gap-1.5">
                                <Badge
                                  variant={
                                    member.player.role === "Allrounder"
                                      ? "highlight"
                                      : member.player.role === "Bowler"
                                        ? "wicket"
                                        : "accent"
                                  }
                                >
                                  {member.player.role || "Unlisted"}
                                </Badge>
                                <span className="text-[10px] text-ink-muted">
                                  {member.squad_label || `Season ${member.season}`}
                                </span>
                              </div>
                            </div>
                          </Card>
                        </Link>
                      ))}
                    </div>
                  </div>
                );
              })
            )}
          </section>
        </>
      )}
    </div>
  );
}
