"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import { AppIcon } from "@/components/ui/app-icon";
import { Badge } from "@/components/ui/badge";
import { BrandLogo } from "@/components/ui/brand-logo";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/ui/theme-toggle";
import {
  clearAuthSession,
  readAuthSession,
  subscribeAuthSession,
} from "@/lib/auth-storage";
import type { IconName } from "@/lib/icons";

const navLinks: Array<{ href: string; label: string; icon: IconName }> = [
  { href: "/matches/live", label: "Live Matches", icon: "live" },
  { href: "/matches", label: "Matches", icon: "scoreboard" },
  { href: "/teams", label: "Teams", icon: "teams" },
  { href: "/players", label: "Players", icon: "players" },
];

function DesktopNavLinks({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const visibleLinks = isAdmin
    ? [...navLinks, { href: "/admin-panel", label: "Admin", icon: "dashboard" as IconName }]
    : navLinks;
  return (
    <nav
      aria-label="Primary navigation"
      className="hidden items-center gap-2 md:flex"
    >
      {visibleLinks.map((link) => {
        const isActive =
          pathname === link.href ||
          (link.href !== "/matches" && pathname.startsWith(`${link.href}/`));
        return (
          <Link
            key={link.href}
            href={link.href}
            aria-current={isActive ? "page" : undefined}
            className={`group inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
              isActive
                ? "bg-accent/12 text-accent"
                : "text-ink-secondary hover:bg-elevated hover:text-ink"
            }`}
          >
            <AppIcon
              name={link.icon}
              size="xs"
              pulse={link.icon === "live"}
              className={
                isActive
                  ? "text-accent scale-105"
                  : "transition-transform group-hover:scale-105"
              }
            />
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

function DesktopNavLinksFallback() {
  return (
    <nav
      aria-label="Primary navigation"
      className="hidden items-center gap-2 md:flex"
    >
      {navLinks.map((link) => (
        <Link
          key={link.href}
          href={link.href}
          className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-sm font-medium text-ink-secondary"
        >
          <AppIcon name={link.icon} size="xs" pulse={link.icon === "live"} />
          {link.label}
        </Link>
      ))}
    </nav>
  );
}

export function Navbar() {
  const [open, setOpen] = React.useState(false);
  const session = React.useSyncExternalStore(
    subscribeAuthSession,
    readAuthSession,
    () => null
  );

  const handleSignOut = () => {
    clearAuthSession();
    setOpen(false);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-canvas/90 backdrop-blur-md">
      <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        <BrandLogo size="sm" />

        <React.Suspense fallback={<DesktopNavLinksFallback />}>
          <DesktopNavLinks isAdmin={session?.user.role === "ADMIN"} />
        </React.Suspense>

        <div className="hidden items-center gap-2.5 md:flex">
          <ThemeToggle />
          {session ? (
            <>
              <Link
                href="/profile"
                title="View profile & prediction history"
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink transition-colors hover:border-accent/50 hover:text-accent"
              >
                <AppIcon name="user" size="xs" tone="accent" />
                <span className="max-w-[120px] truncate">{session.user.name}</span>
                <Badge
                  variant={session.user.role === "ADMIN" ? "highlight" : "accent"}
                  className="px-1.5 py-0.5 text-[10px]"
                >
                  {session.user.role}
                </Badge>
              </Link>
              <Button variant="ghost" size="sm" onClick={handleSignOut}>
                <AppIcon name="logOut" size="xs" />
                Sign Out
              </Button>
            </>
          ) : (
            <>
              <Link href="/login">
                <Button variant="ghost" size="sm">
                  Sign In
                </Button>
              </Link>
              <Link href="/register">
                <Button variant="primary" size="sm" shimmer>
                  Sign Up
                </Button>
              </Link>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 md:hidden">
          <ThemeToggle />
          <button
            type="button"
            onClick={() => setOpen((prev) => !prev)}
            aria-label={open ? "Close menu" : "Open menu"}
            aria-expanded={open}
            aria-controls="mobile-nav"
            className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-border bg-surface text-ink"
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={open ? "close" : "menu"}
                initial={{ rotate: -90, opacity: 0.4, scale: 0.85 }}
                animate={{ rotate: 0, opacity: 1, scale: 1 }}
                exit={{ rotate: 90, opacity: 0.4, scale: 0.85 }}
                transition={{ duration: 0.16 }}
                className="inline-flex"
              >
                <AppIcon name={open ? "close" : "menu"} size="md" />
              </motion.span>
            </AnimatePresence>
          </button>
        </div>
      </div>

      <AnimatePresence>
        {open && (
          <motion.nav
            id="mobile-nav"
            aria-label="Mobile navigation"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: "easeOut" }}
            className="overflow-hidden border-t border-border bg-surface md:hidden"
          >
            <div className="space-y-1 px-4 py-4">
              {navLinks.map((link) => (
                <Link
                  key={link.href}
                  href={link.href}
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-medium text-ink-secondary hover:bg-elevated hover:text-accent"
                >
                  <AppIcon name={link.icon} size="xs" pulse={link.icon === "live"} />
                  {link.label}
                </Link>
              ))}
              {session?.user.role === "ADMIN" && (
                <Link
                  href="/admin-panel"
                  onClick={() => setOpen(false)}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-sm font-semibold text-highlight hover:bg-elevated"
                >
                  <AppIcon name="dashboard" size="xs" tone="highlight" />
                  Admin Console
                </Link>
              )}
              {session ? (
                <div className="space-y-2.5 border-t border-border pt-3">
                  <Link
                    href="/profile"
                    onClick={() => setOpen(false)}
                    className="flex items-center justify-between rounded-xl px-2 py-1.5 hover:bg-elevated"
                  >
                    <span className="flex items-center gap-2 text-sm font-semibold text-ink">
                      <AppIcon name="user" size="xs" tone="accent" />
                      {session.user.name} (Profile)
                    </span>
                    <Badge
                      variant={
                        session.user.role === "ADMIN" ? "highlight" : "accent"
                      }
                    >
                      {session.user.role}
                    </Badge>
                  </Link>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleSignOut}
                    className="w-full"
                  >
                    <AppIcon name="logOut" size="xs" />
                    Sign Out
                  </Button>
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2.5 pt-3">
                  <Link href="/login" onClick={() => setOpen(false)}>
                    <Button variant="secondary" className="w-full" size="sm">
                      Sign In
                    </Button>
                  </Link>
                  <Link href="/register" onClick={() => setOpen(false)}>
                    <Button variant="primary" className="w-full" size="sm">
                      Sign Up
                    </Button>
                  </Link>
                </div>
              )}
            </div>
          </motion.nav>
        )}
      </AnimatePresence>
    </header>
  );
}
