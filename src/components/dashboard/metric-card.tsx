import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { AnimatedNumber } from "@/components/ui/animated-number";
import { cn } from "@/lib/utils";

interface MetricCardProps {
  title: string;
  value: string;
  numericValue?: number | null;
  numericDecimals?: number;
  numericPrefix?: string;
  unit?: string;
  statusLabel: string;
  statusVariant?: "outline" | "secondary" | "cyan" | "warning" | "success" | "destructive";
  icon?: ReactNode;
  loading?: boolean;
  className?: string;
}

export function MetricCard({
  title,
  value,
  numericValue,
  numericDecimals = 0,
  numericPrefix = "",
  unit,
  statusLabel,
  statusVariant = "outline",
  icon,
  loading = false,
  className,
}: MetricCardProps) {
  return (
    <Card className={cn("flex flex-col justify-between", className)}>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium uppercase tracking-wider text-[#475569]">
          {title}
        </CardTitle>
        {icon ? <div className="text-[#0E57EB]">{icon}</div> : null}
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-3">
            <Skeleton className="h-7 w-28" />
            <Skeleton className="h-5 w-36" />
          </div>
        ) : (
          <>
            <div className="flex items-baseline gap-2">
              <span className="font-mono text-2xl font-semibold tracking-tight tabular-nums text-[#0B1120]">
                {numericValue !== undefined ? (
                  <AnimatedNumber
                    value={numericValue}
                    decimals={numericDecimals}
                    prefix={numericPrefix}
                    fallback={value}
                  />
                ) : (
                  value
                )}
              </span>
              {unit ? (
                <span className="font-mono text-xs text-[#475569]">{unit}</span>
              ) : null}
            </div>
            <div className="mt-3">
              <Badge variant={statusVariant} className="text-[11px] font-normal">
                {statusLabel}
              </Badge>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
