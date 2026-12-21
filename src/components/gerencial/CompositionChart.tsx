import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from "recharts";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { formatNumber, formatCurrency } from "@/lib/gerencial-period";

interface CompositionChartProps {
  title: string;
  description?: string;
  data: Array<{ name: string; value: number }>;
  format?: "count" | "currency";
  emptyLabel?: string;
}

const PALETTE = ["#135D53", "#1B7A6B", "#F59730", "#2563eb", "#9333ea", "#dc2626", "#0891b2", "#ca8a04"];

export default function CompositionChart({ title, description, data, format = "count", emptyLabel = "Sin datos suficientes" }: CompositionChartProps) {
  const filtered = data.filter((d) => d.value > 0);
  const hasData = filtered.length > 0;
  const fmt = (v: number) => (format === "currency" ? formatCurrency(v) : formatNumber(v));
  const total = filtered.reduce((s, d) => s + d.value, 0);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {hasData ? (
          <ResponsiveContainer width="100%" height={240}>
            <PieChart>
              <Pie data={filtered} dataKey="value" nameKey="name" cx="50%" cy="50%" innerRadius={55} outerRadius={85} paddingAngle={2}>
                {filtered.map((_, i) => (
                  <Cell key={i} fill={PALETTE[i % PALETTE.length]} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number) => `${fmt(v)} (${((Number(v) / total) * 100).toFixed(1)}%)`} contentStyle={{ borderRadius: 8, border: "1px solid hsl(var(--border))", fontSize: 12 }} />
              <Legend wrapperStyle={{ fontSize: 11 }} />
            </PieChart>
          </ResponsiveContainer>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        )}
      </CardContent>
    </Card>
  );
}
