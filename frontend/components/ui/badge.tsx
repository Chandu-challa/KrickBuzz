import * as React from "react";
import { cn } from "@/lib/utils";

type BadgeVariant = "live" | "accent" | "highlight" | "wicket" | "neutral";

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement> {
  variant?: BadgeVariant;
}

const variantStyles: Record<BadgeVariant, string> = {
  live: "bg-accent/15 text-accent border border-accent/35",
  accent: "bg-accent/15 text-accent border border-accent/30",
  highlight: "bg-highlight/15 text-highlight border border-highlight/30",
  wicket: "bg-danger/15 text-danger border border-danger/30",
  neutral: "bg-elevated text-ink-secondary border border-border",
};

export function Badge({
  className,
  variant = "neutral",
  children,
  ...props
}: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wider",
        variantStyles[variant],
        className
      )}
      {...props}
    >
      {variant === "live" && (
        <span
          className="kb-live-dot h-1.5 w-1.5 rounded-full bg-accent"
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
