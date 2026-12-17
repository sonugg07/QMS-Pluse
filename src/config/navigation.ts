export type NavIconKey = "overview" | "pay" | "intelligence" | "activity";

export interface NavItem {
  readonly id: string;
  readonly label: string;
  readonly shortLabel: string;
  readonly href: string;
  readonly description: string;
  readonly icon: NavIconKey;
}

export const PRIMARY_NAV_ITEMS: readonly NavItem[] = [
  {
    id: "overview",
    label: "Overview",
    shortLabel: "Overview",
    href: "/dashboard",
    description: "Workspace summary and live QMS Testnet telemetry",
    icon: "overview",
  },
  {
    id: "pay",
    label: "QMS Pay",
    shortLabel: "Pay",
    href: "/pay",
    description: "Send QMS, payment requests, QR links, and group splits",
    icon: "pay",
  },
  {
    id: "intelligence",
    label: "Block Intelligence",
    shortLabel: "Network",
    href: "/intelligence",
    description: "Blocks, rewards, finality, and difficulty analytics",
    icon: "intelligence",
  },
  {
    id: "activity",
    label: "Activity Center",
    shortLabel: "Activity",
    href: "/activity",
    description: "Personal transactions, splits, and network events",
    icon: "activity",
  },
] as const;
