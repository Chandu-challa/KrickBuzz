"use client";

import * as React from "react";
import { motion, type HTMLMotionProps } from "framer-motion";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "ghost" | "highlight" | "danger";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps
  extends Omit<HTMLMotionProps<"button">, "ref" | "children"> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  isLoading?: boolean;
  shimmer?: boolean;
  children?: React.ReactNode;
}

const variantStyles: Record<ButtonVariant, string> = {
  primary:
    "bg-accent text-accent-fg hover:bg-accent-hover border border-transparent shadow-[0_8px_24px_-10px_rgba(0,214,143,0.45)]",
  secondary:
    "bg-elevated text-ink border border-border hover:border-accent/60 hover:text-accent",
  ghost:
    "bg-transparent text-ink-secondary border border-transparent hover:bg-elevated hover:text-ink",
  highlight:
    "bg-highlight text-highlight-fg border border-transparent hover:brightness-95",
  danger:
    "bg-danger text-danger-fg border border-transparent hover:brightness-95",
};

const sizeStyles: Record<ButtonSize, string> = {
  sm: "h-9 px-3.5 text-xs rounded-lg gap-1.5",
  md: "h-11 px-5 text-sm rounded-xl gap-2",
  lg: "h-12 px-6 text-sm sm:text-base rounded-xl gap-2",
};

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant = "primary",
      size = "md",
      isLoading = false,
      shimmer = false,
      disabled,
      children,
      type = "button",
      ...props
    },
    ref
  ) => {
    const isDisabled = disabled || isLoading;

    return (
      <motion.button
        ref={ref}
        type={type}
        disabled={isDisabled}
        whileHover={isDisabled ? undefined : { y: -1 }}
        whileTap={isDisabled ? undefined : { scale: 0.985 }}
        transition={{ duration: 0.16, ease: "easeOut" }}
        className={cn(
          "relative inline-flex cursor-pointer select-none items-center justify-center overflow-hidden font-semibold transition-all disabled:cursor-not-allowed disabled:opacity-60",
          shimmer && !isDisabled && "kb-shimmer-trigger",
          variantStyles[variant],
          sizeStyles[size],
          className
        )}
        {...props}
      >
        {shimmer && !isDisabled && (
          <span
            aria-hidden="true"
            className="kb-btn-shimmer pointer-events-none absolute inset-0 -translate-x-full"
          />
        )}
        {isLoading && (
          <Loader2
            className="relative z-10 h-4 w-4 animate-spin"
            aria-hidden="true"
          />
        )}
        <span className="relative z-10 inline-flex items-center gap-2">
          {children}
        </span>
      </motion.button>
    );
  }
);

Button.displayName = "Button";
