import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { KpiValue } from "@/lib/gerencial-types";
import { TRAFFIC_BG } from "@/lib/gerencial-types";
import { formatCurrency, formatNumber, formatPercent } from "@/lib/gerencial-period";

interface KpiCardProps {
  kpi: KpiValue;
  onClick?: () => void;
  compact?: boolean;
}

const lightLabel: Record<string, string> = {
  green: "Cumple",
  yellow: "Cerca",
  red: "Incumple",
  neutral: "—",
};

export default function KpiCard({ kpi, onClick, compact }: KpiCardProps) {
  const fmtValue = () => {
    if (kpi.unit === "currency") return formatCurrency(kpi.value);
    if (kpi.unit === "count") return formatNumber(kpi.value);
    return formatPercent(kpi.percent);
  };

  const TrendIcon =
    kpi.trend === "up" ? ArrowUpRight : kpi.trend === "down" ? ArrowDownRight : Minus;
  const trendColor =
    kpi.trend === "up"
      ? kpi.higherIsBetter
        ? "text-success"
        : "text-destructive"
      : kpi.trend === "down"
        ? kpi.higherIsBetter
          ? "text-destructive"
          : "text-success"
        : "text-muted-foreground";

  return (
    <Card
      className={`group relative overflow-hidden ${onClick ? "cursor-pointer transition-shadow hover:shadow-md" : ""}`}
      onClick={onClick}
    >
      <span className={`absolute inset-y-0 left-0 w-1 ${TRAFFIC_BG[kpi.light].split(" ").find((c) => c.startsWith("bg-"))}`} />
      <CardContent className={compact ? "p-3" : "p-4"}>
        <div className="flex items-start justify-between gap-2">
          <p className="line-clamp-2 text-xs font-medium text-muted-foreground">{kpi.label}</p>
          <Badge variant="outline" className={`shrink-0 ${TRAFFIC_BG[kpi.light]}`}>
            {lightLabel[kpi.light]}
          </Badge>
        </div>
        <div className="mt-1 flex items-baseline gap-2">
          <span className="font-display text-xl font-semibold text-foreground">{fmtValue()}</span>
          {kpi.percent != null && kpi.unit !== "percent" && (
            <span className="text-xs text-muted-foreground">{formatPercent(kpi.percent)}</span>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between text-xs">
          <span className="text-muted-foreground">
            {kpi.unit === "currency"
              ? `Base: ${formatCurrency(kpi.base)}`
              : `${formatNumber(kpi.value)} / ${formatNumber(kpi.base)}`}
          </span>
          {kpi.delta != null && (
            <span className={`flex items-center gap-0.5 ${trendColor}`}>
              <TrendIcon className="h-3 w-3" />
              {formatNumber(Math.abs(kpi.delta), 1)}pp
            </span>
          )}
        </div>
        {kpi.meta != null && (
          <div className="mt-1 text-[10px] text-muted-foreground">Meta: {kpi.unit === "percent" ? `${kpi.meta}%` : formatNumber(kpi.meta)}</div>
        )}
      </CardContent>
    </Card>
  );
}
