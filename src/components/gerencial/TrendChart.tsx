import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Legend } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MonthPoint } from "@/lib/gerencial-types";
import { monthLabel, formatNumber, formatCurrency, formatPercent } from "@/lib/gerencial-period";

interface TrendChartProps {
  title: string;
  description?: string;
  series: Array<{ key: string; name: string; points: MonthPoint[]; color?: string }>;
  format?: "count" | "currency" | "percent";
  target?: number;
  prediction?: { month: string; value: number | null } | null;
  emptyLabel?: string;
}

const COLORS = ["#135D53", "#F59730", "#2563eb", "#9333ea", "#dc2626"];

export default function TrendChart({ title, description, series, format = "count", target, prediction, emptyLabel = "Sin datos suficientes" }: TrendChartProps) {
  const hasData = series.some((s) => s.points.some((p) => p.value != null && p.value !== 0));

  const fmt = (v: number) => {
    if (format === "currency") return formatCurrency(v);
    if (format === "percent") return formatPercent(v);
    return formatNumber(v);
  };

  // Combinar todos los meses y construir dataset
  const allMonths = series[0]?.points.map((p) => p.month) ?? [];
  const data = allMonths.map((m, i) => {
    const row: Record<string, number | string | null> = { month: monthLabel(m) };
    for (const s of series) {
      row[s.key] = s.points[i]?.value ?? null;
    }
    if (prediction && i === allMonths.length - 1) {
      row.__pred = prediction.value;
    }
    return row;
  });

  // añadir punto de predicción
  if (prediction && hasData) {
    const lastMonth = allMonths[allMonths.length - 1];
    if (lastMonth) {
      const [y, mo] = lastMonth.split("-").map(Number);
      const nextDate = new Date(y, mo, 1);
      const nextMonth = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}`;
      const predRow: Record<string, number | string | null> = { month: monthLabel(nextMonth) };
      for (const s of series) predRow[s.key] = null;
      predRow.__pred = prediction.value;
      data.push(predRow);
    }
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ResponsiveContainer width="100%" height={260}>
            <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
              <XAxis dataKey="month" tick={{ fontSize: 11 }} className="text-muted-foreground" />
              <YAxis tickFormatter={(v) => (format === "currency" ? `${(Number(v) / 1000000).toFixed(1)}M` : String(v))} tick={{ fontSize: 11 }} className="text-muted-foreground" width={48} />
              <Tooltip
                formatter={(v: number) => fmt(v)}
                contentStyle={{ borderRadius: 8, border: "1px solid hsl(var(--border))", fontSize: 12 }}
              />
              <Legend wrapperStyle={{ fontSize: 11 }} />
              {target != null && <ReferenceLine y={target} stroke="#dc2626" strokeDasharray="4 4" label={{ value: "Meta", fontSize: 10, fill: "#dc2626" }} />}
              {series.map((s, i) => (
                <Line
                  key={s.key}
                  type="monotone"
                  dataKey={s.key}
                  name={s.name}
                  stroke={s.color ?? COLORS[i % COLORS.length]}
                  strokeWidth={2}
                  connectNulls
                  dot={{ r: 2 }}
                />
              ))}
              {prediction && (
                <Line
                  type="monotone"
                  dataKey="__pred"
                  name="Proyección"
                  stroke="#9333ea"
                  strokeWidth={2}
                  strokeDasharray="5 5"
                  dot={{ r: 3 }}
                  connectNulls={false}
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        )}
      </CardContent>
    </Card>
  );
}
