import { AlertTriangle, TrendingUp, TrendingDown, ArrowUpRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type { GerencialAlert, Prediction } from "@/lib/gerencial-types";
import { formatCurrency, formatPercent } from "@/lib/gerencial-period";

interface AlertsPanelProps {
  alerts: GerencialAlert[];
  predictions: Prediction[];
}

const SEVERITY_VARIANT: Record<string, "destructive" | "warning" | "secondary"> = {
  alta: "destructive",
  media: "warning",
  baja: "secondary",
};

const SEVERITY_LABEL: Record<string, string> = {
  alta: "Alta",
  media: "Media",
  baja: "Baja",
};

export default function AlertsPanel({ alerts, predictions }: AlertsPanelProps) {
  const navigate = useNavigate();

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <AlertTriangle className="h-4 w-4 text-destructive" />
            Alertas y riesgos
          </CardTitle>
          <CardDescription>Ordenadas por gravedad, con responsable y enlace al registro.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {alerts.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sin alertas activas.</p>
          ) : (
            alerts.map((a) => (
              <div
                key={a.id}
                className="flex items-start justify-between gap-3 rounded-lg border border-border p-3 hover:bg-accent/40"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <Badge variant={SEVERITY_VARIANT[a.severity]} className="shrink-0">{SEVERITY_LABEL[a.severity]}</Badge>
                    <Badge variant="outline" className="shrink-0 text-xs">{a.category}</Badge>
                  </div>
                  <p className="mt-1 text-sm font-medium text-foreground">{a.title}</p>
                  <p className="text-xs text-muted-foreground">{a.detail}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">Responsable: {a.owner}</p>
                </div>
                {a.link && (
                  <button
                    onClick={() => navigate(a.link!)}
                    className="flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-xs text-primary hover:bg-primary/10"
                  >
                    Ver <ArrowUpRight className="h-3 w-3" />
                  </button>
                )}
              </div>
            ))
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TrendingUp className="h-4 w-4 text-primary" />
            Predicción del próximo periodo
          </CardTitle>
          <CardDescription>Proyección por regresión lineal de los últimos meses.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-2">
          {predictions.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sin datos suficientes para proyectar.</p>
          ) : (
            predictions.map((p) => (
              <div key={p.metric} className="rounded-lg border border-border p-3">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-medium text-foreground">{p.metric}</span>
                  {p.trend === "up" ? (
                    <TrendingUp className="h-4 w-4 text-destructive" />
                  ) : (
                    <TrendingDown className="h-4 w-4 text-success" />
                  )}
                </div>
                <p className="mt-1 text-xs text-muted-foreground">{p.phrase}</p>
                <div className="mt-1 flex items-center gap-3 text-xs">
                  <span className="text-muted-foreground">Actual: {p.metric === "Rotación" || p.metric === "Ausentismo" ? formatPercent(p.current) : p.metric.includes("Cartera") || p.metric.includes("Factur") || p.metric.includes("nómina") || p.metric.includes("Nómina") ? formatCurrency(p.current) : p.current}</span>
                  <span className="font-medium text-foreground">→ {p.metric === "Rotación" || p.metric === "Ausentismo" ? formatPercent(p.next) : p.metric.includes("Cartera") || p.metric.includes("Factur") || p.metric.includes("nómina") || p.metric.includes("Nómina") ? formatCurrency(p.next) : p.next}</span>
                </div>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
