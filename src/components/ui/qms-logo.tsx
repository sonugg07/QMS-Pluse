import { useId } from "react";
import { cn } from "@/lib/utils";

interface QmsLogoMarkProps {
  className?: string;
  transparent?: boolean;
}

/**
 * Custom vector QMS Pulse logo mark: geometric notched Quantum Q-Frame
 * with glowing cyan diamond core and diagonal Q tail.
 */
export function QmsLogoMark({
  className,
  transparent = false,
}: QmsLogoMarkProps) {
  const uid = useId().replace(/:/g, "");
  const bgId = `qmsBg-${uid}`;
  const accentId = `qmsAccent-${uid}`;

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
          <stop offset="0%" stopColor="#0E57EB" />
          <stop offset="55%" stopColor="#3B4CE8" />
          <stop offset="100%" stopColor="#7C3AED" />
        </linearGradient>
        <linearGradient
          id={accentId}
          x1="22"
          y1="22"
          x2="50"
          y2="50"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#A5F3FC" />
          <stop offset="100%" stopColor="#38BDF8" />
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
            strokeOpacity="0.22"
            strokeWidth="1.5"
          />
        </>
      ) : null}

      <path
        d="M24 16H36C41.523 16 46 20.477 46 26V34.5M41 44H24C18.477 44 14 39.523 14 34V26C14 20.477 18.477 16 24 16"
        stroke="#FFFFFF"
        strokeWidth="5.2"
        strokeLinecap="round"
      />
      <path
        d="M30 23.5L36.5 30L30 36.5L23.5 30L30 23.5Z"
        fill={`url(#${accentId})`}
      />
      <path
        d="M35.5 35.5L48.5 48.5"
        stroke={`url(#${accentId})`}
        strokeWidth="5.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
