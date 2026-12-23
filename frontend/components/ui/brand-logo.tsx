import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";

interface BrandLogoProps {
  href?: string | null;
  size?: "sm" | "md" | "lg";
  /**
   * "image": official cropped logo inside a crisp white pill (navbar/footer/light mode).
   * "dark": seamless glowing inline vector lockup for dark stadium glass cards.
   */
  variant?: "image" | "dark";
  glow?: boolean;
  className?: string;
}

const sizeClasses = {
  sm: "h-9 px-2.5 py-1 rounded-xl",
  md: "h-11 px-3 py-1.5 rounded-xl",
  lg: "h-13 px-3.5 py-1.5 rounded-2xl",
};

const darkWordmarkSizes = {
  sm: { icon: "h-8 w-8", text: "text-base", pill: "text-[9px] px-1.5 py-0.5" },
  md: { icon: "h-10 w-10", text: "text-xl", pill: "text-[10px] px-2 py-0.5" },
  lg: { icon: "h-12 w-12", text: "text-2xl", pill: "text-[10.5px] px-2 py-0.5" },
};

function CricketBallEmblem({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      {/* Signal broadcast arcs */}
      <path
        d="M27 7a17 17 0 0 1 14 14"
        stroke="#00D68F"
        strokeWidth="2.8"
        strokeLinecap="round"
        opacity="0.95"
      />
      <path
        d="M27 13a11 11 0 0 1 8 8"
        stroke="#FFFFFF"
        strokeWidth="2.5"
        strokeLinecap="round"
        opacity="0.7"
      />
      {/* Motion tail swooshes */}
      <path
        d="M11 33c-3 3-4 6-3 8 4 0 8-2 12-5"
        stroke="#00D68F"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.75"
      />
      {/* Cricket ball core */}
      <circle
        cx="22"
        cy="26"
        r="12"
        fill="#081525"
        stroke="#00D68F"
        strokeWidth="2.6"
      />
      {/* Glowing seam */}
      <path
        d="M13.5 18.5 30.5 33.5"
        stroke="#FFFFFF"
        strokeWidth="2"
        strokeLinecap="round"
      />
      <path
        d="M16 16.5 32.5 31"
        stroke="#00D68F"
        strokeWidth="1.2"
        strokeLinecap="round"
        strokeDasharray="2.2 2.4"
      />
      {/* Broadcast dot */}
      <circle cx="30" cy="18" r="2.6" fill="#00D68F" />
    </svg>
  );
}

export function BrandLogo({
  href = "/",
  size = "md",
  variant = "image",
  glow = false,
  className,
}: BrandLogoProps) {
  const mark =
    variant === "dark" ? (
      <span
        className={cn(
          "relative inline-flex items-center gap-2.5",
          glow && "kb-logo-glow",
          className
        )}
      >
        <span className="relative z-10 flex items-center justify-center drop-shadow-[0_0_14px_rgba(0,214,143,0.45)]">
          <CricketBallEmblem className={darkWordmarkSizes[size].icon} />
        </span>
        <span className="relative z-10 inline-flex flex-col leading-none">
          <span
            className={cn(
              "font-extrabold tracking-tight text-white",
              darkWordmarkSizes[size].text
            )}
          >
            KRIK<span className="text-[#00D68F]">BUZZ</span>
          </span>
          <span
            className={cn(
              "mt-0.5 inline-flex w-fit items-center gap-1 rounded bg-[#00D68F] font-extrabold uppercase tracking-wider text-[#031C14]",
              darkWordmarkSizes[size].pill
            )}
          >
            LIVE
            <span className="h-1 w-1 rounded-full bg-white" />
          </span>
        </span>
      </span>
    ) : (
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
