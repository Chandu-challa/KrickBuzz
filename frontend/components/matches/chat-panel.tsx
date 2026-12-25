"use client";

import * as React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError } from "@/services/api";
import { postChatMessage } from "@/services/social";
import type { ChatMessageItem } from "@/types/social";

interface ChatPanelProps {
  matchId: string;
  messages: ChatMessageItem[];
  token: string | null;
  onMessageAccepted: (msg: ChatMessageItem) => void;
}

const QUICK_CHEERS = [
  "What a shot!",
  "Massive SIX!",
  "Huge wicket!",
  "Great bowling!",
];

export function ChatPanel({
  matchId,
  messages,
  token,
  onMessageAccepted,
}: ChatPanelProps) {
  const [text, setText] = React.useState("");
  const [sending, setSending] = React.useState(false);
  const [error, setError] = React.useState<{ code?: number; text: string } | null>(null);
  const endRef = React.useRef<HTMLDivElement | null>(null);

  React.useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!token || !text.trim() || sending) return;
    setSending(true);
    setError(null);
    try {
      const res = await postChatMessage(matchId, text.trim(), token);
      onMessageAccepted(res.message);
      setText("");
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setError({ code: err.status, text: err.message });
      } else {
        setError({ text: "Could not send message. Please try again." });
      }
    } finally {
      setSending(false);
    }
  };

  return (
    <Card className="flex flex-col overflow-hidden p-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-5 py-3.5">
        <div className="flex items-center gap-2">
          <AppIcon name="chat" size="md" tone="accent" />
          <h2 className="text-sm font-bold uppercase tracking-wider text-ink">
            Moderated Fan Chat
          </h2>
        </div>
        <span className="text-[11px] text-ink-muted">
          Limit: 5 msgs / 10s · Auto-moderated
        </span>
      </div>

      {/* Messages feed */}
      <div className="max-h-[380px] min-h-[240px] space-y-2.5 overflow-y-auto p-4 sm:p-5">
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[180px] flex-col items-center justify-center gap-2 text-center">
            <AppIcon name="chatSquare" size="xl" tone="muted" />
            <p className="text-sm font-semibold text-ink">Start the conversation</p>
            <p className="text-xs text-ink-muted">
              Keep it respectful — abusive messages are rejected with HTTP 422.
            </p>
          </div>
        ) : (
          messages.map((m) => {
            const initials = (m.user_name || "F")
              .split(" ")
              .map((w) => w[0])
              .join("")
              .slice(0, 2)
              .toUpperCase();
            return (
              <motion.div
                key={m.id}
                initial={{ y: 6 }}
                animate={{ y: 0 }}
                transition={{ duration: 0.16 }}
                className="flex items-start gap-2.5 rounded-xl border border-border bg-elevated/60 px-3.5 py-2.5"
              >
                <span
                  aria-hidden="true"
                  className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-[11px] font-extrabold ${
                    m.user_role === "ADMIN"
                      ? "bg-highlight/20 text-highlight ring-1 ring-highlight/40"
                      : "bg-accent/15 text-accent ring-1 ring-accent/35"
                  }`}
                >
                  {initials}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-ink">{m.user_name}</span>
                      {m.user_role === "ADMIN" && (
                        <Badge variant="highlight" className="px-1.5 py-0 text-[9.5px]">
                          ADMIN
                        </Badge>
                      )}
                    </div>
                    <span className="font-mono text-[10px] text-ink-muted">
                      {new Date(m.created_at).toLocaleTimeString([], {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </span>
                  </div>
                  <p className="mt-1 text-sm leading-relaxed text-ink-secondary">
                    {m.text}
                  </p>
                </div>
              </motion.div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      {/* Feedback Banner (422 Moderation / 429 Rate Limit) */}
      {error && (
        <div
          role="alert"
          className="mx-4 mb-3 flex items-start gap-2 rounded-xl border border-danger/40 bg-danger/10 p-3 text-xs font-medium text-danger sm:mx-5"
        >
          <AppIcon name="alertCircle" size="xs" className="mt-0.5" />
          <span>
            {error.code === 422
              ? `Blocked (HTTP 422): ${error.text}`
              : error.code === 429
                ? `Slow down (HTTP 429): ${error.text}`
                : error.text}
          </span>
        </div>
      )}

      {/* Composer */}
      <div className="border-t border-border bg-surface/80 p-4">
        {!token ? (
          <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-ink-secondary">
            <span>Sign in to post messages in live fan chat.</span>
            <Link href="/login">
              <Button variant="primary" size="sm">
                Sign In
              </Button>
            </Link>
          </div>
        ) : (
          <div className="space-y-2.5">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHEERS.map((cheer) => (
                <button
                  key={cheer}
                  type="button"
                  onClick={() => setText(cheer)}
                  className="cursor-pointer rounded-full border border-border bg-elevated/70 px-2.5 py-1 text-[11px] font-medium text-ink-secondary transition-colors hover:border-accent/50 hover:text-accent"
                >
                  {cheer}
                </button>
              ))}
            </div>
            <form onSubmit={handleSend} className="flex gap-2">
              <input
                type="text"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={500}
                placeholder="Cheer your team..."
                aria-label="Chat message"
                className="h-11 flex-1 rounded-xl border border-border bg-canvas px-4 text-sm text-ink placeholder:text-ink-muted focus:border-accent focus:outline-none"
              />
              <Button
                type="submit"
                variant="primary"
                size="md"
                isLoading={sending}
                disabled={!text.trim()}
                aria-label="Send chat message"
              >
                <AppIcon name="send" size="xs" />
                <span className="hidden sm:inline">Send</span>
              </Button>
            </form>
            {text.length >= 420 && (
              <p className="text-right font-mono text-[10px] text-ink-muted">
                {text.length}/500
              </p>
            )}
          </div>
        )}
      </div>
    </Card>
  );
}
