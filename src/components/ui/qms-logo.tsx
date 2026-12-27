import { useId } from "react";
import { cn } from "@/lib/utils";

interface QmsLogoMarkProps {
  className?: string;
  transparent?: boolean;
}

/**
 * Original QMS Pulse emblem: geometric Q-ring intersected by a live
 * pulse waveform exiting diagonally as the Q-tail.
 */
export function QmsLogoMark({
  className,
  transparent = false,
}: QmsLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `qmsBg-${uid}`;
  const pulseId = `qmsPulse-${uid}`;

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
          <stop offset="0%" stopColor="#0D58F2" />
          <stop offset="52%" stopColor="#4353F4" />
          <stop offset="100%" stopColor="#6D5DF6" />
        </linearGradient>
        <linearGradient
          id={pulseId}
          x1="14"
          y1="32"
          x2="50"
          y2="48"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A5F3FC" />
          <stop offset="55%" stopColor="#FFFFFF" />
          <stop offset="100%" stopColor="#67E8F9" />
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
            stroke="#FFFFFF"
            strokeOpacity="0.24"
            strokeWidth="1.5"
          />
        </>
      ) : null}

      {/* Upper Q Ring Arc */}
      <path
        d="M16 26.5A15.8 15.8 0 0 1 46.5 28.5"
        stroke="#FFFFFF"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Lower Q Ring Arc */}
      <path
        d="M18.2 39.8A15.8 15.8 0 0 0 38.5 44.6"
        stroke="#FFFFFF"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Pulse Waveform + Diagonal Q Tail */}
      <path
        d="M14.5 33H22.5L27.5 22L33.5 40.5L38 32.5L48.5 47.5"
        stroke={`url(#${pulseId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Pulse Terminal Spark */}
      <circle cx="49" cy="48" r="2.8" fill="#A5F3FC" />
    </svg>
  );
}
