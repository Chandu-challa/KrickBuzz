"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/services/api";
import {
  fetchMyPredictions,
  submitMilestonePrediction,
  submitPrediction,
} from "@/services/social";
import type {
  MilestonePredictionRecord,
  MilestoneStatusItem,
  PredictionBucket,
  PredictionRecord,
} from "@/types/social";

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
  const [mode, setMode] = React.useState<"over" | "milestones">("over");
  const [selectedBucket, setSelectedBucket] = React.useState<PredictionBucket>("6-10");
  const [selectedOver, setSelectedOver] = React.useState<number | null>(null);
  const [nextOpen, setNextOpen] = React.useState<{ innings: number; over: number } | null>(null);
  const [openOvers, setOpenOvers] = React.useState<number[]>([]);
  const [oversLimit, setOversLimit] = React.useState<number>(20);
  const [predictions, setPredictions] = React.useState<PredictionRecord[]>([]);
  const [milestones, setMilestones] = React.useState<MilestoneStatusItem[]>([]);
  const [milestonePreds, setMilestonePreds] = React.useState<MilestonePredictionRecord[]>([]);
  const [milestoneChoices, setMilestoneChoices] = React.useState<Record<number, string>>({});
  const [milestoneBusy, setMilestoneBusy] = React.useState<number | null>(null);
  const [loadingState, setLoadingState] = React.useState(true);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [feedback, setFeedback] = React.useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);
  const [msFeedback, setMsFeedback] = React.useState<{
    tone: "success" | "error";
    text: string;
  } | null>(null);

  const applyResponse = React.useCallback(
    (res: Awaited<ReturnType<typeof fetchMyPredictions>>) => {
      setNextOpen(res.next_open);
      const validOpenOvers = res.open_overs ?? [res.next_open.over];
      setOpenOvers(validOpenOvers);
      if (res.overs_limit) setOversLimit(res.overs_limit);
      setPredictions(res.predictions);
      setMilestones(res.milestones ?? []);
      setMilestonePreds(res.milestone_predictions ?? []);
      setLoadError(null);
      setSelectedOver((prev) =>
        prev !== null && validOpenOvers.includes(prev) ? prev : res.next_open.over
      );
      setMilestoneChoices((prev) => {
        const next = { ...prev };
        for (const ms of res.milestones ?? []) {
          if (!next[ms.milestone_overs] && ms.buckets.length > 0) {
            next[ms.milestone_overs] = ms.buckets[1] ?? ms.buckets[0];
          }
        }
        return next;
      });
    },
    []
  );

  const retryLoad = React.useCallback(async () => {
    if (!token) return;
    setLoadingState(true);
    setLoadError(null);
    try {
      const res = await fetchMyPredictions(matchId, token);
      applyResponse(res);
    } catch (err: unknown) {
      setLoadError(
        err instanceof ApiError
          ? err.message
          : "Could not load prediction status from backend."
      );
    } finally {
      setLoadingState(false);
    }
  }, [matchId, token, applyResponse]);

  React.useEffect(() => {
    if (!token) return;
    let active = true;
    fetchMyPredictions(matchId, token)
      .then((res) => {
        if (!active) return;
        applyResponse(res);
      })
      .catch((err: unknown) => {
        if (!active) return;
        setLoadError(
          err instanceof ApiError
            ? err.message
            : "Could not load prediction status from backend."
        );
      })
      .finally(() => {
        if (active) setLoadingState(false);
      });
    return () => {
      active = false;
    };
  }, [matchId, token, lastSeq, applyResponse]);

  const activeTargetOver = selectedOver ?? nextOpen?.over ?? null;
  const activeInnings = nextOpen?.innings ?? null;
  const alreadyPredictedSelectedOver =
    activeInnings !== null &&
    activeTargetOver !== null &&
    predictions.some(
      (p) => p.innings === activeInnings && p.over === activeTargetOver
    );

  const noOpenOvers = !loadingState && !loadError && openOvers.length === 0;
  const scoredOverCount = predictions.filter((p) => p.is_scored).length;
  const scoredMsCount = milestonePreds.filter((p) => p.is_scored).length;
  const exactHits =
    predictions.filter((p) => p.is_scored && p.points === 10).length +
    milestonePreds.filter((p) => p.is_scored && p.points === 20).length;
  const totalPredPoints =
    userPoints ??
    predictions.reduce((sum, p) => sum + (p.is_scored ? p.points : 0), 0) +
      milestonePreds.reduce((sum, p) => sum + (p.is_scored ? p.points : 0), 0);
  const trackingBucket = liveBucketForRuns(currentOverRuns);
  const overProgressPct = Math.min(100, Math.round((currentOverLegalBalls / 6) * 100));
  const overEndingSoon =
    typeof currentOverNumber === "number" && currentOverLegalBalls >= 4;

  // Clear stale error/lock banner automatically when the open over advances.
  const prevOpenKeyRef = React.useRef("");
  React.useEffect(() => {
    if (!nextOpen) return;
    const key = `${nextOpen.innings}-${nextOpen.over}`;
    if (prevOpenKeyRef.current && prevOpenKeyRef.current !== key) {
      setFeedback((prev) => (prev?.tone === "error" ? null : prev));
    }
    prevOpenKeyRef.current = key;
  }, [nextOpen]);

  const handleSubmit = async () => {
    if (!token || !activeInnings || !activeTargetOver || noOpenOvers) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await submitPrediction(
        matchId,
        {
          innings: activeInnings,
          over: activeTargetOver,
          bucket: selectedBucket,
        },
        token
      );
      setFeedback({
        tone: "success",
        text: `Locked in "${selectedBucket}" for Innings ${activeInnings}, Over ${activeTargetOver}.`,
      });
      const updated = await fetchMyPredictions(matchId, token);
      applyResponse(updated);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setFeedback({ tone: "error", text: err.message });
      } else {
        setFeedback({
          tone: "error",
          text: "Could not submit prediction. Check connection and try again.",
        });
      }
      // Re-sync open over immediately so the user never gets stuck on a stale closed over.
      const synced = await fetchMyPredictions(matchId, token).catch(() => null);
      if (synced) applyResponse(synced);
    } finally {
      setSubmitting(false);
    }
  };

  const handleMilestoneSubmit = async (ms: MilestoneStatusItem) => {
    if (!token) return;
    const chosenBucket = milestoneChoices[ms.milestone_overs] ?? ms.buckets[0];
    setMilestoneBusy(ms.milestone_overs);
    setMsFeedback(null);
    try {
      await submitMilestonePrediction(
        matchId,
        {
          innings: ms.innings,
          milestone_overs: ms.milestone_overs,
          bucket: chosenBucket,
        },
        token
      );
      setMsFeedback({
        tone: "success",
        text: `Locked in "${chosenBucket}" for Innings ${ms.innings}, ${ms.milestone_overs}-Over Score!`,
      });
      const updated = await fetchMyPredictions(matchId, token);
      applyResponse(updated);
    } catch (err: unknown) {
      setMsFeedback({
        tone: "error",
        text:
          err instanceof ApiError
            ? err.message
            : "Could not submit milestone prediction.",
      });
      const synced = await fetchMyPredictions(matchId, token).catch(() => null);
      if (synced) applyResponse(synced);
    } finally {
      setMilestoneBusy(null);
    }
  };

  if (!token) {
    return (
      <Card className="flex flex-col items-center gap-3 py-12 text-center">
        <AppIcon name="predict" size="xl" tone="highlight" />
        <p className="text-base font-bold text-ink">
          Sign in to predict overs &amp; 6/10/15/20-over scores
        </p>
        <p className="max-w-md text-xs text-ink-secondary">
          Over picks: <strong className="text-highlight">10 pts</strong> exact ·{" "}
          <strong className="text-accent">3 pts</strong> adjacent. Milestones (6, 10, 15, 20 ov):{" "}
          <strong className="text-highlight">20 pts</strong> exact ·{" "}
          <strong className="text-accent">8 pts</strong> adjacent.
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

  // Generate over chips 1..oversLimit so fans can clearly see locked past overs vs open upcoming overs.
  const allOverNumbers = Array.from({ length: oversLimit }, (_, i) => i + 1);

  return (
    <div className="space-y-6">
      {/* Live Over Tracker & Quick Stats */}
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
              {overEndingSoon && nextOpen && !alreadyPredictedSelectedOver && (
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
              <span className="text-xs font-normal text-ink-muted">
                /{scoredOverCount + scoredMsCount}
              </span>
            </p>
          </div>
        </Card>
      </div>

      {/* Mode Switcher: Every Over vs 6/10/15/20-Over Milestones */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setMode("over")}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
              mode === "over"
                ? "border-highlight bg-highlight text-highlight-fg"
                : "border-border bg-surface text-ink-secondary hover:border-highlight/40 hover:text-ink"
            }`}
          >
            Every Over Prediction
          </button>
          <button
            type="button"
            onClick={() => setMode("milestones")}
            className={`cursor-pointer rounded-xl border px-4 py-2 text-xs font-bold transition-colors ${
              mode === "milestones"
                ? "border-accent bg-accent text-accent-fg"
                : "border-border bg-surface text-ink-secondary hover:border-accent/40 hover:text-ink"
            }`}
          >
            6 · 10 · 15 · 20 Overs Score
          </button>
        </div>

        <Link
          href="/profile"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-accent hover:underline"
        >
          <AppIcon name="user" size="xs" />
          Full Prediction History in Profile →
        </Link>
      </div>

      {/* EVERY-OVER PREDICTION CARD */}
      {mode === "over" && (
        <Card className="space-y-5 p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-highlight/30 bg-highlight/10 text-highlight">
                <AppIcon name="predict" size="md" />
              </span>
              <div>
                <h2 className="text-base font-bold text-ink">
                  {loadingState
                    ? "Loading next open over..."
                    : loadError
                      ? "Unable to load predictions"
                      : activeInnings === null || activeTargetOver === null
                        ? "Predictions unavailable"
                        : noOpenOvers
                          ? `Innings ${activeInnings} predictions closed`
                          : `Predict Innings ${activeInnings}, Over ${activeTargetOver}`}
                </h2>
                <p className="text-xs text-ink-secondary">
                  {loadError
                    ? "The backend predictions endpoint returned an error. Ensure migrations are applied."
                    : "Past and started overs are locked automatically. Pick any upcoming over below."}
                </p>
              </div>
            </div>

            <Badge
              variant={
                loadingState
                  ? "neutral"
                  : loadError || noOpenOvers
                    ? "wicket"
                    : alreadyPredictedSelectedOver
                      ? "accent"
                      : "highlight"
              }
            >
              <AppIcon
                name={
                  loadError
                    ? "alertCircle"
                    : alreadyPredictedSelectedOver
                      ? "checkCircle"
                      : noOpenOvers
                        ? "lock"
                        : "clock"
                }
                size="xs"
              />
              {loadingState
                ? "Syncing..."
                : loadError
                  ? "Error"
                  : noOpenOvers
                    ? "Closed"
                    : alreadyPredictedSelectedOver
                      ? "Submitted"
                      : "Open Now"}
            </Badge>
          </div>

          {loadError && (
            <div
              role="alert"
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-danger/40 bg-danger/10 p-3.5 text-xs text-danger"
            >
              <span className="inline-flex items-center gap-2 font-medium">
                <AppIcon name="alertCircle" size="xs" />
                {loadError}
              </span>
              <Button variant="secondary" size="sm" onClick={() => void retryLoad()}>
                <AppIcon name="refresh" size="xs" />
                Retry
              </Button>
            </div>
          )}

          {/* Over Picker Strip — past overs visibly LOCKED, upcoming overs selectable */}
          {!loadingState && (
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                Select Upcoming Over (Locked overs cannot be predicted)
              </p>
              <div className="flex flex-wrap gap-1.5">
                {allOverNumbers.map((ov) => {
                  const isOpen = openOvers.includes(ov);
                  const isSelected = activeTargetOver === ov && isOpen;
                  const alreadyPicked =
                    activeInnings !== null &&
                    predictions.some((p) => p.innings === activeInnings && p.over === ov);
                  return (
                    <button
                      key={ov}
                      type="button"
                      disabled={!isOpen}
                      title={
                        !isOpen
                          ? `Over ${ov} is locked (already started or completed)`
                          : alreadyPicked
                            ? `Over ${ov} — already predicted`
                            : `Predict Over ${ov}`
                      }
                      onClick={() => {
                        setSelectedOver(ov);
                        setFeedback(null);
                      }}
                      className={`inline-flex h-8 min-w-9 cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 font-mono text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        isSelected
                          ? "border-highlight bg-highlight text-highlight-fg"
                          : alreadyPicked && isOpen
                            ? "border-accent/50 bg-accent/15 text-accent"
                            : isOpen
                              ? "border-border bg-elevated/60 text-ink hover:border-highlight/50"
                              : "border-border/60 bg-surface text-ink-muted line-through"
                      }`}
                    >
                      {ov}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-3">
            {BUCKETS.map((b) => {
              const active = selectedBucket === b.value;
              return (
                <motion.button
                  key={b.value}
                  type="button"
                  whileTap={{ scale: 0.97 }}
                  disabled={loadingState || noOpenOvers || alreadyPredictedSelectedOver || submitting}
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
              disabled={
                loadingState ||
                noOpenOvers ||
                alreadyPredictedSelectedOver ||
                activeInnings === null ||
                activeTargetOver === null
              }
              onClick={handleSubmit}
            >
              <AppIcon name="predict" size="xs" />
              {loadingState
                ? "Syncing..."
                : alreadyPredictedSelectedOver
                  ? "Prediction Locked In"
                  : "Lock Prediction"}
            </Button>
          </div>
        </Card>
      )}

      {/* 6 / 10 / 15 / 20 OVERS MILESTONE PREDICTIONS */}
      {mode === "milestones" && (
        <div className="space-y-4">
          {msFeedback && (
            <div
              role={msFeedback.tone === "error" ? "alert" : "status"}
              className={`flex items-start gap-2 rounded-xl border p-3 text-xs font-medium ${
                msFeedback.tone === "success"
                  ? "border-accent/40 bg-accent/10 text-accent"
                  : "border-danger/40 bg-danger/10 text-danger"
              }`}
            >
              <AppIcon
                name={msFeedback.tone === "success" ? "checkCircle" : "alertCircle"}
                size="xs"
                className="mt-0.5"
              />
              <span>{msFeedback.text}</span>
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            {milestones.map((ms) => {
              const userPick = ms.user_prediction;
              const selected = milestoneChoices[ms.milestone_overs] ?? ms.buckets[0];
              const isDisabled = ms.is_locked || Boolean(userPick) || milestoneBusy === ms.milestone_overs;
              return (
                <Card key={ms.milestone_overs} className="flex flex-col gap-4 p-5">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="font-mono text-xs font-bold uppercase tracking-wider text-accent">
                        Innings {ms.innings} · {ms.milestone_overs} Overs
                      </p>
                      <h3 className="text-base font-extrabold text-ink">{ms.label}</h3>
                      <p className="mt-0.5 text-[11px] text-ink-muted">
                        Current: <span className="font-mono font-bold text-ink">{ms.current_runs}</span> ({ms.current_overs} ov)
                      </p>
                    </div>
                    <Badge
                      variant={
                        userPick?.is_scored
                          ? userPick.points === 20
                            ? "accent"
                            : userPick.points === 8
                              ? "highlight"
                              : "wicket"
                          : userPick
                            ? "accent"
                            : ms.is_locked
                              ? "neutral"
                              : "highlight"
                      }
                    >
                      {userPick?.is_scored
                        ? `+${userPick.points} pts`
                        : userPick
                          ? "Submitted"
                          : ms.is_locked
                            ? "Locked"
                            : "Open"}
                    </Badge>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    {ms.buckets.map((bucket) => {
                      const isPicked = userPick ? userPick.bucket === bucket : selected === bucket;
                      return (
                        <button
                          key={bucket}
                          type="button"
                          disabled={isDisabled}
                          onClick={() =>
                            setMilestoneChoices((prev) => ({
                              ...prev,
                              [ms.milestone_overs]: bucket,
                            }))
                          }
                          className={`cursor-pointer rounded-xl border px-2 py-3 text-center font-mono text-xs font-extrabold transition-colors disabled:cursor-not-allowed disabled:opacity-65 ${
                            isPicked
                              ? "border-accent bg-accent/15 text-accent"
                              : "border-border bg-elevated/60 text-ink-secondary hover:border-accent/40"
                          }`}
                        >
                          {bucket}
                        </button>
                      );
                    })}
                  </div>

                  {userPick?.is_scored ? (
                    <p className="rounded-lg border border-border bg-elevated/50 px-3 py-2 text-xs text-ink-secondary">
                      Actual score: <strong className="font-mono text-ink">{userPick.actual_runs}</strong> ({userPick.actual_bucket}) · Your pick: <strong className="font-mono text-ink">{userPick.bucket}</strong>
                    </p>
                  ) : ms.is_locked && !userPick ? (
                    <p className="text-[11px] text-ink-muted">{ms.lock_reason}</p>
                  ) : null}

                  <div className="mt-auto flex items-center justify-between gap-2 border-t border-border pt-3">
                    <span className="text-[11px] text-ink-muted">
                      Exact <strong className="text-highlight">20</strong> · Adj{" "}
                      <strong className="text-accent">8</strong> pts
                    </span>
                    <Button
                      variant={userPick ? "secondary" : "primary"}
                      size="sm"
                      disabled={isDisabled}
                      isLoading={milestoneBusy === ms.milestone_overs}
                      onClick={() => void handleMilestoneSubmit(ms)}
                    >
                      <AppIcon name={userPick ? "checkCircle" : "lock"} size="xs" />
                      {userPick ? "Locked In" : ms.is_locked ? "Locked" : "Lock Pick"}
                    </Button>
                  </div>
                </Card>
              );
            })}
          </div>
        </div>
      )}

      {/* Fan's prediction history for this match */}
      <Card className="overflow-hidden p-0">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-ink-secondary">
            Your Match Predictions ({predictions.length + milestonePreds.length})
          </h3>
          <Link href="/profile" className="text-[11px] font-semibold text-accent hover:underline">
            All Matches History →
          </Link>
        </div>
        {predictions.length === 0 && milestonePreds.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-ink-muted">
            No predictions submitted for this match yet.
          </p>
        ) : (
          <div className="divide-y divide-border">
            {milestonePreds.map((mp) => (
              <div
                key={`ms-${mp.id}`}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-3">
                  <AppIcon
                    name={
                      !mp.is_scored
                        ? "clock"
                        : mp.points === 20
                          ? "checkCircle"
                          : mp.points === 8
                            ? "award"
                            : "xCircle"
                    }
                    size="sm"
                    tone={
                      !mp.is_scored
                        ? "muted"
                        : mp.points === 20
                          ? "accent"
                          : mp.points === 8
                            ? "highlight"
                            : "danger"
                    }
                  />
                  <div>
                    <p className="text-sm font-bold text-ink">
                      Innings {mp.innings} · {mp.milestone_overs}-Over Score{" "}
                      <span className="ml-1 rounded bg-accent/15 px-1.5 py-0.5 text-[10px] font-bold text-accent">
                        MILESTONE
                      </span>
                    </p>
                    <p className="font-mono text-xs text-ink-secondary">
                      Predicted: {mp.bucket}
                      {mp.is_scored && mp.actual_runs !== null
                        ? ` · Actual: ${mp.actual_runs} (${mp.actual_bucket})`
                        : ""}
                    </p>
                  </div>
                </div>

                {mp.is_scored ? (
                  <Badge
                    variant={
                      mp.points === 20
                        ? "accent"
                        : mp.points === 8
                          ? "highlight"
                          : "wicket"
                    }
                  >
                    +{mp.points} pts
                  </Badge>
                ) : (
                  <Badge variant="neutral">Pending</Badge>
                )}
              </div>
            ))}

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
                      {p.is_scored && p.actual_runs !== null && p.actual_runs !== undefined
                        ? ` · Actual: ${p.actual_runs} (${p.actual_bucket})`
                        : ""}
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
