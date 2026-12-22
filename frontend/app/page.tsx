import { HealthStatusCard } from "@/components/health-status-card";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 bg-[#081525] px-6 text-center text-white">
      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#00D68F]">
          Stage 1 · Project Foundation
        </p>
        <h1 className="text-4xl font-bold tracking-tight">KRIKBUZZ LIVE</h1>
        <p className="max-w-md text-sm text-[#A9B8CA]">
          Real-time cricket match centre powered by Next.js, Django REST
          Framework, Django Channels, and PostgreSQL.
        </p>
      </div>

      <HealthStatusCard />
    </main>
  );
}
