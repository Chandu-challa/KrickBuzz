"use client";

import { motion, useReducedMotion } from "framer-motion";
import { BROADCAST_EASE } from "@/lib/motion";

/**
 * Reusable Next.js App Router route transition wrapper.
 * Placed in app/template.tsx (remounts cleanly on navigation without double-animating layout).
 * Starts visible-safe (never opacity:0 trap on SSR).
 */
export default function Template({ children }: { children: React.ReactNode }) {
  const reducedMotion = useReducedMotion();

  if (reducedMotion) {
    return <>{children}</>;
  }

  return (
    <motion.div
      initial={{ y: 8, scale: 0.996 }}
      animate={{ y: 0, scale: 1 }}
      transition={{ duration: 0.28, ease: BROADCAST_EASE }}
      className="min-h-full"
    >
      {children}
    </motion.div>
  );
}
