"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { CricketFieldCanvas } from "@/components/effects/cricket-field-canvas";
import { BrandLogo } from "@/components/ui/brand-logo";

interface AuthShellProps {
  eyebrow?: string;
  title: string;
  subtitle: string;
  panelTitle?: string;
  panelSubtitle?: string;
  wide?: boolean;
  children: React.ReactNode;
}

const featurePills = [
  "Zero-Gap WebSocket",
  "Over Predictions",
  "Grounded Gemini AI",
];

/**
 * Split-panel glassmorphic auth shell inspired by F:\IssueTracker\app\page.jsx,
 * tailored to the Midnight Cricket palette (#081525, #00D68F, #F5B942).
 *
 * Always renders critical UI visible immediately on SSR (no opacity:0 trap).
 */
export function AuthShell({
  eyebrow = "Welcome Back",
  title,
  subtitle,
  panelTitle = "Every ball live. Every stat verified.",
  panelSubtitle = "Follow real-time ball-by-ball commentary, lock over predictions before the first delivery, and chat safely with cricket fans.",
  wide = false,
  children,
}: AuthShellProps) {
  return (
    <main className="relative flex min-h-dvh items-center justify-center overflow-hidden bg-[#081525] px-4 py-8 text-white sm:px-6 lg:px-8">
      {/* Animated stadium wallpaper (slow atmospheric breath) */}
      <div className="kb-bg-breath pointer-events-none absolute inset-0 z-0">
        <Image
          src="/assets/backgrounds/login-stadium.webp"
          alt="Cricket stadium under floodlights at night"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-70"
        />
      </div>

      {/* Layered Midnight Cricket wash, mowed-turf pitch overlay & sweeping floodlight beams */}
      <div className="kb-stage-overlay pointer-events-none absolute inset-0 z-[1]" />
      <div className="kb-pitch-overlay pointer-events-none absolute inset-0 z-[1]" />
      <div className="kb-beam-emerald pointer-events-none absolute -left-1/4 -top-1/3 z-[1] h-[140%] w-[55%]" />
      <div className="kb-beam-gold pointer-events-none absolute -bottom-1/3 -right-1/4 z-[1] h-[120%] w-[45%]" />

      {/* Cricket broadcast field oval, shot trajectories & boundary ripples */}
      <CricketFieldCanvas />

      {/* Corner drifting ambient glows */}
      <div className="kb-orb-emerald pointer-events-none absolute -left-24 -top-24 z-[3] h-96 w-96 rounded-full" />
      <div className="kb-orb-gold pointer-events-none absolute -bottom-24 -right-24 z-[3] h-96 w-96 rounded-full" />

      {/* Main split card container */}
      <div
        className={`relative z-10 w-full space-y-4 ${
          wide ? "max-w-[920px]" : "max-w-[880px]"
        }`}
      >
        <div className="flex items-center justify-between px-1">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-[#081525]/60 px-3 py-1.5 text-xs font-medium text-[#A9B8CA] backdrop-blur-md transition-colors hover:border-[#00D68F]/40 hover:text-[#00D68F]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Back to home
          </Link>
        </div>

        <section className="kb-auth-card kb-rise-in relative grid w-full overflow-hidden md:grid-cols-[1.02fr_0.98fr]">
          {/* Animated top emerald-to-gold shimmer hairline */}
          <div className="kb-accent-shimmer-bar pointer-events-none absolute left-0 right-0 top-0 h-[1.5px]" />

          {/* LEFT BRAND PANEL (Tablet & Desktop) */}
          <aside className="kb-auth-left hidden flex-col justify-between p-8 lg:p-10 md:flex">
            <div className="flex items-center">
              <BrandLogo href="/" size="md" glow />
            </div>

            <div className="my-8 space-y-4">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#00D68F]/30 bg-[#00D68F]/10 px-3 py-1">
                <span className="kb-live-dot inline-block h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
                <span className="text-[10.5px] font-semibold uppercase tracking-[0.14em] text-[#00D68F]">
                  Real-Time Match Engine
                </span>
              </div>

              <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#A9B8CA]/80">
                Midnight Cricket · Fan Portal
              </p>

              <h2 className="max-w-xs text-3xl font-extrabold leading-[1.1] tracking-tight text-white lg:text-[2.3rem]">
                {panelTitle}
              </h2>

              <p className="max-w-[310px] text-[13px] leading-relaxed text-[#A9B8CA]">
                {panelSubtitle}
              </p>
            </div>

            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2">
                {featurePills.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.045] px-2.5 py-1 text-[10.5px] font-medium text-[#D6E4F0]"
                  >
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
                    {item}
                  </span>
                ))}
              </div>

              <p className="flex items-center gap-1.5 text-[11px] text-[#74869B]">
                <ShieldCheck className="h-3.5 w-3.5 text-[#00D68F]/80" aria-hidden="true" />
                Protected by server-side JWT &amp; role verification (Stage 5)
              </p>
            </div>
          </aside>

          {/* RIGHT FORM PANEL */}
          <div className="relative flex flex-col justify-center p-6 sm:p-8 lg:p-9">
            {/* Mobile-only logo */}
            <div className="mb-6 flex justify-center md:hidden">
              <BrandLogo href="/" size="md" glow />
            </div>

            <p className="text-[10.5px] font-semibold uppercase tracking-[0.22em] text-[#00D68F]">
              {eyebrow}
            </p>
            <h1 className="mt-1.5 text-2xl font-bold leading-tight tracking-tight text-white">
              {title}
            </h1>
            <p className="mt-1 text-[13px] text-[#A9B8CA]">{subtitle}</p>

            <div className="mt-6">{children}</div>
          </div>
        </section>
      </div>
    </main>
  );
}
