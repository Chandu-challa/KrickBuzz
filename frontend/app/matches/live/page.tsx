import type { Metadata } from "next";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { LiveMatchesList } from "@/components/matches/live-matches-list";

export const metadata: Metadata = {
  title: "Live Matches — KRIKBUZZ LIVE",
  description:
    "Browse all currently live cricket matches and pick a match to watch its real-time scoreboard and commentary.",
};

export default function LiveMatchesPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <main className="flex-1">
        <LiveMatchesList />
      </main>
      <Footer />
    </div>
  );
}
