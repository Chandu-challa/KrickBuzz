import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/auth-shell";
import { RegisterForm } from "@/components/auth/register-form";

export const metadata: Metadata = {
  title: "Create Account — KRIKBUZZ LIVE",
  description:
    "Register as a KRIKBUZZ LIVE fan to compete on over predictions and chat live.",
};

export default function RegisterPage() {
  return (
    <AuthShell
      eyebrow="Join the Crowd"
      title="Create your fan account"
      subtitle="Predict overs, climb the leaderboard, and ask the match AI."
      headlineLine1="Step into the"
      headlineHighlight1="live"
      headlineLine2="match"
      headlineHighlight2="centre."
      panelSubtitle="Create a free fan account to submit over predictions, climb the live leaderboard, and join moderated fan chat during every ball."
      wide
    >
      <RegisterForm />
    </AuthShell>
  );
}
