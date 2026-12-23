import * as React from "react";
import type { Metadata } from "next";
import { PlayerDetailView } from "@/components/directory/player-detail";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Player Profile — KRIKBUZZ LIVE",
  description: "View cricket player profile, styles, and squad history.",
};

async function PlayerDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <PlayerDetailView id={id} />;
}

export default function PlayerDetailPage({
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
            <div className="mx-auto max-w-5xl px-4 py-10">
              <Skeleton className="h-52 w-full" />
            </div>
          }
        >
          <PlayerDetailLoader params={params} />
        </React.Suspense>
      </main>
      <Footer />
    </div>
  );
}
