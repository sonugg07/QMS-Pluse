import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium transition-colors",
  {
    variants: {
      variant: {
        default: "border-[#6D5DF6]/20 bg-[#6D5DF6]/10 text-[#5B4CE6] dark:border-[#6D5DF6]/35 dark:bg-[#6D5DF6]/20 dark:text-[#C4B5FD]",
        secondary: "border-slate-200 bg-slate-100 text-slate-700 dark:border-[#2A3B68] dark:bg-[#182442] dark:text-slate-200",
        cyan: "border-[#0D58F2]/25 bg-[#0D58F2]/10 text-[#0D58F2] dark:border-[#38BDF8]/30 dark:bg-[#38BDF8]/15 dark:text-[#67E8F9]",
        outline: "border-slate-200 bg-white text-slate-600 dark:border-[#2A3B68] dark:bg-[#151F38] dark:text-slate-300",
        warning: "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/15 dark:text-amber-300",
        success: "border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-500/30 dark:bg-emerald-500/15 dark:text-emerald-300",
        destructive: "border-red-200 bg-red-50 text-red-700 dark:border-red-500/30 dark:bg-red-500/15 dark:text-red-300",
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
