import { useId } from "react";
import Image from "next/image";
import { cn } from "@/lib/utils";

interface QmsLogoMarkProps {
  className?: string;
  transparent?: boolean;
}

/**
 * Original QMS Pulse emblem: open geometric Q-ring framing an inner concentric
 * cyan pulse arc, quantum core node, and diagonal Q-tail blade.
 */
export function QmsLogoMark({
  className,
  transparent = false,
}: QmsLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `qmsBg-${uid}`;
  const arcId = `qmsArc-${uid}`;
  const tailId = `qmsTail-${uid}`;

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      className={cn("shrink-0", className)}
      aria-label="QMS Pulse logo"
    >
      <defs>
        <linearGradient
          id={bgId}
          x1="4"
          y1="4"
          x2="60"
          y2="60"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#1B2744" />
          <stop offset="58%" stopColor="#253666" />
          <stop offset="100%" stopColor="#324685" />
        </linearGradient>
        <linearGradient
          id={arcId}
          x1="18"
          y1="18"
          x2="40"
          y2="40"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#38BDF8" />
        </linearGradient>
        <linearGradient
          id={tailId}
          x1="35"
          y1="35"
          x2="50"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#38BDF8" />
          <stop offset="100%" stopColor="#A5F3FC" />
        </linearGradient>
      </defs>

      {!transparent ? (
        <>
          <rect
            x="2"
            y="2"
            width="60"
            height="60"
            rx="16"
            fill={`url(#${bgId})`}
          />
          <rect
            x="2.75"
            y="2.75"
            width="58.5"
            height="58.5"
            rx="15.25"
            stroke="#38BDF8"
            strokeOpacity="0.35"
            strokeWidth="1.5"
          />
        </>
      ) : null}

      {/* Outer Q-Ring */}
      <path
        d="M36 44.8A16 16 0 1 1 44.8 36"
        stroke="#FFFFFF"
        strokeWidth="5.2"
        strokeLinecap="round"
      />

      {/* Inner Concentric Pulse Arc */}
      <path
        d="M27 38.3A8.8 8.8 0 1 1 38.3 27"
        stroke={`url(#${arcId})`}
        strokeWidth="3.8"
        strokeLinecap="round"
      />

      {/* Quantum Core Node */}
      <circle cx="30" cy="30" r="3.6" fill="#FFFFFF" />

      {/* Diagonal Q-Tail Blade */}
      <path
        d="M36 36L48.5 48.5"
        stroke={`url(#${tailId})`}
        strokeWidth="5.2"
        strokeLinecap="round"
      />
    </svg>
  );
}

/**
 * Official QMS Network / native QMS token emblem (`/qms-logo.png`).
 */
export function QmsTokenLogo({ className }: { className?: string }) {
  return (
    <Image
      src="/qms-logo.png"
      alt="QMS"
      width={24}
      height={24}
      unoptimized
      className={cn("shrink-0 rounded object-cover", className)}
    />
  );
}
