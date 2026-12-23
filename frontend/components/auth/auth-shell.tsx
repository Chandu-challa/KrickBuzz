"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowLeft, ShieldCheck, Sparkles, Trophy, Zap } from "lucide-react";
import { CricketFieldCanvas } from "@/components/effects/cricket-field-canvas";
import { BrandLogo } from "@/components/ui/brand-logo";

interface AuthShellProps {
  eyebrow?: string;
  title: string;
  subtitle: string;
  headlineLine1?: string;
  headlineHighlight1?: string;
  headlineLine2?: string;
  headlineHighlight2?: string;
  panelSubtitle?: string;
  wide?: boolean;
  children: React.ReactNode;
}

const featureHighlights = [
  {
    icon: Zap,
    title: "Zero-Gap WebSocket",
    desc: "Replay-safe live feed",
  },
  {
    icon: Trophy,
    title: "Over Predictions",
    desc: "Exact 10 · Adj 3 pts",
  },
  {
    icon: Sparkles,
    title: "Grounded Gemini AI",
    desc: "DB-verified match Q&A",
  },
];

/**
 * Compact split-panel glassmorphic auth shell inspired by F:\IssueTracker\app\page.jsx
 * (~820px wide so the floodlit stadium & cricket animations breathe around the card).
 */
export function AuthShell({
  eyebrow = "Welcome Back",
  title,
  subtitle,
  headlineLine1 = "Every ball",
  headlineHighlight1 = "live.",
  headlineLine2 = "Every stat",
  headlineHighlight2 = "verified.",
  panelSubtitle = "Real-time commentary, zero-gap WebSocket replay, over predictions, and grounded Gemini AI insights.",
  wide = false,
  children,
}: AuthShellProps) {
  return (
    <main className="relative flex min-h-dvh flex-col justify-between overflow-hidden bg-[#06131C] px-4 py-4 text-white sm:px-6 lg:px-8">
      {/* Animated floodlit stadium wallpaper */}
      <div className="kb-bg-breath pointer-events-none absolute inset-0 z-0">
        <Image
          src="/assets/backgrounds/login-stadium.webp"
          alt="Cricket stadium under floodlights at night"
          fill
          priority
          sizes="100vw"
          className="object-cover object-center opacity-78"
        />
      </div>

      {/* Volumetric stadium tower floodlight rays + sweeping mist glows */}
      <div className="kb-stage-overlay pointer-events-none absolute inset-0 z-[1]" />
      <div className="kb-pitch-overlay pointer-events-none absolute inset-0 z-[1]" />
      <div className="kb-tower-ray-left pointer-events-none absolute inset-0 z-[1]" />
      <div className="kb-tower-ray-right pointer-events-none absolute inset-0 z-[1]" />
      <div className="kb-beam-emerald pointer-events-none absolute -left-1/4 -top-1/3 z-[1] h-[140%] w-[50%]" />
      <div className="kb-beam-gold pointer-events-none absolute -bottom-1/3 -right-1/4 z-[1] h-[120%] w-[42%]" />

      {/* Cricket Hawk-Eye shot arcs, crowd flashes, telemetry waves & field oval */}
      <CricketFieldCanvas />

      {/* Soft corner ambient glows */}
      <div className="kb-orb-emerald pointer-events-none absolute -left-28 -top-28 z-[3] h-80 w-80 rounded-full" />
      <div className="kb-orb-gold pointer-events-none absolute -bottom-28 -right-28 z-[3] h-80 w-80 rounded-full" />

      {/* Top Corner Chrome */}
      <div className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 rounded-full border border-white/12 bg-[#081525]/70 px-3 py-1 text-[11.5px] font-medium text-[#D6E4F0] backdrop-blur-md transition-colors hover:border-[#00D68F]/50 hover:text-[#00D68F]"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          Back to home
        </Link>

        <div className="hidden items-center gap-2 sm:flex">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-[#081525]/72 px-3 py-1 text-[10.5px] backdrop-blur-md">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#FF5364]/20 px-1.5 py-0.5 text-[9.5px] font-bold uppercase tracking-wider text-[#FF6B79]">
              <span className="kb-live-dot h-1.5 w-1.5 rounded-full bg-[#FF5364]" />
              Preview
            </span>
            <span className="font-medium text-[#E2ECF5]">
              Deccan Falcons vs Kalinga Cobras
            </span>
          </div>

          <div className="hidden items-center gap-1.5 rounded-full border border-[#00D68F]/25 bg-[#081525]/72 px-3 py-1 text-[10.5px] backdrop-blur-md lg:inline-flex">
            <Zap className="h-3 w-3 text-[#F5B942]" aria-hidden="true" />
            <span className="font-mono text-[#D6E4F0]">
              Seq-Safe WebSocket · PostgreSQL
            </span>
          </div>
        </div>
      </div>

      {/* Compact Centered Split Glassmorphic Card */}
      <div className="relative z-10 my-4 flex flex-1 items-center justify-center">
        <section
          className={`kb-auth-card kb-rise-in relative grid w-full overflow-hidden md:grid-cols-[1.04fr_0.96fr] ${
            wide ? "max-w-[850px]" : "max-w-[810px]"
          }`}
        >
          <div className="kb-accent-shimmer-bar pointer-events-none absolute left-0 right-0 top-0 h-[1.5px]" />
          <div className="kb-accent-shimmer-bar pointer-events-none absolute bottom-0 left-0 right-0 h-[1px] opacity-60" />

          {/* LEFT PANEL (Compact Brand Showcase) */}
          <aside className="kb-auth-left hidden flex-col justify-between p-6 md:flex lg:p-7">
            <div className="space-y-4">
              <BrandLogo href="/" variant="dark" size="sm" />

              <div className="space-y-2.5">
                <span className="inline-flex items-center gap-1.5 rounded-full border border-[#00D68F]/30 bg-[#00D68F]/10 px-2.5 py-0.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[#00D68F]">
                  <span className="kb-live-dot h-1.5 w-1.5 rounded-full bg-[#00D68F]" />
                  Real-Time Match Engine
                </span>

                <p className="text-[9.5px] font-semibold uppercase tracking-[0.2em] text-[#A9B8CA]/75">
                  Midnight Cricket — Fan Portal
                </p>

                <h2 className="text-[1.75rem] font-extrabold leading-[1.08] tracking-tight text-white lg:text-[2rem]">
                  {headlineLine1}{" "}
                  <span className="text-[#00D68F]">{headlineHighlight1}</span>
                  <br />
                  {headlineLine2}{" "}
                  <span className="text-[#00D68F]">{headlineHighlight2}</span>
                </h2>

                <p className="max-w-[300px] text-[12px] leading-relaxed text-[#A9B8CA]">
                  {panelSubtitle}
                </p>
              </div>
            </div>

            {/* Compact Telemetry Preview Card */}
            <div className="mt-5 space-y-3.5">
              <div className="grid grid-cols-[1.12fr_0.88fr] items-center gap-2.5 rounded-xl border border-white/10 bg-[#081525]/62 p-2.5 shadow-inner">
                <div className="space-y-2">
                  {featureHighlights.map((item) => {
                    const Icon = item.icon;
                    return (
                      <div key={item.title} className="flex items-start gap-2">
                        <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#00D68F]/25 bg-[#00D68F]/12 text-[#00D68F]">
                          <Icon className="h-3 w-3" aria-hidden="true" />
                        </span>
                        <div className="min-w-0 leading-tight">
                          <p className="truncate text-[10.5px] font-semibold text-white">
                            {item.title}
                          </p>
                          <p className="truncate text-[9.5px] text-[#8DA2B8]">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Compact Animated Shot-Arc Mini Widget */}
                <div className="relative flex h-full min-h-[86px] flex-col justify-between overflow-hidden rounded-lg border border-[#00D68F]/22 bg-[#071822]/90 p-2">
                  <span className="font-mono text-[8px] font-semibold uppercase tracking-wider text-[#00D68F]/85">
                    Shot Arc
                  </span>

                  <svg
                    viewBox="0 0 140 54"
                    fill="none"
                    aria-hidden="true"
                    className="h-11 w-full"
                  >
                    <path
                      d="M8 48 Q70 20 132 48"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="1"
                      strokeDasharray="3 3"
                    />
                    <path
                      d="M12 46 Q68 4 122 26"
                      stroke="rgba(0,214,143,0.18)"
                      strokeWidth="1.2"
                    />
                    <path
                      d="M12 46 Q68 4 122 26"
                      stroke="#00D68F"
                      strokeWidth="2.1"
                      strokeLinecap="round"
                      className="kb-mini-arc-draw"
                    />
                    <circle cx="12" cy="46" r="2" fill="#F5B942" />
                    <circle cx="122" cy="26" r="3" fill="#FFFFFF" />
                    <circle cx="122" cy="26" r="6" fill="rgba(0,214,143,0.28)" />
                  </svg>

                  <div className="flex items-center justify-between gap-1 font-mono text-[8.5px]">
                    <span className="text-white">demo</span>
                    <span className="text-[#F5B942]">Seq-Safe</span>
                  </div>
                </div>
              </div>

              <p className="flex items-center gap-1.5 text-[10.5px] text-[#74869B]">
                <ShieldCheck
                  className="h-3.5 w-3.5 shrink-0 text-[#00D68F]/85"
                  aria-hidden="true"
                />
                Server-side JWT &amp; role verification
              </p>
            </div>
          </aside>

          {/* RIGHT FORM PANEL */}
          <div className="relative flex flex-col justify-center bg-[#091826]/42 p-6 lg:p-7">
            <div className="mb-4 flex justify-center md:hidden">
              <BrandLogo href="/" variant="dark" size="sm" />
            </div>

            <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#A9B8CA]">
              {eyebrow}
            </p>
            <h1 className="mt-1 text-xl font-bold leading-tight tracking-tight text-white sm:text-[1.45rem]">
              {title}
            </h1>
            <p className="mt-1 text-[12px] text-[#8DA2B8]">{subtitle}</p>

            <div className="mt-4">{children}</div>
          </div>
        </section>
      </div>

      <div className="relative z-10 h-1" aria-hidden="true" />
    </main>
  );
}
