import * as React from "react";
import { cn } from "@/lib/utils";

type CardVariant = "default" | "elevated" | "interactive";

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  variant?: CardVariant;
}

const variantStyles: Record<CardVariant, string> = {
  default: "bg-surface border border-border",
  elevated: "bg-elevated border border-border",
  interactive:
    "bg-surface border border-border transition-colors hover:border-accent/60 hover:bg-elevated/80",
};

export function Card({
  className,
  variant = "default",
  ...props
}: CardProps) {
  return (
    <div
      className={cn("rounded-2xl p-5", variantStyles[variant], className)}
      {...props}
    />
  );
}
