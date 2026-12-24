"use client";

import * as React from "react";
import { motion } from "framer-motion";
import {
  ICON_SIZES,
  ICON_STROKE_WIDTH,
  Icons,
  type IconName,
  type IconSize,
} from "@/lib/icons";
import { cn } from "@/lib/utils";

type IconTone =
  | "inherit"
  | "default"
  | "secondary"
  | "muted"
  | "accent"
  | "highlight"
  | "danger";

const toneClasses: Record<IconTone, string> = {
  inherit: "",
  default: "text-ink",
  secondary: "text-ink-secondary",
  muted: "text-ink-muted",
  accent: "text-accent",
  highlight: "text-highlight",
  danger: "text-danger",
};

interface AppIconProps {
  name: IconName;
  size?: IconSize;
  tone?: IconTone;
  spin?: boolean;
  pulse?: boolean;
  label?: string;
  className?: string;
}

/**
 * Shared icon wrapper enforcing consistent Lucide stroke width, scale,
 * Midnight Cricket color tokens, and accessibility defaults.
 */
export function AppIcon({
  name,
  size = "sm",
  tone = "inherit",
  spin = false,
  pulse = false,
  label,
  className,
}: AppIconProps) {
  const Icon = Icons[name];
  const px = ICON_SIZES[size];
  const decorative = !label;

  const node = (
    <Icon
      width={px}
      height={px}
      strokeWidth={ICON_STROKE_WIDTH}
      aria-hidden={decorative ? true : undefined}
      aria-label={label}
      className={cn(
        "shrink-0",
        toneClasses[tone],
        spin && "animate-spin",
        pulse && "kb-live-dot",
        className
      )}
    />
  );

  if (spin || pulse) {
    return (
      <motion.span className="inline-flex items-center justify-center">
        {node}
      </motion.span>
    );
  }

  return node;
}
