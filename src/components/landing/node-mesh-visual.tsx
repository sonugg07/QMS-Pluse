"use client";

import { QMS_TESTNET } from "@/config/network";
import { formatDurationMs } from "@/lib/format";

interface NodeMeshVisualProps {
  latencyMs: number | null;
  avgBlockTimeMs: number | null;
  wsConnected: boolean;
}

const NODES = [
  { x: 75, y: 65, r: 8, color: "#8665F7" },
  { x: 145, y: 45, r: 7, color: "#36C5D9" },
  { x: 245, y: 55, r: 9, color: "#A78BFA" },
  { x: 315, y: 95, r: 7, color: "#36C5D9" },
  { x: 60, y: 155, r: 7, color: "#36C5D9" },
  { x: 115, y: 235, r: 8, color: "#8665F7" },
  { x: 285, y: 215, r: 9, color: "#A78BFA" },
  { x: 335, y: 165, r: 6, color: "#36C5D9" },
  { x: 205, y: 255, r: 7, color: "#36C5D9" },
] as const;

const EDGES: ReadonlyArray<readonly [number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [0, 4],
  [4, 5],
  [5, 8],
  [8, 6],
  [6, 7],
  [7, 3],
  [1, 4],
  [2, 6],
  [0, 2],
  [5, 6],
];

const PULSE_PATHS = [
  "M 75 65 L 200 150",
  "M 245 55 L 200 150",
  "M 60 155 L 200 150",
  "M 285 215 L 200 150",
  "M 315 95 L 245 55 L 145 45 L 75 65",
  "M 115 235 L 205 255 L 285 215 L 335 165",
] as const;

export function NodeMeshVisual({
  latencyMs,
  avgBlockTimeMs,
  wsConnected,
}: NodeMeshVisualProps) {
  return (
    <div className="qms-glass relative overflow-hidden rounded-2xl border border-white/[0.08] p-5">
      <div className="relative h-72 w-full sm:h-80">
        <svg viewBox="0 0 400 300" className="h-full w-full" aria-hidden="true">
          {EDGES.map(([a, b], idx) => {
            const na = NODES[a]!;
            const nb = NODES[b]!;
            return (
              <line
                key={idx}
                x1={na.x}
                y1={na.y}
                x2={nb.x}
                y2={nb.y}
                stroke="#8665F7"
                strokeOpacity="0.25"
                strokeWidth="1"
              />
            );
          })}

          {NODES.map((n, idx) => (
            <line
              key={`spoke-${idx}`}
              x1="200"
              y1="150"
              x2={n.x}
              y2={n.y}
              stroke="#36C5D9"
              strokeOpacity="0.2"
              strokeWidth="1"
            />
          ))}

          {/* Animated data packets flowing across the QMS mesh */}
          {PULSE_PATHS.map((d, idx) => (
            <circle
              key={`packet-${idx}`}
              r="2.6"
              fill={idx % 2 === 0 ? "#36C5D9" : "#A78BFA"}
            >
              <animateMotion
                path={d}
                dur={`${3.2 + idx * 0.55}s`}
                begin={`${idx * 0.4}s`}
                repeatCount="indefinite"
              />
            </circle>
          ))}

          {/* Rotating Center QMS Core */}
          <ellipse
            cx="200"
            cy="150"
            rx="68"
            ry="24"
            transform="rotate(-16 200 150)"
            fill="none"
            stroke="#36C5D9"
            strokeOpacity="0.65"
            strokeWidth="1.2"
          />
          <circle
            cx="200"
            cy="150"
            r="44"
            fill="#101A36"
            stroke="#36C5D9"
            strokeOpacity="0.45"
            strokeWidth="1"
          />
          <circle
            cx="200"
            cy="150"
            r="30"
            fill="none"
            stroke="#8665F7"
            strokeDasharray="6 4"
            strokeOpacity="0.55"
            strokeWidth="1.2"
          >
            <animateTransform
              attributeName="transform"
              type="rotate"
              from="0 200 150"
              to="360 200 150"
              dur="18s"
              repeatCount="indefinite"
            />
          </circle>
          <circle
            cx="200"
            cy="150"
            r="5"
            fill="#36C5D9"
            className="animate-qms-node-pulse"
          />

          {NODES.map((n, idx) => (
            <g key={idx}>
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r + 4}
                fill={n.color}
                fillOpacity="0.16"
                className="animate-qms-node-pulse"
                style={{ animationDelay: `${idx * 0.35}s` }}
              />
              <circle
                cx={n.x}
                cy={n.y}
                r={n.r}
                fill={n.color}
                fillOpacity="0.92"
              />
            </g>
          ))}
        </svg>

        <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-[#090E1B]/90 px-4 py-3 text-xs backdrop-blur-md">
          <div className="flex items-center gap-2.5">
            <span
              className={`h-2.5 w-2.5 rounded-full ${
                wsConnected ? "bg-emerald-400" : "bg-[#36C5D9]"
              }`}
            />
            <div>
              <p className="font-medium text-[#F1F5FC]">
                {QMS_TESTNET.name} Telemetry
              </p>
              <p className="text-[11px] text-[#94A3B8]">
                Chain ID {QMS_TESTNET.chainId} ·{" "}
                {wsConnected ? "WebSocket Stream" : "HTTPS RPC"}
              </p>
            </div>
          </div>

          <div className="text-right font-mono">
            <p className="text-xs font-semibold text-[#36C5D9]">
              {avgBlockTimeMs !== null
                ? `${formatDurationMs(avgBlockTimeMs)} BLOCK`
                : formatDurationMs(latencyMs)}
            </p>
            <p className="text-[10px] text-[#94A3B8]">
              {latencyMs !== null ? `RPC ${latencyMs}ms` : "LIVE"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
