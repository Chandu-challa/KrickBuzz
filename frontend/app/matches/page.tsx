import type { Metadata } from "next";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { MatchesHub } from "@/components/matches/matches-hub";

export const metadata: Metadata = {
  title: "Matches — KRIKBUZZ LIVE",
  description: "Live, upcoming, and completed cricket matches.",
};

export default function MatchesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <main className="flex-1">
        <MatchesHub />
      </main>
      <Footer />
    </div>
  );
}
