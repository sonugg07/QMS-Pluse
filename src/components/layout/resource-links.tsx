import {
  Activity,
  BookOpen,
  Compass,
  Droplets,
  ExternalLink,
  Globe,
  Send,
} from "lucide-react";
import {
  QMS_OFFICIAL_RESOURCES,
  type QmsOfficialResource,
} from "@/config/network";
import { cn } from "@/lib/utils";

function ResourceIcon({
  kind,
  className,
}: {
  kind: QmsOfficialResource["icon"];
  className?: string;
}) {
  switch (kind) {
    case "website":
      return <Globe className={className} aria-hidden="true" />;
    case "docs":
      return <BookOpen className={className} aria-hidden="true" />;
    case "x":
      return (
        <svg
          viewBox="0 0 24 24"
          fill="currentColor"
          className={className}
          aria-hidden="true"
        >
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "telegram":
      return <Send className={className} aria-hidden="true" />;
    case "explorer":
      return <Compass className={className} aria-hidden="true" />;
    case "faucet":
      return <Droplets className={className} aria-hidden="true" />;
    case "status":
      return <Activity className={className} aria-hidden="true" />;
  }
}

export function SidebarResourcesList({
  onNavigate,
}: {
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-[#94A3B8]">
        Official QMS Resources
      </p>
      {QMS_OFFICIAL_RESOURCES.map((item) => (
        <a
          key={item.id}
          href={item.url}
          target="_blank"
          rel="noopener noreferrer"
          onClick={onNavigate}
          title={item.description}
          className="group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition-colors hover:bg-[#151F35] hover:text-[#F1F5FC]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ResourceIcon
              kind={item.icon}
              className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] transition-colors group-hover:text-[#36C5D9]"
            />
            <div className="min-w-0">
              <p className="truncate font-medium text-[#CBD5E1] group-hover:text-[#F1F5FC]">
                {item.label}
              </p>
              <p className="truncate text-[10px] text-[#94A3B8]/80">
                {item.description}
              </p>
            </div>
          </div>
          <ExternalLink
            className="h-3 w-3 shrink-0 text-[#94A3B8]/60 transition-colors group-hover:text-[#A78BFA]"
            aria-hidden="true"
          />
        </a>
      ))}
    </div>
  );
}

export function FooterResourcesLinks({ className }: { className?: string }) {
  return (
    <ul className={cn("grid grid-cols-1 gap-2 sm:grid-cols-2", className)}>
      {QMS_OFFICIAL_RESOURCES.map((item) => (
        <li key={item.id}>
          <a
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-center gap-2 text-xs text-[#94A3B8] transition-colors hover:text-[#F1F5FC]"
          >
            <ResourceIcon
              kind={item.icon}
              className="h-3.5 w-3.5 shrink-0 text-[#94A3B8] group-hover:text-[#36C5D9]"
            />
            <span>{item.label}</span>
            <ExternalLink
              className="h-3 w-3 opacity-60 transition-opacity group-hover:opacity-100"
              aria-hidden="true"
            />
          </a>
        </li>
      ))}
    </ul>
  );
}
