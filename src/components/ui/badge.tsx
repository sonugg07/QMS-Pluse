import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-transparent bg-[#8665F7]/15 text-[#A78BFA]",
        secondary: "border-white/10 bg-[#151F35] text-[#CBD5E1]",
        cyan: "border-[#36C5D9]/30 bg-[#36C5D9]/10 text-[#36C5D9]",
        outline: "border-white/10 bg-transparent text-[#94A3B8]",
        warning: "border-amber-500/30 bg-amber-500/10 text-amber-300",
        success: "border-emerald-500/30 bg-emerald-500/10 text-emerald-300",
        destructive: "border-red-500/30 bg-red-500/15 text-red-300",
      },
    },
    defaultVariants: {
      variant: "secondary",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <div className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}

export { Badge, badgeVariants };
