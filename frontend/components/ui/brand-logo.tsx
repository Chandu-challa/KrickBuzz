import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  href?: string | null;
  size?: "sm" | "md" | "lg";
  glow?: boolean;
  className?: string;
}

const sizeClasses = {
  sm: "h-9 px-2.5 py-1 rounded-xl",
  md: "h-11 px-3 py-1.5 rounded-xl",
  lg: "h-13 px-3.5 py-1.5 rounded-2xl",
};

/**
 * Displays the official KRIKBUZZ LIVE horizontal logo cleanly sized
 * with crisp high contrast on both dark Midnight Cricket and light themes.
 */
export function BrandLogo({
  href = "/",
  size = "md",
  glow = false,
  className,
}: BrandLogoProps) {
  const mark = (
    <span className={cn("relative inline-flex", glow && "kb-logo-glow")}>
      <span
        className={cn(
          "relative z-10 inline-flex items-center justify-center border border-border/50 bg-white shadow-sm",
          sizeClasses[size],
          className
        )}
      >
        <Image
          src="/assets/branding/logo.webp"
          alt="KRIKBUZZ LIVE"
          width={816}
          height={238}
          priority
          className="h-full w-auto object-contain"
        />
      </span>
    </span>
  );

  if (!href) return mark;

  return (
    <Link
      href={href}
      aria-label="KRIKBUZZ LIVE home"
      className="inline-flex items-center rounded-xl transition-transform hover:scale-[1.02]"
    >
      {mark}
    </Link>
  );
}
