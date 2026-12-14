import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import type { LucideIcon } from "lucide-react";

export interface ReminderBlock {
  label: string;
  value: number;
  variant: "destructive" | "warning" | "success" | "neutral";
}

interface ReminderCardProps {
  title: string;
  description: string;
  icon: LucideIcon;
  blocks: ReminderBlock[];
  viewAllPath: string;
}

const VARIANT_STYLES: Record<ReminderBlock["variant"], { wrapper: string; icon: string; value: string }> = {
  destructive: {
    wrapper: "border-destructive/30 bg-destructive/5",
    icon: "text-destructive",
    value: "text-destructive",
  },
  warning: {
    wrapper: "border-warning/30 bg-warning/5",
    icon: "text-warning",
    value: "text-warning",
  },
  success: {
    wrapper: "border-success/30 bg-success/5",
    icon: "text-success",
    value: "text-success",
  },
  neutral: {
    wrapper: "border-border",
    icon: "text-primary",
    value: "text-foreground",
  },
};

/** Compact KPI reminder card used across the dashboard for cross-module alerts. */
export function ReminderCard({ title, description, icon: Icon, blocks, viewAllPath }: ReminderCardProps) {
  const navigate = useNavigate();

  return (
    <Card
      className="cursor-pointer transition-colors hover:bg-accent/50"
      onClick={() => navigate(viewAllPath)}
    >
      <CardHeader className="flex flex-row items-center justify-between">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Icon className="h-4 w-4" />
            {title}
          </CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <Button variant="outline" size="sm" onClick={() => navigate(viewAllPath)}>
          Ver todo
        </Button>
      </CardHeader>
      <CardContent>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {blocks.map((block) => {
            const style = VARIANT_STYLES[block.variant];
            return (
              <div key={block.label} className={`flex items-center gap-3 rounded-lg border p-3 ${style.wrapper}`}>
                <Badge variant={block.variant === "neutral" ? "secondary" : block.variant} className="h-6 px-2">
                  {block.value}
                </Badge>
                <p className="text-xs text-muted-foreground">{block.label}</p>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}
