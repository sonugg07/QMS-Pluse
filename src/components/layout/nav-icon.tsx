import {
  Activity,
  Cpu,
  FlaskConical,
  LayoutGrid,
  Settings,
  Vote,
  Wallet,
} from "lucide-react";
import type { NavIconKey } from "@/config/navigation";

interface NavIconProps {
  icon: NavIconKey;
  className?: string;
}

export function NavIcon({ icon, className }: NavIconProps) {
  switch (icon) {
    case "overview":
      return <LayoutGrid className={className} aria-hidden="true" />;
    case "pay":
      return <Wallet className={className} aria-hidden="true" />;
    case "strategy":
      return <FlaskConical className={className} aria-hidden="true" />;
    case "governance":
      return <Vote className={className} aria-hidden="true" />;
    case "intelligence":
      return <Cpu className={className} aria-hidden="true" />;
    case "activity":
      return <Activity className={className} aria-hidden="true" />;
    case "settings":
      return <Settings className={className} aria-hidden="true" />;
  }
}
