import * as React from "react";
import type { Metadata } from "next";
import { TeamDetailView } from "@/components/directory/team-detail";
import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { Skeleton } from "@/components/ui/skeleton";

export const metadata: Metadata = {
  title: "Team Details — KRIKBUZZ LIVE",
  description: "View team profile and player squad roster.",
};

async function TeamDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <TeamDetailView id={id} />;
}

export default function TeamDetailPage({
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
              <Skeleton className="h-44 w-full" />
            </div>
          }
        >
          <TeamDetailLoader params={params} />
        </React.Suspense>
      </main>
      <Footer />
    </div>
  );
}
