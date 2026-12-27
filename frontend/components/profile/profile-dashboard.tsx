"use client";

import * as React from "react";
import Link from "next/link";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { readAuthSession, subscribeAuthSession } from "@/lib/auth-storage";
import { fetchMyPredictionHistory } from "@/services/social";
import type { ProfilePredictionHistoryResponse } from "@/types/social";

type KindFilter = "all" | "over" | "milestone";
type StatusFilter = "all" | "scored" | "pending";

export function ProfileDashboard() {
  const session = React.useSyncExternalStore(
    subscribeAuthSession,
    readAuthSession,
    () => null
  );
  const [data, setData] = React.useState<ProfilePredictionHistoryResponse | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);
  const [kindFilter, setKindFilter] = React.useState<KindFilter>("all");
  const [statusFilter, setStatusFilter] = React.useState<StatusFilter>("all");

  const token = session?.token ?? null;

  const loadHistory = React.useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const res = await fetchMyPredictionHistory(token);
      setData(res);
      setError(null);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Could not load prediction history.");
    } finally {
      setLoading(false);
    }
  }, [token]);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    fetchMyPredictionHistory(token)
      .then((res) => {
        if (!active) return;
        setData(res);
        setError(null);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : "Could not load prediction history.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [token]);

  if (!session) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16">
        <Card className="flex flex-col items-center gap-4 p-10 text-center">
          <AppIcon name="user" size="xl" tone="accent" />
          <h1 className="text-xl font-extrabold text-ink">Sign in to view your Profile</h1>
          <p className="max-w-md text-sm text-ink-secondary">
            Track your past over predictions, 6/10/15/20-over milestone picks, accuracy, and total winning points across every match.
          </p>
          <div className="flex gap-2.5">
            <Link href="/login">
              <Button variant="primary">Sign In</Button>
            </Link>
            <Link href="/register">
              <Button variant="secondary">Create Account</Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  const filtered = (data?.predictions ?? []).filter((item) => {
    if (kindFilter !== "all" && item.kind !== kindFilter) return false;
    if (statusFilter === "scored" && !item.is_scored) return false;
    if (statusFilter === "pending" && item.is_scored) return false;
    return true;
  });

  const summary = data?.summary;
  const userInfo = data?.user ?? {
    name: session.user.name,
    email: session.user.email,
    role: session.user.role,
    created_at: "",
  };

  return (
    <div className="mx-auto max-w-7xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
      {/* Account Header Card */}
      <Card className="flex flex-wrap items-center justify-between gap-4 p-6">
        <div className="flex items-center gap-4">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl border border-accent/35 bg-accent/15 text-xl font-extrabold text-accent">
            {userInfo.name.slice(0, 2).toUpperCase()}
          </span>
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-extrabold text-ink">{userInfo.name}</h1>
              <Badge variant={userInfo.role === "ADMIN" ? "highlight" : "accent"}>
                {userInfo.role}
              </Badge>
            </div>
            <p className="text-sm text-ink-secondary">{userInfo.email}</p>
            {userInfo.created_at && (
              <p className="text-xs text-ink-muted">
                Joined{" "}
                {new Date(userInfo.created_at).toLocaleDateString(undefined, {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                })}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Button
            variant="secondary"
            size="sm"
            onClick={() => void loadHistory()}
            isLoading={loading}
          >
            <AppIcon name="refresh" size="xs" spin={loading} />
            Refresh
          </Button>
          <Link href="/matches/live">
            <Button variant="primary" size="sm">
              <AppIcon name="live" size="xs" />
              Live Matches
            </Button>
          </Link>
        </div>
      </Card>

      {error && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-2xl border border-danger/40 bg-danger/10 p-4 text-sm text-danger"
        >
          <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
          <span>{error}</span>
        </div>
      )}

      {loading && !data && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <Skeleton key={n} className="h-24 w-full" />
          ))}
        </div>
      )}

      {/* Lifetime Prediction KPI Strip */}
      {summary && (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Total Winning Points
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-highlight">
              {summary.total_points}
            </p>
            <p className="mt-1 text-[11px] text-ink-secondary">
              Over: {summary.over_points} · Milestone: {summary.milestone_points}
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Exact Accuracy
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-accent">
              {summary.accuracy_pct.toFixed(1)}%
            </p>
            <p className="mt-1 text-[11px] text-ink-secondary">
              {summary.exact_hits} exact · {summary.adjacent_hits} adjacent
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Total Predictions
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-ink">
              {summary.total_predictions}
            </p>
            <p className="mt-1 text-[11px] text-ink-secondary">
              {summary.scored_count} scored · {summary.missed_count} missed
            </p>
          </Card>

          <Card className="p-5">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              Pending Results
            </p>
            <p className="mt-1 font-mono text-3xl font-extrabold text-ink">
              {summary.pending_count}
            </p>
            <p className="mt-1 text-[11px] text-ink-secondary">
              Auto-scores when over completes
            </p>
          </Card>
        </div>
      )}

      {/* Filter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "all", label: "All Types" },
              { id: "over", label: "Every Over" },
              { id: "milestone", label: "6/10/15/20 Ov Milestones" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setKindFilter(f.id)}
              className={`cursor-pointer rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
                kindFilter === f.id
                  ? "border-accent bg-accent text-accent-fg"
                  : "border-border bg-surface text-ink-secondary hover:border-accent/40 hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "all", label: "All Status" },
              { id: "scored", label: "Scored" },
              { id: "pending", label: "Pending" },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setStatusFilter(f.id)}
              className={`cursor-pointer rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === f.id
                  ? "border-highlight bg-highlight text-highlight-fg"
                  : "border-border bg-surface text-ink-secondary hover:border-highlight/40 hover:text-ink"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Prediction History Table */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border px-5 py-4">
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
            Prediction History ({filtered.length})
          </h2>
        </div>

        {!loading && filtered.length === 0 ? (
          <div className="flex flex-col items-center gap-3 px-6 py-14 text-center">
            <AppIcon name="predict" size="lg" tone="muted" />
            <p className="text-sm font-semibold text-ink">
              No predictions match this filter yet
            </p>
            <p className="text-xs text-ink-secondary">
              Head to a live match and make your first over or milestone prediction!
            </p>
            <Link href="/matches/live">
              <Button variant="primary" size="sm">
                Pick a Live Match
              </Button>
            </Link>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead>
                <tr className="border-b border-border bg-elevated/60 text-[10.5px] uppercase tracking-wider text-ink-muted">
                  <th className="px-5 py-3 font-semibold">Match</th>
                  <th className="px-3 py-3 font-semibold">Type &amp; Over</th>
                  <th className="px-3 py-3 font-semibold">Predicted</th>
                  <th className="px-3 py-3 font-semibold">Actual</th>
                  <th className="px-3 py-3 font-semibold">Result</th>
                  <th className="px-3 py-3 text-right font-semibold">Points Won</th>
                  <th className="px-5 py-3 text-right font-semibold">Submitted</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filtered.map((item) => (
                  <tr
                    key={item.id}
                    className="transition-colors hover:bg-elevated/35"
                  >
                    <td className="px-5 py-3.5">
                      <Link
                        href={`/matches/${item.match_id}`}
                        className="font-bold text-ink hover:text-accent"
                      >
                        {item.match_label}
                      </Link>
                      <p className="text-[11px] text-ink-muted">
                        Innings {item.innings}
                      </p>
                    </td>
                    <td className="px-3 py-3.5">
                      <span className="font-semibold text-ink">
                        {item.target_label}
                      </span>
                      {item.kind === "milestone" && (
                        <span className="ml-1.5 rounded bg-accent/15 px-1.5 py-0.5 text-[9.5px] font-bold text-accent">
                          MILESTONE
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-3.5 font-mono font-bold text-ink">
                      {item.bucket}
                    </td>
                    <td className="px-3 py-3.5 font-mono text-ink-secondary">
                      {item.is_scored && item.actual_runs !== null
                        ? `${item.actual_runs} (${item.actual_bucket})`
                        : "—"}
                    </td>
                    <td className="px-3 py-3.5">
                      <Badge
                        variant={
                          item.outcome === "exact"
                            ? "accent"
                            : item.outcome === "adjacent"
                              ? "highlight"
                              : item.outcome === "missed"
                                ? "wicket"
                                : "neutral"
                        }
                      >
                        {item.outcome === "exact"
                          ? "Exact"
                          : item.outcome === "adjacent"
                            ? "Adjacent"
                            : item.outcome === "missed"
                              ? "Missed"
                              : "Pending"}
                      </Badge>
                    </td>
                    <td
                      className={`px-3 py-3.5 text-right font-mono text-sm font-extrabold ${
                        item.points > 0 ? "text-highlight" : "text-ink-muted"
                      }`}
                    >
                      {item.is_scored ? `+${item.points}` : "—"}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[11px] text-ink-muted">
                      {new Date(item.submitted_at).toLocaleString(undefined, {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
