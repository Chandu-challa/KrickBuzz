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
}

export function PredictionsPanel({ matchId, token, lastSeq }: PredictionsPanelProps) {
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
