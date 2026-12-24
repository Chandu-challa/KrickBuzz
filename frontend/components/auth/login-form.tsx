"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
} from "lucide-react";
import { saveAuthSession } from "@/lib/auth-storage";
import { cn } from "@/lib/utils";
import { loginSchema, type LoginInput } from "@/lib/validators/auth";
import { ApiError } from "@/services/api";
import { formatAuthError, loginRequest } from "@/services/auth";

export function LoginForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [rememberMe, setRememberMe] = React.useState(true);
  const [showForgotInfo, setShowForgotInfo] = React.useState(false);
  const [focusedField, setFocusedField] = React.useState<string>("");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [formSuccess, setFormSuccess] = React.useState<string | null>(null);
  const [isShaking, setIsShaking] = React.useState(false);
  const [redirecting, setRedirecting] = React.useState(false);

  React.useEffect(() => {
    if (!redirecting) return;
    const id = window.setTimeout(() => {
      router.replace("/matches/demo");
    }, 450);
    return () => window.clearTimeout(id);
  }, [redirecting, router]);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    mode: "onTouched",
    defaultValues: { email: "", password: "" },
  });

  const emailField = register("email");
  const passwordField = register("password");

  const onSubmit = async (values: LoginInput) => {
    setFormError(null);
    setFormSuccess(null);
    setShowForgotInfo(false);

    try {
      const response = await loginRequest({
        email: values.email,
        password: values.password,
      });
      saveAuthSession(
        {
          token: response.token,
          refresh: response.refresh,
          user: response.user,
        },
        rememberMe
      );
      setFormSuccess(
        `Welcome back, ${response.user.name}! Opening live scoreboard...`
      );
      setRedirecting(true);
    } catch (err: unknown) {
      setIsShaking(true);
      if (err instanceof ApiError) {
        if (err.status === 401) {
          setFormError("Invalid email or password. Please try again.");
        } else {
          setFormError(formatAuthError(err.data, err.message));
        }
      } else {
        setFormError(
          "Could not reach the backend server. Ensure Django is running and try again."
        );
      }
    }
  };

  return (
    <form
      onSubmit={handleSubmit(onSubmit)}
      onAnimationEnd={() => setIsShaking(false)}
      noValidate
      className={cn("space-y-3", isShaking && "kb-animate-shake")}
    >
      {/* Email Glass Field */}
      <div className="space-y-1">
        <div
          className={cn(
            "kb-glass-field flex items-center gap-2.5 rounded-xl px-3 py-2",
            focusedField === "email" && "kb-glass-field-focused",
            errors.email && "kb-glass-field-error"
          )}
        >
          <Mail
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              focusedField === "email" ? "text-[#00D68F]" : "text-[#74869B]"
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="login-email"
              className="block text-[10px] font-semibold uppercase tracking-wider text-[#A9B8CA]"
            >
              Email Address
            </label>
            <input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="fan@example.com"
              aria-invalid={Boolean(errors.email)}
              className="kb-glass-input mt-0.5 block w-full border-0 bg-transparent p-0 text-[13.5px] font-medium text-white placeholder:text-[#74869B]/75 focus:outline-none"
              {...emailField}
              onFocus={() => setFocusedField("email")}
              onBlur={(e) => {
                setFocusedField("");
                emailField.onBlur(e);
              }}
            />
          </div>
        </div>
        {errors.email && (
          <p role="alert" className="px-1 text-[11px] font-medium leading-tight text-[#FF6B79]">
            {errors.email.message}
          </p>
        )}
      </div>

      {/* Password Glass Field */}
      <div className="space-y-1">
        <div
          className={cn(
            "kb-glass-field flex items-center gap-2.5 rounded-xl px-3 py-2",
            focusedField === "password" && "kb-glass-field-focused",
            errors.password && "kb-glass-field-error"
          )}
        >
          <LockKeyhole
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              focusedField === "password" ? "text-[#00D68F]" : "text-[#74869B]"
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="login-password"
              className="block text-[10px] font-semibold uppercase tracking-wider text-[#A9B8CA]"
            >
              Password
            </label>
            <input
              id="login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              aria-invalid={Boolean(errors.password)}
              className="kb-glass-input mt-0.5 block w-full border-0 bg-transparent p-0 text-[13.5px] font-medium text-white placeholder:text-[#74869B]/75 focus:outline-none"
              {...passwordField}
              onFocus={() => setFocusedField("password")}
              onBlur={(e) => {
                setFocusedField("");
                passwordField.onBlur(e);
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            aria-label={showPassword ? "Hide password" : "Show password"}
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#74869B] transition-colors hover:bg-white/10 hover:text-white"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {errors.password && (
          <p role="alert" className="px-1 text-[11px] font-medium leading-tight text-[#FF6B79]">
            {errors.password.message}
          </p>
        )}
      </div>

      {/* Remember me & Forgot password */}
      <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
        <label className="inline-flex cursor-pointer select-none items-center gap-2 text-[#A9B8CA]">
          <input
            type="checkbox"
            checked={rememberMe}
            onChange={(e) => setRememberMe(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-white/25 bg-[#081525] accent-[#00D68F]"
          />
          Remember me
        </label>
        <button
          type="button"
          onClick={() => setShowForgotInfo((v) => !v)}
          className="cursor-pointer font-medium text-[#00D68F] transition-opacity hover:underline"
        >
          Forgot password?
        </button>
      </div>

      {showForgotInfo && (
        <div
          role="status"
          className="rounded-xl border border-[#F5B942]/30 bg-[#F5B942]/10 p-2.5 text-[11.5px] leading-relaxed text-[#F5B942]"
        >
          Self-service password reset is not enabled in this demo build. Please
          register a new fan account or contact the site administrator.
        </div>
      )}

      {/* Radiant Emerald Gradient Submit Button */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="kb-auth-submit kb-shimmer-trigger group relative flex h-10 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl text-[13px] font-bold transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-65"
      >
        <span
          aria-hidden="true"
          className="kb-btn-shimmer pointer-events-none absolute inset-0 -translate-x-full"
        />
        {isSubmitting && (
          <Loader2
            className="relative z-10 h-4 w-4 animate-spin"
            aria-hidden="true"
          />
        )}
        <span className="relative z-10">
          {isSubmitting ? "Signing in..." : "Sign In to Live Centre"}
        </span>
        {!isSubmitting && (
          <ArrowRight
            className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden="true"
          />
        )}
      </button>

      {/* Error / Verified Status Banner */}
      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#FF5364]/35 bg-[#FF5364]/12 p-3 text-xs leading-relaxed text-[#FF98A2]"
        >
          <AlertCircle
            className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5364]"
            aria-hidden="true"
          />
          <span>{formError}</span>
        </div>
      )}

      {formSuccess && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-xl border border-[#00D68F]/40 bg-[#00D68F]/12 p-3 text-xs leading-relaxed text-[#00D68F]"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{formSuccess}</span>
        </div>
      )}

      {/* Quick Directory Access & Sign Up Link */}
      <div className="space-y-2.5 border-t border-white/10 pt-3 text-center">
        <div className="grid grid-cols-2 gap-2">
          <Link
            href="/teams"
            className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[#D6E4F0] transition-colors hover:border-[#00D68F]/40 hover:text-[#00D68F]"
          >
            Browse Teams
          </Link>
          <Link
            href="/players"
            className="rounded-lg border border-white/10 bg-white/[0.04] px-2.5 py-1.5 text-[11px] font-medium text-[#D6E4F0] transition-colors hover:border-[#00D68F]/40 hover:text-[#00D68F]"
          >
            Browse Players
          </Link>
        </div>

        <p className="text-[11.5px] text-[#A9B8CA]">
          New to KRIKBUZZ LIVE?{" "}
          <Link
            href="/register"
            className="font-semibold text-[#00D68F] hover:underline"
          >
            Create a fan account
          </Link>
        </p>
      </div>
    </form>
  );
}
