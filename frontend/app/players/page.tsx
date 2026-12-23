import type { Metadata } from "next";
import { PlayersDirectory } from "@/components/directory/players-directory";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";

export const metadata: Metadata = {
  title: "Players Directory — KRIKBUZZ LIVE",
  description: "Browse cricket players by name, country, and role.",
};

export default function PlayersPage() {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <main className="flex-1">
        <PlayersDirectory />
      </main>
      <Footer />
    </div>
  );
}
