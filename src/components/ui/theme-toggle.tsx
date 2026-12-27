"use client";

import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/components/providers/theme-provider";
import { cn } from "@/lib/utils";

interface ThemeToggleProps {
  tone?: "default" | "on-dark";
  showLabels?: boolean;
  className?: string;
}

export function ThemeToggle({
  tone = "default",
  showLabels = false,
  className,
}: ThemeToggleProps) {
  const { theme, setTheme, mounted } = useTheme();
  const activeTheme = mounted ? theme : "light";
  const isLight = activeTheme === "light";

  const wrapperClass =
    tone === "on-dark"
      ? "border-white/25 bg-white/10 text-white"
      : "border-[#BFD8FF] bg-[#EDF4FF] text-slate-600 dark:border-[#2B3D6B] dark:bg-[#16213E] dark:text-slate-300";

  const lightButtonClass = isLight
    ? tone === "on-dark"
      ? "bg-white text-[#0D58F2] shadow-xs"
      : "bg-white text-[#0D58F2] shadow-xs"
    : tone === "on-dark"
      ? "text-white/75 hover:text-white"
      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white";

  const darkButtonClass = !isLight
    ? tone === "on-dark"
      ? "bg-[#0F172A] text-[#67E8F9] shadow-xs"
      : "bg-[#0D58F2] text-white shadow-xs"
    : tone === "on-dark"
      ? "text-white/75 hover:text-white"
      : "text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white";

  return (
    <div
      role="group"
      aria-label="Theme mode switcher"
      className={cn(
        "inline-flex shrink-0 items-center gap-0.5 rounded-full border p-0.5 transition-colors",
        wrapperClass,
        className
      )}
    >
      <button
        type="button"
        onClick={() => setTheme("light")}
        aria-label="Switch to Light theme"
        aria-pressed={isLight}
        title="Light theme"
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-all",
          lightButtonClass
        )}
      >
        <Sun className="h-3.5 w-3.5" aria-hidden="true" />
        {showLabels ? <span>Light</span> : null}
      </button>

      <button
        type="button"
        onClick={() => setTheme("dark")}
        aria-label="Switch to Dark theme"
        aria-pressed={!isLight}
        title="Dark theme"
        className={cn(
          "inline-flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-semibold transition-all",
          darkButtonClass
        )}
      >
        <Moon className="h-3.5 w-3.5" aria-hidden="true" />
        {showLabels ? <span>Dark</span> : null}
      </button>
    </div>
  );
}
