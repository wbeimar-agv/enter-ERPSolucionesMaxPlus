import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import type { MatrixData } from "@/lib/gerencial-types";
import { formatNumber, formatCurrency } from "@/lib/gerencial-period";

interface HeatMatrixProps {
  title: string;
  description?: string;
  data: MatrixData;
  format?: "count" | "currency";
  emptyLabel?: string;
}

// Color de calor: intensity 0..1 -> rojo
function heatColor(value: number | null, max: number): string {
  if (value == null || value === 0 || max === 0) return "transparent";
  const intensity = Math.min(value / max, 1);
  // verde (bajo) -> amarillo (medio) -> rojo (alto)
  if (intensity < 0.5) {
    const t = intensity / 0.5;
    const g = Math.round(163 + (142 - 163) * t);
    return `rgba(22, ${g}, 74, 0.18)`;
  }
  const t = (intensity - 0.5) / 0.5;
  const r = Math.round(245 + (220 - 245) * t);
  return `rgba(${r}, ${Math.round(158 - 90 * t)}, 11, 0.22)`;
}

export default function HeatMatrix({ title, description, data, format = "count", emptyLabel = "Sin datos suficientes" }: HeatMatrixProps) {
  const allValues = data.rows.flatMap((r) => Object.values(r.cells).filter((v): v is number => v != null));
  const max = allValues.length ? Math.max(...allValues) : 0;
  const hasData = data.rows.length > 0;

  const fmt = (v: number | null) => {
    if (v == null) return "—";
    return format === "currency" ? formatCurrency(v) : formatNumber(v);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>
        {hasData ? (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="sticky left-0 bg-card">{data.rowHeader}</TableHead>
                  {data.columnLabels.map((c, i) => (
                    <TableHead key={data.columns[i]} className="text-center text-xs">{c}</TableHead>
                  ))}
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="sticky left-0 bg-card font-medium">{row.label}</TableCell>
                    {data.columns.map((col) => {
                      const v = row.cells[col] ?? null;
                      return (
                        <TableCell
                          key={col}
                          className="text-center text-xs"
                          style={{ backgroundColor: heatColor(v, max) }}
                        >
                          {fmt(v)}
                        </TableCell>
                      );
                    })}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        ) : (
          <p className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        )}
      </CardContent>
    </Card>
  );
}
