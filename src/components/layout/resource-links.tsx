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

function getHostnameLabel(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export function SidebarResourcesList({
  onNavigate,
  variant = "list",
}: {
  onNavigate?: () => void;
  variant?: "list" | "grid";
}) {
  if (variant === "grid") {
    return (
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {QMS_OFFICIAL_RESOURCES.map((item) => (
          <a
            key={item.id}
            href={item.url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onNavigate}
            title={item.description}
            className="group flex items-start justify-between gap-3 rounded-xl border border-slate-200/90 bg-[#F8FAFF] p-3.5 text-xs transition-all hover:border-[#0D58F2]/40 hover:bg-blue-50/70 dark:border-[#24345C] dark:bg-[#10182C] dark:hover:border-[#67E8F9]/45 dark:hover:bg-[#172342]"
          >
            <div className="flex min-w-0 items-start gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-200/70 bg-blue-50 text-[#0D58F2] transition-colors group-hover:border-[#0D58F2]/40 group-hover:bg-[#0D58F2] group-hover:text-white dark:border-[#2C4478] dark:bg-[#162344] dark:text-[#67E8F9] dark:group-hover:border-[#67E8F9]/50 dark:group-hover:bg-[#1F3260] dark:group-hover:text-white">
                <ResourceIcon kind={item.icon} className="h-4 w-4" />
              </div>
              <div className="min-w-0 space-y-0.5">
                <p className="truncate font-semibold text-[#0F172A] group-hover:text-[#0D58F2] dark:text-[#F1F5FC] dark:group-hover:text-[#67E8F9]">
                  {item.label}
                </p>
                <p className="line-clamp-1 text-[11px] text-slate-600 dark:text-slate-300">
                  {item.description}
                </p>
                <p className="truncate font-mono text-[10px] text-slate-500 dark:text-slate-400">
                  {getHostnameLabel(item.url)}
                </p>
              </div>
            </div>
            <ExternalLink
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400 transition-colors group-hover:text-[#0D58F2] dark:text-slate-500 dark:group-hover:text-[#67E8F9]"
              aria-hidden="true"
            />
          </a>
        ))}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <p className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400">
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
          className="group flex items-center justify-between gap-2 rounded-lg px-3 py-2 text-xs transition-colors hover:bg-blue-50/70 hover:text-[#0D58F2] dark:hover:bg-[#172342] dark:hover:text-[#67E8F9]"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <ResourceIcon
              kind={item.icon}
              className="h-3.5 w-3.5 shrink-0 text-slate-500 transition-colors group-hover:text-[#0D58F2] dark:text-slate-400 dark:group-hover:text-[#67E8F9]"
            />
            <div className="min-w-0">
              <p className="truncate font-medium text-[#0F172A] group-hover:text-[#0D58F2] dark:text-[#F1F5FC] dark:group-hover:text-[#67E8F9]">
                {item.label}
              </p>
              <p className="truncate text-[10px] text-slate-500 dark:text-slate-400">
                {item.description}
              </p>
            </div>
          </div>
          <ExternalLink
            className="h-3 w-3 shrink-0 text-slate-400 transition-colors group-hover:text-[#6D5DF6] dark:text-slate-500 dark:group-hover:text-[#67E8F9]"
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
