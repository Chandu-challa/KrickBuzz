import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { LoginForm } from "@/components/auth/login-form";

export const metadata: Metadata = {
  title: "Sign In — KRIKBUZZ LIVE",
  description:
    "Sign in to access live match predictions, leaderboard, and fan chat.",
};

export default function LoginPage() {
  return (
    <AuthShell
      eyebrow="Welcome Back"
      title="Sign in to your account"
      subtitle="Enter your credentials to join the live match centre."
      headlineLine1="Every ball"
      headlineHighlight1="live."
      headlineLine2="Every stat"
      headlineHighlight2="verified."
    >
      <LoginForm />
    </AuthShell>
  );
}
