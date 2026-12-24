"use client";

import * as React from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { BrandLogo } from "@/components/ui/brand-logo";
import { BROADCAST_EASE } from "@/lib/motion";

const INTRO_SESSION_KEY = "krikbuzz-intro-seen";

/**
 * Short (~1.0s) branded stadium spotlight entry reveal shown ONCE per browser session.
 * - Click anywhere to skip immediately.
 * - Automatically bypassed under prefers-reduced-motion.
 * - Never blocks SSR content or WebSocket / REST initialization.
 */
export function EntryIntro() {
  const reducedMotion = useReducedMotion();
  const [visible, setVisible] = React.useState(false);

  React.useEffect(() => {
    if (reducedMotion) return;
    try {
      if (window.sessionStorage.getItem(INTRO_SESSION_KEY)) return;
      window.sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    } catch {
      return;
    }

    const startFrame = window.requestAnimationFrame(() => setVisible(true));
    const hideTimer = window.setTimeout(() => setVisible(false), 1050);
    return () => {
      window.cancelAnimationFrame(startFrame);
      window.clearTimeout(hideTimer);
    };
  }, [reducedMotion]);

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          role="presentation"
          onClick={() => setVisible(false)}
          initial={{ opacity: 1 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.38, ease: BROADCAST_EASE } }}
          className="fixed inset-0 z-50 flex cursor-pointer flex-col items-center justify-center overflow-hidden bg-[#081525]"
        >
          {/* Stadium spotlight radial pulse */}
          <motion.div
            aria-hidden="true"
            initial={{ scale: 0.7, opacity: 0.4 }}
            animate={{ scale: 1.35, opacity: 0.9 }}
            exit={{ scale: 1.6, opacity: 0 }}
            transition={{ duration: 0.9, ease: BROADCAST_EASE }}
            className="pointer-events-none absolute h-[520px] w-[520px] rounded-full bg-[radial-gradient(circle,rgba(0,214,143,0.28)_0%,rgba(245,185,66,0.08)_42%,rgba(8,21,37,0)_72%)]"
          />

          {/* Branded emblem reveal */}
          <motion.div
            initial={{ scale: 0.88, y: 12 }}
            animate={{ scale: 1, y: 0 }}
            exit={{ scale: 0.92, y: -140, opacity: 0 }}
            transition={{ duration: 0.55, ease: BROADCAST_EASE }}
            className="relative z-10 flex flex-col items-center gap-3"
          >
            <BrandLogo href={null} variant="dark" size="lg" glow />
            <div className="h-[2px] w-36 overflow-hidden rounded-full bg-white/10">
              <motion.div
                initial={{ x: "-100%" }}
                animate={{ x: "0%" }}
                transition={{ duration: 0.85, ease: BROADCAST_EASE }}
                className="h-full w-full bg-gradient-to-r from-[#00D68F] to-[#F5B942]"
              />
            </div>
            <span className="font-mono text-[10px] uppercase tracking-[0.25em] text-[#A9B8CA]">
              Live Broadcast Engine
            </span>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
