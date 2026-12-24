/**
 * Shared Motion for React (framer-motion) presets for KRIKBUZZ LIVE.
 *
 * Critical technical rule:
 * - Above-the-fold SSR content must NEVER trap at opacity:0 before hydration.
 * - Use GPU-composited transform, opacity, clip-path, and subtle filter only.
 */

import type { Transition, Variants } from "framer-motion";

export const BROADCAST_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

export const SNAP_SPRING: Transition = {
  type: "spring",
  stiffness: 380,
  damping: 32,
  mass: 0.9,
};

/** Safe entrance variant that keeps SSR content visible immediately. */
export const safeRevealUp: Variants = {
  hidden: { opacity: 1, y: 18 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.42, ease: BROADCAST_EASE },
  },
};

/** Split-word reveal used on hero headlines. */
export const wordReveal: Variants = {
  hidden: { opacity: 1, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.48, ease: BROADCAST_EASE },
  },
};

export const staggerGroup: Variants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.06,
      delayChildren: 0.04,
    },
  },
};

/** Lightweight panel swap inside tabs / internal sections. */
export const tabPanelVariants: Variants = {
  initial: { opacity: 0.88, y: 8 },
  animate: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.22, ease: BROADCAST_EASE },
  },
  exit: {
    opacity: 0,
    y: -6,
    transition: { duration: 0.14, ease: "easeIn" },
  },
};

/** Crisp non-blocking broadcast celebration overlay animation. */
export const celebrationOverlayVariants: Variants = {
  initial: { opacity: 0, scale: 0.9, y: 12 },
  animate: {
    opacity: 1,
    scale: 1,
    y: 0,
    transition: { type: "spring", stiffness: 420, damping: 26 },
  },
  exit: {
    opacity: 0,
    scale: 1.04,
    y: -10,
    transition: { duration: 0.24, ease: "easeIn" },
  },
};
