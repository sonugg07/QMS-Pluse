import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowRight } from "lucide-react";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface ModuleCardProps {
  title: string;
  description: string;
  href: string;
  ctaLabel: string;
  phaseLabel: string;
  icon: ReactNode;
  capabilities: readonly string[];
}

export function ModuleCard({
  title,
  description,
  href,
  ctaLabel,
  phaseLabel,
  icon,
  capabilities,
}: ModuleCardProps) {
  return (
    <Card className="flex flex-col justify-between">
      <div>
        <CardHeader>
          <div className="flex items-start justify-between gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-secondary text-accent">
              {icon}
            </div>
            <Badge variant="secondary" className="font-mono text-[11px]">
              {phaseLabel}
            </Badge>
          </div>
          <CardTitle className="pt-3">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </CardHeader>
        <CardContent>
          <ul className="space-y-1.5 text-xs text-muted-foreground">
            {capabilities.map((capability) => (
              <li key={capability} className="flex items-center gap-2">
                <span
                  className="h-1.5 w-1.5 shrink-0 rounded-full bg-accent/70"
                  aria-hidden="true"
                />
                <span>{capability}</span>
              </li>
            ))}
          </ul>
        </CardContent>
      </div>
      <CardFooter>
        <Button asChild variant="secondary" size="sm" className="w-full justify-between">
          <Link href={href}>
            <span>{ctaLabel}</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
