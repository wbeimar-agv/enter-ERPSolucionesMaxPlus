import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber, formatCurrency } from "@/lib/gerencial-period";

interface RankingChartProps {
  title: string;
  description?: string;
  data: Array<{ name: string; value: number }>;
  format?: "count" | "currency";
  color?: string;
  emptyLabel?: string;
  horizontal?: boolean;
}

export default function RankingChart({ title, description, data, format = "count", color = "#135D53", emptyLabel = "Sin datos suficientes", horizontal = true }: RankingChartProps) {
  const hasData = data.length > 0 && data.some((d) => d.value !== 0);
  const fmt = (v: number) => (format === "currency" ? formatCurrency(v) : formatNumber(v));
  const sorted = [...data].sort((a, b) => b.value - a.value).slice(0, 12);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ResponsiveContainer width="100%" height={Math.max(200, sorted.length * 28 + 20)}>
            <BarChart data={sorted} layout={horizontal ? "vertical" : "horizontal"} margin={{ top: 4, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" className="stroke-border" horizontal={!horizontal} vertical={horizontal} />
              {horizontal ? (
                <>
                  <XAxis type="number" tickFormatter={(v) => (format === "currency" ? `${(Number(v) / 1000000).toFixed(1)}M` : String(v))} tick={{ fontSize: 11 }} className="text-muted-foreground" />
                  <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} className="text-muted-foreground" />
                </>
              ) : (
                <>
                  <XAxis type="category" dataKey="name" tick={{ fontSize: 10 }} className="text-muted-foreground" angle={-30} textAnchor="end" height={60} interval={0} />
                  <YAxis type="number" tickFormatter={(v) => (format === "currency" ? `${(Number(v) / 1000000).toFixed(1)}M` : String(v))} tick={{ fontSize: 11 }} className="text-muted-foreground" width={48} />
                </>
              )}
              <Tooltip formatter={(v: number) => fmt(v)} contentStyle={{ borderRadius: 8, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
              <Bar dataKey="value" radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}>
                {sorted.map((_, i) => (
                  <Cell key={i} fill={color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        )}
      </CardContent>
    </Card>
  );
}
