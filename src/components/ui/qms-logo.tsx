import { useId } from "react";
import { cn } from "@/lib/utils";

interface QmsLogoMarkProps {
  className?: string;
  transparent?: boolean;
}

/**
 * Custom vector QMS Pulse logo mark: geometric Q ring integrated with a pulse waveform.
 * Scales crisply at any size and supports transparent rendering inside colored medallions.
 */
export function QmsLogoMark({
  className,
  transparent = false,
}: QmsLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `qmsBg-${uid}`;
  const strokeId = `qmsStroke-${uid}`;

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
          x1="8"
          y1="6"
          x2="58"
          y2="58"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0B142B" />
          <stop offset="100%" stopColor="#132248" />
        </linearGradient>
        <linearGradient
          id={strokeId}
          x1="12"
          y1="12"
          x2="54"
          y2="52"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#36C5D9" />
          <stop offset="52%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#8665F7" />
        </linearGradient>
      </defs>

      {!transparent ? (
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="16"
          fill={`url(#${bgId})`}
          stroke={`url(#${strokeId})`}
          strokeWidth="2.5"
        />
      ) : null}

      <path
        d="M32 14C22.059 14 14 22.059 14 32C14 41.941 22.059 50 32 50C36.69 50 40.96 48.206 44.17 45.27"
        stroke={transparent ? "#FFFFFF" : `url(#${strokeId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
      />
      <path
        d="M47.8 40.6C49.21 38.04 50 35.11 50 32C50 22.059 41.941 14 32 14"
        stroke={transparent ? "#FFFFFF" : `url(#${strokeId})`}
        strokeWidth="4.6"
        strokeLinecap="round"
        strokeOpacity="0.45"
      />
      <path
        d="M19 32H25.5L29 24.5L34 39.5L37.5 31H43L49.5 47.5"
        stroke={transparent ? "#36C5D9" : "#FFFFFF"}
        strokeWidth="3.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
