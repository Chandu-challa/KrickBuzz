"use client";

import { motion } from "framer-motion";
import { AnimatedCounter } from "@/components/motion/animated-counter";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import type { LeaderboardEntry } from "@/types/social";

interface LeaderboardPanelProps {
  entries: LeaderboardEntry[];
  currentUserId?: number | string;
}

export function LeaderboardPanel({
  entries,
  currentUserId,
}: LeaderboardPanelProps) {
  if (entries.length === 0) {
    return (
      <Card className="flex flex-col items-center gap-3 py-12 text-center">
        <AppIcon name="trophy" size="xl" tone="highlight" />
        <p className="text-base font-bold text-ink">Leaderboard is warming up</p>
        <p className="max-w-md text-xs text-ink-secondary">
          Once fans predict overs and an over finishes, rankings appear here in
          real time.
        </p>
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center justify-between border-b border-border px-5 py-4">
        <div className="flex items-center gap-2">
          <AppIcon name="trophy" size="md" tone="highlight" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
            Live Match Leaderboard
          </h2>
        </div>
        <Badge variant="neutral">{entries.length} ranked</Badge>
      </div>

      {/* Top-3 Podium Highlight when 3+ fans are ranked */}
      {entries.length >= 3 && (
        <div className="grid grid-cols-3 gap-2.5 border-b border-border bg-elevated/35 p-4">
          {[entries[1], entries[0], entries[2]].map((podium, idx) => {
            const place = idx === 1 ? 1 : idx === 0 ? 2 : 3;
            const accentClass =
              place === 1
                ? "border-highlight/60 bg-highlight/15 -mt-1.5"
                : place === 2
                  ? "border-ink-secondary/35 bg-surface"
                  : "border-accent/40 bg-accent/10";
            return (
              <div
                key={`pod-${podium.user_id}`}
                className={`flex flex-col items-center gap-1 rounded-2xl border p-3 text-center ${accentClass}`}
              >
                <span className="font-mono text-[11px] font-extrabold text-highlight">
                  #{place}
                </span>
                <p className="w-full truncate text-xs font-bold text-ink">
                  {podium.name}
                </p>
                <p className="font-mono text-lg font-black tabular-nums text-highlight">
                  <AnimatedCounter value={podium.points} />
                </p>
                <p className="text-[10px] text-ink-muted">
                  {podium.exact_hits} exact
                </p>
              </div>
            );
          })}
        </div>
      )}

      <div className="divide-y divide-border">
        {entries.map((entry) => {
          const isMe =
            currentUserId !== undefined &&
            String(currentUserId) === String(entry.user_id);
          const isTop = entry.rank === 1;
          return (
            <motion.div
              key={entry.user_id}
              layout
              transition={{ type: "spring", stiffness: 360, damping: 32 }}
              className={`flex items-center justify-between gap-4 px-5 py-3.5 ${
                isMe ? "bg-accent/10" : isTop ? "bg-highlight/5" : ""
              }`}
            >
              <div className="flex min-w-0 items-center gap-3.5">
                <span
                  className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border font-mono text-sm font-extrabold ${
                    entry.rank === 1
                      ? "border-highlight/60 bg-highlight/20 text-highlight"
                      : entry.rank === 2
                        ? "border-ink-secondary/40 bg-elevated text-ink"
                        : entry.rank === 3
                          ? "border-accent/40 bg-accent/15 text-accent"
                          : "border-border bg-elevated text-ink-muted"
                  }`}
                >
                  {entry.rank === 1 ? (
                    <AppIcon name="trophy" size="xs" />
                  ) : (
                    entry.rank
                  )}
                </span>

                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="truncate text-sm font-bold text-ink">
                      {entry.name}
                    </p>
                    {isMe && <Badge variant="accent">You</Badge>}
                  </div>
                  <p className="text-xs text-ink-muted">
                    {entry.exact_hits} exact · {entry.scored_count}/{entry.predictions_count} scored
                  </p>
                </div>
              </div>

              <div className="shrink-0 text-right">
                <p className="font-mono text-xl font-extrabold tabular-nums text-highlight">
                  <AnimatedCounter value={entry.points} />
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                  pts
                </p>
              </div>
            </motion.div>
          );
        })}
      </div>
    </Card>
  );
}
