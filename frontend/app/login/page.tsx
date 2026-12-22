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
      panelTitle="Every ball live. Every stat verified."
      panelSubtitle="Real-time ball-by-ball commentary, zero-gap WebSocket replay, over predictions, and grounded Gemini AI insights — all in one Midnight Cricket hub."
    >
      <LoginForm />
    </AuthShell>
  );
}
