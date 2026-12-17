"use client";

import { Activity, Blocks, CheckCircle2, ShieldCheck } from "lucide-react";
import { AnimatedNumber } from "@/components/ui/animated-number";

interface HeroOrbitalProps {
  latestBlock: number | null;
  finalizedBlock: number | null;
  transactionsToday: number | null;
  wsConnected: boolean;
  gasLabel: string;
}

export function HeroOrbital({
  latestBlock,
  finalizedBlock,
  transactionsToday,
  wsConnected,
  gasLabel,
}: HeroOrbitalProps) {
  return (
    <div className="relative mx-auto flex h-[360px] w-full max-w-[460px] items-center justify-center sm:h-[420px]">
      {/* Outer Violet Ring with Orbiting Satellite */}
      <div
        aria-hidden="true"
        className="animate-qms-orbit-slow absolute h-[290px] w-[290px] rounded-full border border-dashed border-[#8665F7]/40 sm:h-[340px] sm:w-[340px]"
      >
        <span className="absolute -top-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#A78BFA] shadow-[0_0_12px_2px_rgba(167,139,250,0.8)]" />
      </div>

      {/* Tilted Cyan Orbital Ring with Counter-Orbiting Node */}
      <div
        aria-hidden="true"
        className="absolute h-[300px] w-[300px] rotate-[-18deg] scale-y-[0.58] sm:h-[350px] sm:w-[350px]"
      >
        <div className="animate-qms-orbit-reverse relative h-full w-full rounded-full border-2 border-[#36C5D9]/55 shadow-[0_0_24px_-6px_rgba(54,197,217,0.45)]">
          <span className="absolute -bottom-1.5 left-1/2 h-3 w-3 -translate-x-1/2 rounded-full bg-[#36C5D9] shadow-[0_0_14px_3px_rgba(54,197,217,0.85)]" />
        </div>
      </div>

      {/* Core Wireframe Sphere SVG */}
      <div className="relative flex h-48 w-48 items-center justify-center rounded-full bg-gradient-to-br from-[#1B2B5C]/90 via-[#121D3D] to-[#0A1024] shadow-[0_0_70px_-10px_rgba(134,101,247,0.5)] sm:h-56 sm:w-56">
        <svg
          viewBox="0 0 220 220"
          className="h-full w-full opacity-90"
          aria-hidden="true"
        >
          <defs>
            <radialGradient id="qmsSphereGlow" cx="35%" cy="30%" r="70%">
              <stop offset="0%" stopColor="#36C5D9" stopOpacity="0.4" />
              <stop offset="55%" stopColor="#8665F7" stopOpacity="0.2" />
              <stop offset="100%" stopColor="#090E1B" stopOpacity="0.05" />
            </radialGradient>
            <path
              id="qmsLatitudePath"
              d="M 14 110 A 96 34 0 1 0 206 110 A 96 34 0 1 0 14 110"
            />
            <path
              id="qmsMeridianPath"
              d="M 110 14 A 42 96 0 1 0 110 206 A 42 96 0 1 0 110 14"
            />
          </defs>

          <circle
            cx="110"
            cy="110"
            r="96"
            fill="url(#qmsSphereGlow)"
            stroke="#36C5D9"
            strokeOpacity="0.4"
            strokeWidth="1"
          />

          {/* Slowly rotating inner wireframe group */}
          <g style={{ transformOrigin: "110px 110px" }}>
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 110 110"
              to="360 110 110"
              dur="40s"
              repeatCount="indefinite"
            />
            <ellipse
              cx="110"
              cy="110"
              rx="96"
              ry="34"
              fill="none"
              stroke="#A78BFA"
              strokeOpacity="0.32"
              strokeWidth="1"
            />
            <ellipse
              cx="110"
              cy="110"
              rx="96"
              ry="66"
              fill="none"
              stroke="#36C5D9"
              strokeOpacity="0.25"
              strokeWidth="1"
            />
            <ellipse
              cx="110"
              cy="110"
              rx="42"
              ry="96"
              fill="none"
              stroke="#8665F7"
              strokeOpacity="0.35"
              strokeWidth="1"
            />
            <ellipse
              cx="110"
              cy="110"
              rx="76"
              ry="96"
              fill="none"
              stroke="#36C5D9"
              strokeOpacity="0.22"
              strokeWidth="1"
            />
          </g>

          <line
            x1="14"
            y1="110"
            x2="206"
            y2="110"
            stroke="#36C5D9"
            strokeOpacity="0.24"
            strokeWidth="1"
          />
          <line
            x1="110"
            y1="14"
            x2="110"
            y2="206"
            stroke="#8665F7"
            strokeOpacity="0.28"
            strokeWidth="1"
          />

          {/* Orbiting telemetry pulses along sphere paths */}
          <circle r="3" fill="#36C5D9">
            <animateMotion dur="7s" repeatCount="indefinite">
              <mpath href="#qmsLatitudePath" />
            </animateMotion>
          </circle>
          <circle r="2.8" fill="#A78BFA">
            <animateMotion dur="9s" repeatCount="indefinite">
              <mpath href="#qmsMeridianPath" />
            </animateMotion>
          </circle>

          {/* Pulsing anchor nodes */}
          <circle
            cx="72"
            cy="76"
            r="3"
            fill="#36C5D9"
            className="animate-qms-node-pulse"
          />
          <circle
            cx="148"
            cy="86"
            r="3"
            fill="#A78BFA"
            className="animate-qms-node-pulse"
            style={{ animationDelay: "1.1s" }}
          />
          <circle
            cx="122"
            cy="146"
            r="3"
            fill="#36C5D9"
            className="animate-qms-node-pulse"
            style={{ animationDelay: "2.2s" }}
          />
        </svg>
      </div>

      {/* Floating Live Telemetry Cards (strictly real network data) */}
      <div className="qms-glass absolute left-1 top-3 flex items-center gap-2.5 rounded-xl border border-white/10 px-3 py-2 transition-transform duration-200 hover:-translate-y-0.5 sm:left-2 sm:top-5">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#36C5D9]/15 text-[#36C5D9]">
          <Blocks className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            Latest Block
          </p>
          <p className="font-mono text-xs font-semibold text-[#F1F5FC]">
            <AnimatedNumber value={latestBlock} prefix="#" fallback="Syncing…" />
          </p>
        </div>
      </div>

      <div className="qms-glass absolute right-1 top-8 flex items-center gap-2.5 rounded-xl border border-white/10 px-3 py-2 transition-transform duration-200 hover:-translate-y-0.5 sm:right-2 sm:top-10">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#8665F7]/20 text-[#A78BFA]">
          <Activity className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            Txs Today
          </p>
          <p className="font-mono text-xs font-semibold text-[#F1F5FC]">
            <AnimatedNumber value={transactionsToday} fallback="—" />
          </p>
        </div>
      </div>

      <div className="qms-glass absolute bottom-8 left-1 flex items-center gap-2.5 rounded-xl border border-white/10 px-3 py-2 transition-transform duration-200 hover:-translate-y-0.5 sm:bottom-6 sm:left-3">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-400">
          <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            Finalized Head
          </p>
          <p className="font-mono text-xs font-semibold text-[#F1F5FC]">
            <AnimatedNumber value={finalizedBlock} prefix="#" fallback="—" />{" "}
            <span className="text-[10px] font-normal text-emerald-400">
              {wsConnected ? "· WS Live" : "· HTTPS"}
            </span>
          </p>
        </div>
      </div>

      <div className="qms-glass absolute bottom-3 right-1 flex items-center gap-2.5 rounded-xl border border-white/10 px-3 py-2 transition-transform duration-200 hover:-translate-y-0.5 sm:bottom-4 sm:right-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#36C5D9]/15 text-[#36C5D9]">
          <ShieldCheck className="h-4 w-4" aria-hidden="true" />
        </div>
        <div>
          <p className="text-[10px] font-medium uppercase tracking-wider text-[#94A3B8]">
            Chain 19480 Gas
          </p>
          <p className="font-mono text-xs font-semibold text-[#F1F5FC]">
            {gasLabel}
          </p>
        </div>
      </div>
    </div>
  );
}
