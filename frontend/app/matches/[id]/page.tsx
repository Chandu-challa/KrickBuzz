import * as React from "react";
import type { Metadata } from "next";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { MatchCentre } from "@/components/matches/match-centre";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Live Match Centre — KRIKBUZZ LIVE",
  description: "Live scoreboard, ball-by-ball commentary, and scorecard.",
};

async function MatchCentreLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <MatchCentre matchId={id} />;
}

export default function MatchDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="flex min-h-screen flex-col bg-canvas">
      <Navbar />
      <main className="flex-1">
        <React.Suspense
          fallback={
            <div className="mx-auto max-w-7xl px-4 py-10">
              <Skeleton className="h-56 w-full" />
            </div>
          }
        >
          <MatchCentreLoader params={params} />
        </React.Suspense>
      </main>
      <Footer />
    </div>
  );
}
