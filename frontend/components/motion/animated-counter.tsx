"use client";

import * as React from "react";
import { animate, useReducedMotion } from "framer-motion";

interface AnimatedCounterProps {
  value: number;
  className?: string;
}

/**
 * Smooth numeric roll for live scoreboard totals & KPI counters.
 * Immediately renders exact value under prefers-reduced-motion.
 */
export function AnimatedCounter({ value, className }: AnimatedCounterProps) {
  const reducedMotion = useReducedMotion();
  const [display, setDisplay] = React.useState(value);
  const prevRef = React.useRef(value);

  React.useEffect(() => {
    const from = prevRef.current;
    prevRef.current = value;

    if (reducedMotion || from === value) {
      const frame = window.requestAnimationFrame(() => setDisplay(value));
      return () => window.cancelAnimationFrame(frame);
    }

    const controls = animate(from, value, {
      duration: 0.36,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });

    return () => controls.stop();
  }, [value, reducedMotion]);

  return <span className={className}>{display}</span>;
}
