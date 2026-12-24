"use client";

import { AnimatePresence, motion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { celebrationOverlayVariants } from "@/lib/motion";
import type { BallEvent } from "@/types/match";

interface BroadcastEventOverlayProps {
  ball: BallEvent | null;
}

/**
 * Non-blocking sports broadcast celebration overlay for LIVE FOUR, SIX, and WICKET events.
 * Triggered ONLY on live deliveries (never during WebSocket reconnect replay).
 */
export function BroadcastEventOverlay({ ball }: BroadcastEventOverlayProps) {
  let config: {
    title: string;
    subtitle: string;
    icon: "wickets" | "bolt" | "sparkles";
    container: string;
    badge: string;
  } | null = null;

  if (ball?.is_wicket) {
    config = {
      title: "WICKET!",
      subtitle: `${ball.batter_name} · ${ball.wicket_type.replace("_", " ") || "OUT"}`,
      icon: "wickets",
      container:
        "border-[#FF5364]/60 bg-[#2A0E16]/92 shadow-[0_18px_50px_-10px_rgba(255,83,100,0.45)]",
      badge: "bg-[#FF5364] text-white",
    };
  } else if (ball?.batter_runs === 6) {
    config = {
      title: "MASSIVE SIX!",
      subtitle: `${ball.batter_name} launches it over the rope`,
      icon: "sparkles",
      container:
        "border-[#F5B942]/60 bg-[#241B08]/92 shadow-[0_18px_50px_-10px_rgba(245,185,66,0.45)]",
      badge: "bg-[#F5B942] text-[#211500]",
    };
  } else if (ball?.batter_runs === 4) {
    config = {
      title: "FOUR!",
      subtitle: `${ball.batter_name} finds the boundary`,
      icon: "bolt",
      container:
        "border-[#00D68F]/60 bg-[#06241B]/92 shadow-[0_18px_50px_-10px_rgba(0,214,143,0.45)]",
      badge: "bg-[#00D68F] text-[#031C14]",
    };
  }

  return (
    <div
      aria-live="assertive"
      aria-atomic="true"
      className="pointer-events-none fixed bottom-6 left-1/2 z-40 w-[min(92vw,380px)] -translate-x-1/2 sm:bottom-8"
    >
      <AnimatePresence mode="wait">
        {config && ball && (
          <motion.div
            key={ball.seq}
            variants={celebrationOverlayVariants}
            initial="initial"
            animate="animate"
            exit="exit"
            className={`flex items-center gap-3.5 rounded-2xl border px-4 py-3 backdrop-blur-xl ${config.container}`}
          >
            <span
              className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${config.badge}`}
            >
              <AppIcon name={config.icon} size="lg" />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <p className="text-lg font-extrabold tracking-tight text-white">
                  {config.title}
                </p>
                <span className="font-mono text-[10px] text-white/65">
                  #{ball.seq}
                </span>
              </div>
              <p className="truncate text-xs text-white/85">{config.subtitle}</p>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
