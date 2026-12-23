import type { Metadata } from "next";
import { TeamsDirectory } from "@/components/directory/teams-directory";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";

export const metadata: Metadata = {
  title: "Teams Directory — KRIKBUZZ LIVE",
  description: "Browse cricket teams, logos, and squad rosters.",
};

export default function TeamsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <main className="flex-1">
        <TeamsDirectory />
      </main>
      <Footer />
    </div>
  );
}
