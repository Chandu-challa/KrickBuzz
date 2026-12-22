"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

export interface InputProps
  extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  hint?: string;
  leftIcon?: React.ReactNode;
  rightSlot?: React.ReactNode;
  /** Keep dark input styling when rendered on dark stadium overlays. */
  forceDark?: boolean;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  (
    {
      id,
      label,
      error,
      hint,
      leftIcon,
      rightSlot,
      className,
      forceDark = false,
      ...props
    },
    ref
  ) => {
    const generatedId = React.useId();
    const inputId = id ?? generatedId;
    const errorId = `${inputId}-error`;
    const hintId = `${inputId}-hint`;

    return (
      <div className="w-full space-y-1.5">
        {label && (
          <label
            htmlFor={inputId}
            className={cn(
              "block text-xs font-semibold uppercase tracking-wider",
              forceDark ? "text-[#A9B8CA]" : "text-ink-secondary"
            )}
          >
            {label}
          </label>
        )}

        <div className="relative flex items-center">
          {leftIcon && (
            <span
              className={cn(
                "pointer-events-none absolute left-3.5",
                forceDark ? "text-[#74869B]" : "text-ink-muted"
              )}
              aria-hidden="true"
            >
              {leftIcon}
            </span>
          )}

          <input
            ref={ref}
            id={inputId}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : hint ? hintId : undefined}
            className={cn(
              "h-11 w-full rounded-xl border px-3.5 text-sm transition-colors disabled:cursor-not-allowed disabled:opacity-60",
              forceDark
                ? "border-[#263B52] bg-[#081525]/80 text-white placeholder:text-[#74869B] focus:border-[#00D68F]"
                : "border-border bg-canvas text-ink placeholder:text-ink-muted focus:border-accent",
              error && "border-danger focus:border-danger",
              leftIcon && "pl-10",
              rightSlot && "pr-11",
              className
            )}
            {...props}
          />

          {rightSlot && (
            <div className="absolute right-2 flex items-center">{rightSlot}</div>
          )}
        </div>

        {error ? (
          <p id={errorId} role="alert" className="text-xs font-medium text-danger">
            {error}
          </p>
        ) : hint ? (
          <p
            id={hintId}
            className={cn(
              "text-xs",
              forceDark ? "text-[#74869B]" : "text-ink-muted"
            )}
          >
            {hint}
          </p>
        ) : null}
      </div>
    );
  }
);

Input.displayName = "Input";
