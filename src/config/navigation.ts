export type NavIconKey =
  | "overview"
  | "pay"
  | "strategy"
  | "governance"
  | "intelligence"
  | "activity"
  | "settings";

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
    description: "Your QMS workspace at a glance.",
    icon: "overview",
  },
  {
    id: "pay",
    label: "QMS Pay",
    shortLabel: "Pay",
    href: "/pay",
    description: "Send and receive QMS securely.",
    icon: "pay",
  },
  {
    id: "strategy",
    label: "Strategy Lab",
    shortLabel: "Strategy",
    href: "/strategy",
    description: "Create and track QMS lock strategies.",
    icon: "strategy",
  },
  {
    id: "governance",
    label: "Governance & Rewards",
    shortLabel: "Govern",
    href: "/governance",
    description: "Vote on proposals and earn eligible rewards.",
    icon: "governance",
  },
  {
    id: "intelligence",
    label: "Block Intelligence",
    shortLabel: "Network",
    href: "/intelligence",
    description: "Explore live QMS network activity.",
    icon: "intelligence",
  },
  {
    id: "activity",
    label: "Activity Center",
    shortLabel: "Activity",
    href: "/activity",
    description: "Your complete on-chain activity history.",
    icon: "activity",
  },
  {
    id: "settings",
    label: "Settings",
    shortLabel: "Settings",
    href: "/settings",
    description: "Manage wallet and application preferences.",
    icon: "settings",
  },
] as const;
