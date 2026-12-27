"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/services/api";
import { fetchMyPredictions, submitPrediction } from "@/services/social";
import type { PredictionBucket, PredictionRecord } from "@/types/social";

const BUCKETS: Array<{ value: PredictionBucket; label: string; hint: string }> = [
  { value: "0-5", label: "0–5 Runs", hint: "Tight over" },
  { value: "6-10", label: "6–10 Runs", hint: "Balanced over" },
  { value: "11+", label: "11+ Runs", hint: "Big over" },
];

interface PredictionsPanelProps {
  matchId: string;
  token: string | null;
  lastSeq: number;
  currentOverNumber?: number;
  currentOverRuns?: number;
  currentOverLegalBalls?: number;
  userRank?: number | null;
  userPoints?: number | null;
}

function liveBucketForRuns(runs: number): PredictionBucket {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

export function PredictionsPanel({
  matchId,
  token,
  lastSeq,
  currentOverNumber,
  currentOverRuns = 0,
  currentOverLegalBalls = 0,
  userRank = null,
  userPoints = null,
}: PredictionsPanelProps) {
  const [selectedBucket, setSelectedBucket] = React.useState<PredictionBucket>("6-10");
  const [nextOpen, setNextOpen] = React.useState({ innings: 1, over: 1 });
  const [predictions, setPredictions] = React.useState<PredictionRecord[]>([]);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    fetchMyPredictions(matchId, token)
      .then((res) => {
        if (!active) return;
        setNextOpen(res.next_open);
        setPredictions(res.predictions);
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [matchId, token, lastSeq]);

  const alreadyPredictedOpenOver = predictions.some(
    (p) => p.innings === nextOpen.innings && p.over === nextOpen.over
  );
  const scoredCount = predictions.filter((p) => p.is_scored).length;
  const exactHits = predictions.filter((p) => p.is_scored && p.points === 10).length;
  const totalPredPoints =
    userPoints ?? predictions.reduce((sum, p) => sum + (p.is_scored ? p.points : 0), 0);
  const trackingBucket = liveBucketForRuns(currentOverRuns);
  const overProgressPct = Math.min(100, Math.round((currentOverLegalBalls / 6) * 100));
  const overEndingSoon =
    typeof currentOverNumber === "number" && currentOverLegalBalls >= 4;

  // Clear stale error/lock banner automatically when the open over advances.
  const prevOpenKeyRef = React.useRef(`${nextOpen.innings}-${nextOpen.over}`);
  React.useEffect(() => {
    const key = `${nextOpen.innings}-${nextOpen.over}`;
    if (prevOpenKeyRef.current !== key) {
      prevOpenKeyRef.current = key;
      setFeedback((prev) => (prev?.tone === "error" ? null : prev));
    }
  }, [nextOpen.innings, nextOpen.over]);

  const handleSubmit = async () => {
    if (!token) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitPrediction(
        matchId,
        {
          innings: nextOpen.innings,
          over: nextOpen.over,
          bucket: selectedBucket,
        },
        token
      );
      setFeedback({
        tone: "success",
        text: `Locked in "${selectedBucket}" for Innings ${nextOpen.innings}, Over ${nextOpen.over}.`,
      });
      const updated = await fetchMyPredictions(matchId, token);
      setNextOpen(updated.next_open);
      setPredictions(updated.predictions);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "error", text: err.message });
      } else {
        setFeedback({
          tone: "error",
          text: "Could not submit prediction. Check connection and try again.",
        });
      }
    } finally {
      setSubmitting(false);
    }
  };

  if (!token) {
    return (
      <Card className="flex flex-col items-center gap-3 py-12 text-center">
        <AppIcon name="predict" size="xl" tone="highlight" />
        <p className="text-base font-bold text-ink">Sign in to predict overs</p>
        <p className="max-w-md text-xs text-ink-secondary">
          Exact bucket earns <strong className="text-highlight">10 points</strong>,
          adjacent bucket earns <strong className="text-accent">3 points</strong>.
        </p>
        <div className="flex gap-2.5 pt-1">
          <Link href="/login">
            <Button variant="primary" size="sm">
              Sign In
            </Button>
          </Link>
          <Link href="/register">
            <Button variant="secondary" size="sm">
              Create Account
            </Button>
          </Link>
        </div>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Live Over Tracker & Quick Stats (CREX-style scenario context) */}
      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        {typeof currentOverNumber === "number" && (
          <Card className="space-y-3 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <AppIcon name="live" size="xs" tone="accent" pulse />
                <span className="text-xs font-bold uppercase tracking-wider text-accent">
                  Live Over {currentOverNumber} Tracker
                </span>
              </div>
              <Badge
                variant={
                  trackingBucket === "11+"
                    ? "highlight"
                    : trackingBucket === "6-10"
                      ? "accent"
                      : "neutral"
                }
              >
                Tracking: {trackingBucket} runs
              </Badge>
            </div>
            <div className="flex items-baseline justify-between gap-3">
              <p className="font-mono text-2xl font-extrabold tabular-nums text-ink">
                {currentOverRuns}{" "}
                <span className="text-sm font-medium text-ink-muted">
                  runs ({currentOverLegalBalls}/6 legal balls)
                </span>
              </p>
              {overEndingSoon && !alreadyPredictedOpenOver && (
                <span className="rounded-lg border border-highlight/40 bg-highlight/10 px-2 py-0.5 text-[11px] font-semibold text-highlight">
                  Over {nextOpen.over} opening soon!
                </span>
              )}
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-elevated">
              <div
                className="h-full rounded-full bg-accent transition-all duration-300"
                style={{ width: `${overProgressPct}%` }}
              />
            </div>
          </Card>
        )}

        <Card className="grid grid-cols-3 gap-2 p-5 text-center">
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Points
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-highlight">
              {totalPredPoints}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Rank
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-accent">
              {userRank ? `#${userRank}` : "—"}
            </p>
          </div>
          <div>
            <p className="text-[10.5px] font-semibold uppercase tracking-wider text-ink-muted">
              Exact
            </p>
            <p className="mt-1 font-mono text-xl font-extrabold text-ink">
              {exactHits}
              <span className="text-xs font-normal text-ink-muted">/{scoredCount}</span>
            </p>
          </div>
        </Card>
      </div>

      <Card className="space-y-5 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-highlight/30 bg-highlight/10 text-highlight">
              <AppIcon name="predict" size="md" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">
                Predict Innings {nextOpen.innings}, Over {nextOpen.over}
              </h2>
              <p className="text-xs text-ink-secondary">
                Locks automatically once the first ball of Over {nextOpen.over} is bowled.
              </p>
            </div>
          </div>

          <Badge variant={alreadyPredictedOpenOver ? "accent" : "highlight"}>
            <AppIcon
              name={alreadyPredictedOpenOver ? "checkCircle" : "clock"}
              size="xs"
            />
            {alreadyPredictedOpenOver ? "Submitted" : "Open Now"}
          </Badge>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {BUCKETS.map((b) => {
            const active = selectedBucket === b.value;
            return (
              <motion.button
                key={b.value}
                type="button"
                whileTap={{ scale: 0.97 }}
                disabled={alreadyPredictedOpenOver || submitting}
                onClick={() => setSelectedBucket(b.value)}
                className={`cursor-pointer rounded-2xl border p-4 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
                  active
                    ? "border-highlight bg-highlight/15 text-ink"
                    : "border-border bg-elevated/60 text-ink-secondary hover:border-highlight/50"
                }`}
              >
                <p className="font-mono text-lg font-extrabold text-ink">
                  {b.label}
                </p>
                <p className="mt-0.5 text-xs text-ink-muted">{b.hint}</p>
              </motion.button>
            );
          })}
        </div>

        {feedback && (
          <div
            role={feedback.tone === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
              feedback.tone === "success"
                ? "border-accent/40 bg-accent/10 text-accent"
                : "border-danger/40 bg-danger/10 text-danger"
            }`}
          >
            <AppIcon
              name={feedback.tone === "success" ? "checkCircle" : "alertCircle"}
              size="xs"
              className="mt-0.5"
            />
            <span>{feedback.text}</span>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-ink-muted">
            Exact: <strong className="text-highlight">10 pts</strong> · Adjacent:{" "}
            <strong className="text-accent">3 pts</strong> · Other: 0 pts
          </p>
          <Button
            variant="highlight"
            size="md"
            isLoading={submitting}
            disabled={alreadyPredictedOpenOver}
            onClick={handleSubmit}
          >
            <AppIcon name="predict" size="xs" />
            {alreadyPredictedOpenOver ? "Prediction Locked In" : "Lock Prediction"}
          </Button>
        </div>
      </Card>

      {/* Fan's prediction history */}
      <Card className="overflow-hidden p-0">
        <div className="border-b border-border px-5 py-3.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Your Predictions ({predictions.length})
          </h3>
        </div>
        {predictions.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-ink-muted">
            No predictions submitted for this match yet.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {predictions.map((p) => (
              <div
                key={p.id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <AppIcon
                    name={
                      !p.is_scored
                        ? "clock"
                        : p.points === 10
                          ? "checkCircle"
                          : p.points === 3
                            ? "award"
                            : "xCircle"
                    }
                    size="sm"
                    tone={
                      !p.is_scored
                        ? "muted"
                        : p.points === 10
                          ? "accent"
                          : p.points === 3
                            ? "highlight"
                            : "danger"
                    }
                  />
                  <div>
                    <p className="text-sm font-bold text-ink">
                      Innings {p.innings} · Over {p.over}
                    </p>
                    <p className="font-mono text-xs text-ink-secondary">
                      Predicted: {p.bucket}
                    </p>
                  </div>
                </div>

                {p.is_scored ? (
                  <Badge
                    variant={
                      p.points === 10
                        ? "accent"
                        : p.points === 3
                          ? "highlight"
                          : "wicket"
                    }
                  >
                    +{p.points} pts
                  </Badge>
                ) : (
                  <Badge variant="neutral">Pending</Badge>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
