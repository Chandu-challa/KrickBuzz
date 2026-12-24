"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertCircle,
  ArrowRight,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";
import { saveAuthSession } from "@/lib/auth-storage";
import { cn } from "@/lib/utils";
import {
  getPasswordStrength,
  registerSchema,
  type RegisterInput,
} from "@/lib/validators/auth";
import { ApiError } from "@/services/api";
import { formatAuthError, signupRequest } from "@/services/auth";

export function RegisterForm() {
  const router = useRouter();
  const [showPassword, setShowPassword] = React.useState(false);
  const [showConfirm, setShowConfirm] = React.useState(false);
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
    control,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<RegisterInput>({
    resolver: zodResolver(registerSchema),
    mode: "onTouched",
    defaultValues: {
      name: "",
      email: "",
      password: "",
      confirmPassword: "",
    },
  });

  const nameField = register("name");
  const emailField = register("email");
  const passwordField = register("password");
  const confirmField = register("confirmPassword");

  const passwordValue = useWatch({ control, name: "password", defaultValue: "" });
  const strength = getPasswordStrength(passwordValue || "");

  const barColor =
    strength.score <= 1
      ? "bg-[#FF5364]"
      : strength.score === 2
        ? "bg-[#F5B942]"
        : "bg-[#00D68F]";

  const labelColor =
    strength.score <= 1
      ? "text-[#FF6B79]"
      : strength.score === 2
        ? "text-[#F5B942]"
        : "text-[#00D68F]";

  const onSubmit = async (values: RegisterInput) => {
    setFormError(null);
    setFormSuccess(null);

    try {
      const response = await signupRequest({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      saveAuthSession({
        token: response.token,
        refresh: response.refresh,
        user: response.user,
      });
      setFormSuccess(
        `Account created for ${response.user.name}! Opening live scoreboard...`
      );
      reset();
      setRedirecting(true);
    } catch (err: unknown) {
      setIsShaking(true);
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setFormError("An account with this email already exists.");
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
      className={cn("space-y-2.5", isShaking && "kb-animate-shake")}
    >
      {/* Full Name */}
      <div className="space-y-1">
        <div
          className={cn(
            "kb-glass-field flex items-center gap-3 rounded-xl px-3.5 py-2",
            focusedField === "name" && "kb-glass-field-focused",
            errors.name && "kb-glass-field-error"
          )}
        >
          <UserRound
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              focusedField === "name" ? "text-[#00D68F]" : "text-[#74869B]"
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="register-name"
              className="block text-[10px] font-semibold uppercase tracking-wider text-[#A9B8CA]"
            >
              Full Name
            </label>
            <input
              id="register-name"
              type="text"
              autoComplete="name"
              placeholder="Arjun Rao"
              aria-invalid={Boolean(errors.name)}
              className="kb-glass-input mt-0.5 block w-full border-0 bg-transparent p-0 text-[13.5px] font-medium text-white placeholder:text-[#74869B]/70 focus:outline-none"
              {...nameField}
              onFocus={() => setFocusedField("name")}
              onBlur={(e) => {
                setFocusedField("");
                nameField.onBlur(e);
              }}
            />
          </div>
        </div>
        {errors.name && (
          <p role="alert" className="px-1 text-xs font-medium text-[#FF6B79]">
            {errors.name.message}
          </p>
        )}
      </div>

      {/* Email */}
      <div className="space-y-1">
        <div
          className={cn(
            "kb-glass-field flex items-center gap-3 rounded-xl px-3.5 py-2",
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
              htmlFor="register-email"
              className="block text-[10px] font-semibold uppercase tracking-wider text-[#A9B8CA]"
            >
              Email Address
            </label>
            <input
              id="register-email"
              type="email"
              autoComplete="email"
              placeholder="fan@example.com"
              aria-invalid={Boolean(errors.email)}
              className="kb-glass-input mt-0.5 block w-full border-0 bg-transparent p-0 text-[13.5px] font-medium text-white placeholder:text-[#74869B]/70 focus:outline-none"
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
          <p role="alert" className="px-1 text-xs font-medium text-[#FF6B79]">
            {errors.email.message}
          </p>
        )}
      </div>

      {/* Password + Live Strength Indicator */}
      <div className="space-y-1.5">
        <div
          className={cn(
            "kb-glass-field flex items-center gap-3 rounded-xl px-3.5 py-2",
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
              htmlFor="register-password"
              className="block text-[10px] font-semibold uppercase tracking-wider text-[#A9B8CA]"
            >
              Password
            </label>
            <input
              id="register-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Minimum 8 characters"
              aria-invalid={Boolean(errors.password)}
              className="kb-glass-input mt-0.5 block w-full border-0 bg-transparent p-0 text-[13.5px] font-medium text-white placeholder:text-[#74869B]/70 focus:outline-none"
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
          <p role="alert" className="px-1 text-xs font-medium text-[#FF6B79]">
            {errors.password.message}
          </p>
        )}

        {passwordValue.length > 0 && (
          <div className="space-y-2 rounded-xl border border-white/10 bg-[#081525]/70 p-2.5">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#A9B8CA]">Password strength</span>
              <span className={cn("font-semibold", labelColor)}>
                {strength.label}
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5" aria-hidden="true">
              {[1, 2, 3, 4].map((step) => (
                <span
                  key={step}
                  className={cn(
                    "h-1.5 rounded-full transition-colors",
                    strength.score >= step ? barColor : "bg-[#263B52]"
                  )}
                />
              ))}
            </div>
            <ul className="grid grid-cols-2 gap-1 text-[10.5px]">
              <li
                className={cn(
                  "flex items-center gap-1",
                  strength.checks.length ? "text-[#00D68F]" : "text-[#74869B]"
                )}
              >
                <Check className="h-3 w-3" aria-hidden="true" /> 8+ characters
              </li>
              <li
                className={cn(
                  "flex items-center gap-1",
                  strength.checks.uppercase ? "text-[#00D68F]" : "text-[#74869B]"
                )}
              >
                <Check className="h-3 w-3" aria-hidden="true" /> Uppercase letter
              </li>
              <li
                className={cn(
                  "flex items-center gap-1",
                  strength.checks.number ? "text-[#00D68F]" : "text-[#74869B]"
                )}
              >
                <Check className="h-3 w-3" aria-hidden="true" /> Number
              </li>
              <li
                className={cn(
                  "flex items-center gap-1",
                  strength.checks.special ? "text-[#00D68F]" : "text-[#74869B]"
                )}
              >
                <Check className="h-3 w-3" aria-hidden="true" /> Symbol (bonus)
              </li>
            </ul>
          </div>
        )}
      </div>

      {/* Confirm Password */}
      <div className="space-y-1">
        <div
          className={cn(
            "kb-glass-field flex items-center gap-3 rounded-xl px-3.5 py-2",
            focusedField === "confirmPassword" && "kb-glass-field-focused",
            errors.confirmPassword && "kb-glass-field-error"
          )}
        >
          <LockKeyhole
            className={cn(
              "h-4 w-4 shrink-0 transition-colors",
              focusedField === "confirmPassword"
                ? "text-[#00D68F]"
                : "text-[#74869B]"
            )}
            aria-hidden="true"
          />
          <div className="min-w-0 flex-1">
            <label
              htmlFor="register-confirm"
              className="block text-[10px] font-semibold uppercase tracking-wider text-[#A9B8CA]"
            >
              Confirm Password
            </label>
            <input
              id="register-confirm"
              type={showConfirm ? "text" : "password"}
              autoComplete="new-password"
              placeholder="Re-enter your password"
              aria-invalid={Boolean(errors.confirmPassword)}
              className="kb-glass-input mt-0.5 block w-full border-0 bg-transparent p-0 text-[13.5px] font-medium text-white placeholder:text-[#74869B]/70 focus:outline-none"
              {...confirmField}
              onFocus={() => setFocusedField("confirmPassword")}
              onBlur={(e) => {
                setFocusedField("");
                confirmField.onBlur(e);
              }}
            />
          </div>
          <button
            type="button"
            onClick={() => setShowConfirm((v) => !v)}
            aria-label={
              showConfirm ? "Hide confirm password" : "Show confirm password"
            }
            className="inline-flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#74869B] transition-colors hover:bg-white/10 hover:text-white"
          >
            {showConfirm ? (
              <EyeOff className="h-4 w-4" aria-hidden="true" />
            ) : (
              <Eye className="h-4 w-4" aria-hidden="true" />
            )}
          </button>
        </div>
        {errors.confirmPassword && (
          <p role="alert" className="px-1 text-xs font-medium text-[#FF6B79]">
            {errors.confirmPassword.message}
          </p>
        )}
      </div>

      {/* Shimmer Submit Button */}
      <button
        type="submit"
        disabled={isSubmitting}
        className="kb-auth-submit kb-shimmer-trigger group relative mt-1.5 flex h-10 w-full cursor-pointer items-center justify-center gap-2 overflow-hidden rounded-xl text-[13px] font-bold transition-all duration-200 hover:-translate-y-0.5 disabled:cursor-not-allowed disabled:opacity-65"
      >
        <span
          aria-hidden="true"
          className="kb-btn-shimmer pointer-events-none absolute inset-0 -translate-x-full"
        />
        {isSubmitting && (
          <Loader2 className="relative z-10 h-4 w-4 animate-spin" aria-hidden="true" />
        )}
        <span className="relative z-10">
          {isSubmitting ? "Creating account..." : "Create Fan Account"}
        </span>
        {!isSubmitting && (
          <ArrowRight
            className="relative z-10 h-4 w-4 transition-transform duration-200 group-hover:translate-x-1"
            aria-hidden="true"
          />
        )}
      </button>

      {formError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-[#FF5364]/35 bg-[#FF5364]/12 p-3 text-xs leading-relaxed text-[#FF98A2]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-[#FF5364]" aria-hidden="true" />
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
          Already have an account?{" "}
          <Link
            href="/login"
            className="font-semibold text-[#00D68F] hover:underline"
          >
            Sign in
          </Link>
        </p>
      </div>
    </form>
  );
}
