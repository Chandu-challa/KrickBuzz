import Link from "next/link";
import { BrandLogo } from "@/components/ui/brand-logo";

export function Footer() {
  return (
    <footer className="border-t border-border bg-surface/60">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid gap-10 md:grid-cols-4">
          <div className="space-y-3 md:col-span-2">
            <BrandLogo size="sm" />
            <p className="max-w-md text-sm leading-relaxed text-ink-secondary">
              A real-time cricket match centre engineered for ultra-low-latency
              ball-by-ball updates, verified AI insights, over predictions, and
              moderated fan chat.
            </p>
            <p className="text-xs text-ink-muted">
              Built for India AI Open Round 2 · Full Stack Developer Assessment
            </p>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Product
            </h3>
            <ul className="space-y-2 text-sm text-ink-secondary">
              <li>
                <Link href="/matches/live" className="hover:text-accent">
                  Live Matches
                </Link>
              </li>
              <li>
                <Link href="/matches" className="hover:text-accent">
                  All Matches
                </Link>
              </li>
              <li>
                <Link href="/teams" className="hover:text-accent">
                  Teams Directory
                </Link>
              </li>
              <li>
                <Link href="/players" className="hover:text-accent">
                  Players Directory
                </Link>
              </li>
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
              Account
            </h3>
            <ul className="space-y-2 text-sm text-ink-secondary">
              <li>
                <Link href="/login" className="hover:text-accent">
                  Sign In
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-accent">
                  Create Account
                </Link>
              </li>
              <li>
                <Link href="/profile" className="hover:text-accent">
                  Prediction History
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-10 flex flex-col items-start justify-between gap-3 border-t border-border pt-6 text-xs text-ink-muted sm:flex-row sm:items-center">
          <p>© 2026 KRIKBUZZ LIVE. Original sports UI identity.</p>
          <p>Midnight Cricket Design System · Next.js + Django Channels</p>
        </div>
      </div>
    </footer>
  );
}
