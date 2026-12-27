"use client";

import * as React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askMatch } from "@/services/social";

interface AskEntry {
  id: string;
  question: string;
  answer: string;
  source: string;
  createdAt: string;
}

const STARTER_QUESTIONS = [
  "How many runs has the team scored?",
  "Ground info, highest chase & highest team score?",
  "Who leads the points table?",
  "Who is the top scorer?",
  "What happened on the last ball?",
  "What is the weather at the stadium?",
];

function sourceLabel(source: string): { label: string; variant: "accent" | "highlight" | "neutral" } {
  if (source === "gemini") return { label: "Gemini AI", variant: "accent" };
  if (source === "grounded_fallback") {
    return { label: "Verified DB Fallback", variant: "highlight" };
  }
  return { label: source, variant: "neutral" };
}

export function AskMatchPanel({ matchId }: { matchId: string }) {
  const [question, setQuestion] = React.useState("");
  const [entries, setEntries] = React.useState<AskEntry[]>([]);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const nextIdRef = React.useRef(1);

  const submitQuestion = async (raw: string) => {
    const cleaned = raw.trim();
    if (!cleaned || loading) return;

    setLoading(true);
    setError(null);
    try {
      const res = await askMatch(matchId, cleaned);
      const id = `ask-${nextIdRef.current}`;
      nextIdRef.current += 1;
      const entry: AskEntry = {
        id,
        question: cleaned,
        answer: res.answer,
        source: res.source,
        createdAt: new Date().toLocaleTimeString([], {
          hour: "2-digit",
          minute: "2-digit",
        }),
      };
      setEntries((prev) => [entry, ...prev]);
      setQuestion("");
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Ask the Match could not answer right now. Please try again."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    void submitQuestion(question);
  };

  return (
    <div className="space-y-4">
      <Card className="space-y-4 p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-accent/30 bg-accent/12 text-accent">
              <AppIcon name="bot" size="md" />
            </span>
            <div>
              <h2 className="text-base font-bold text-ink">Ask the Match AI</h2>
              <p className="text-xs text-ink-secondary">
                Answers strictly from verified PostgreSQL match state. Unavailable facts (weather, crowd, toss, career stats) are explicitly refused.
              </p>
            </div>
          </div>
          <Badge variant="highlight">
            <AppIcon name="shieldCheck" size="xs" />
            Grounded Q&amp;A
          </Badge>
        </div>

        {/* Starter chips */}
        <div className="flex flex-wrap gap-2">
          {STARTER_QUESTIONS.map((chip) => (
            <button
              key={chip}
              type="button"
              disabled={loading}
              onClick={() => void submitQuestion(chip)}
              className="cursor-pointer rounded-full border border-border bg-elevated/70 px-3 py-1.5 text-left text-xs font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-accent disabled:cursor-not-allowed disabled:opacity-50"
            >
              {chip}
            </button>
          ))}
        </div>

        {/* Input form */}
        <form onSubmit={handleSubmit} className="flex flex-col gap-2.5 sm:flex-row">
          <label htmlFor="ask-match-input" className="sr-only">
            Ask a factual question about this match
          </label>
          <input
            id="ask-match-input"
            type="text"
            value={question}
            maxLength={400}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Ask about score, wickets, overs, run rate, batters, bowlers..."
            className="flex-1 rounded-xl border border-border bg-canvas px-4 py-2.5 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25"
          />
          <Button
            type="submit"
            variant="primary"
            isLoading={loading}
            disabled={!question.trim() || loading}
            className="sm:w-auto"
          >
            <AppIcon name="sparkles" size="xs" pulse={loading} />
            Ask AI
          </Button>
        </form>

        <AnimatePresence>
          {error && (
            <motion.div
              role="alert"
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs text-danger"
            >
              <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
              <span>{error}</span>
            </motion.div>
          )}

          {loading && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="flex items-center gap-2.5 rounded-xl border border-accent/25 bg-accent/8 px-4 py-3 text-xs font-medium text-accent"
            >
              <AppIcon name="sparkles" size="xs" pulse />
              Reading verified match snapshot from database...
            </motion.div>
          )}
        </AnimatePresence>
      </Card>

      {/* Answer history */}
      {entries.length === 0 && !loading ? (
        <Card className="flex flex-col items-center gap-2 py-10 text-center">
          <AppIcon name="chatSquare" size="lg" tone="muted" />
          <p className="text-sm font-semibold text-ink">No questions asked yet</p>
          <p className="max-w-md text-xs text-ink-muted">
            Click a starter prompt above or ask your own question. Try asking about the weather to verify how unsupported facts are handled.
          </p>
        </Card>
      ) : (
        <div className="space-y-3" aria-live="polite">
          <AnimatePresence initial={false}>
            {entries.map((item) => {
              const badge = sourceLabel(item.source);
              return (
                <motion.div
                  key={item.id}
                  initial={{ y: -8, opacity: 0.2 }}
                  animate={{ y: 0, opacity: 1 }}
                  transition={{ duration: 0.2, ease: "easeOut" }}
                >
                  <Card className="space-y-3 p-4 sm:p-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-semibold text-ink-secondary">
                        Q: <span className="text-ink">{item.question}</span>
                      </p>
                      <div className="flex items-center gap-2">
                        <Badge variant={badge.variant}>
                          <AppIcon
                            name={item.source === "gemini" ? "sparkles" : "database"}
                            size="xs"
                          />
                          {badge.label}
                        </Badge>
                        <span className="font-mono text-[10px] text-ink-muted">
                          {item.createdAt}
                        </span>
                      </div>
                    </div>
                    <p className="rounded-xl border border-border bg-elevated/50 p-3.5 text-sm leading-relaxed text-ink">
                      {item.answer}
                    </p>
                  </Card>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
