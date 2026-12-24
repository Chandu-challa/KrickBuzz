"use client";

import * as React from "react";
import { resolveWsUrl } from "@/lib/config";
import { fetchBallsSince } from "@/services/matches";
import type { BallEvent } from "@/types/match";
import type {
  ChatMessageItem,
  CommentaryUpdateEvent,
  LeaderboardEntry,
} from "@/types/social";

export type SocketStatus = "connecting" | "live" | "reconnecting" | "offline";

export interface BallMeta {
  /** True while draining server replay before the "ready" frame — suppresses celebration popups. */
  isReplay: boolean;
}

interface UseMatchSocketOptions {
  matchId: string;
  initialLastSeq: number;
  enabled: boolean;
  onBall: (ball: BallEvent, meta: BallMeta) => void;
  onGapRecovered?: (balls: BallEvent[]) => void;
  onLeaderboard?: (entries: LeaderboardEntry[]) => void;
  onChatMessage?: (message: ChatMessageItem) => void;
  onCommentary?: (update: CommentaryUpdateEvent) => void;
}

/**
 * Resilient Django Channels WebSocket hook for /ws?matchId={id}&since={seq}.
 *
 * Guarantees:
 * - Sends last processed seq on every connect/reconnect for server-side replay.
 * - Deduplicates incoming deliveries using lastSeqRef (seq <= lastSeq ignored).
 * - Detects unexpected gaps (seq > lastSeq + 1) and triggers REST catch-up.
 * - Reconnects with exponential backoff + random jitter (prevents thundering herd).
 */
export function useMatchSocket({
  matchId,
  initialLastSeq,
  enabled,
  onBall,
  onGapRecovered,
  onLeaderboard,
  onChatMessage,
  onCommentary,
}: UseMatchSocketOptions): { status: SocketStatus } {
  const [status, setStatus] = React.useState<SocketStatus>("connecting");

  const lastSeqRef = React.useRef(initialLastSeq);
  const onBallRef = React.useRef(onBall);
  const onGapRef = React.useRef(onGapRecovered);
  const onLeaderboardRef = React.useRef(onLeaderboard);
  const onChatRef = React.useRef(onChatMessage);
  const onCommentaryRef = React.useRef(onCommentary);

  React.useEffect(() => {
    lastSeqRef.current = Math.max(lastSeqRef.current, initialLastSeq);
  }, [initialLastSeq]);

  React.useEffect(() => {
    onBallRef.current = onBall;
    onGapRef.current = onGapRecovered;
    onLeaderboardRef.current = onLeaderboard;
    onChatRef.current = onChatMessage;
    onCommentaryRef.current = onCommentary;
  }, [onBall, onGapRecovered, onLeaderboard, onChatMessage, onCommentary]);

  React.useEffect(() => {
    if (!enabled) return;

    let unmounted = false;
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let attempt = 0;
    let gapInFlight = false;

    const scheduleReconnect = () => {
      if (unmounted) return;
      attempt += 1;
      // Exponential backoff (500ms -> 1s -> 2s -> 4s -> max 10s) + jitter.
      const base = Math.min(10000, 500 * Math.pow(2, attempt - 1));
      const jitter = Math.random() * 400;
      setStatus(attempt >= 5 ? "offline" : "reconnecting");
      reconnectTimer = window.setTimeout(connect, base + jitter);
    };

    const handleGap = async (fromSeq: number) => {
      if (gapInFlight) return;
      gapInFlight = true;
      try {
        const res = await fetchBallsSince(matchId, fromSeq);
        if (unmounted || res.balls.length === 0) return;
        const newest = res.balls[res.balls.length - 1];
        lastSeqRef.current = Math.max(lastSeqRef.current, newest.seq);
        if (onGapRef.current) {
          onGapRef.current(res.balls);
        } else {
          for (const b of res.balls) onBallRef.current(b, { isReplay: true });
        }
      } catch {
        // Next reconnect will replay from lastSeqRef.current.
      } finally {
        gapInFlight = false;
      }
    };

    let isReplaying = true;

    const connect = () => {
      if (unmounted) return;
      isReplaying = true;
      const since = lastSeqRef.current;
      const url = `${resolveWsUrl()}/ws?matchId=${encodeURIComponent(matchId)}&since=${since}`;
      setStatus(attempt === 0 ? "connecting" : "reconnecting");

      try {
        ws = new WebSocket(url);
      } catch {
        scheduleReconnect();
        return;
      }

      ws.onopen = () => {
        if (unmounted) return;
        attempt = 0;
        setStatus("live");
      };

      ws.onmessage = (event) => {
        if (unmounted) return;
        try {
          const data = JSON.parse(event.data) as {
            type?: string;
            seq?: number;
            last_seq?: number;
          };

          if (data.type === "ready") {
            isReplaying = false;
            if (typeof data.last_seq === "number") {
              lastSeqRef.current = Math.max(lastSeqRef.current, data.last_seq);
            }
            setStatus("live");
            return;
          }

          if (data.type === "ball" && typeof data.seq === "number") {
            const incomingSeq = data.seq;
            // Idempotency guard: ignore duplicates or older replayed events.
            if (incomingSeq <= lastSeqRef.current) return;

            // Gap detection: if a sequence number was skipped, fetch missing balls via REST.
            if (incomingSeq > lastSeqRef.current + 1) {
              void handleGap(lastSeqRef.current);
              return;
            }

            lastSeqRef.current = incomingSeq;
            onBallRef.current(data as BallEvent, { isReplay: isReplaying });
            return;
          }

          if (data.type === "leaderboard" && "leaderboard" in data) {
            onLeaderboardRef.current?.(
              (data as { leaderboard: LeaderboardEntry[] }).leaderboard
            );
            return;
          }

          if (data.type === "chat" && "id" in data) {
            onChatRef.current?.(data as ChatMessageItem);
            return;
          }

          if (data.type === "commentary" && typeof data.seq === "number") {
            onCommentaryRef.current?.(data as CommentaryUpdateEvent);
          }
        } catch {
          // Ignore malformed frames safely.
        }
      };

      ws.onclose = () => {
        if (!unmounted) scheduleReconnect();
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      unmounted = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (ws) {
        ws.onclose = null;
        ws.close();
      }
    };
  }, [matchId, enabled]);

  return { status };
}
