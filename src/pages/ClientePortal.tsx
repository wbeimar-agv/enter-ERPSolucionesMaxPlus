import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Loader2, Building2, MapPin, Users, CheckCircle2, TrendingUp, AlertTriangle,
  Clock, RefreshCw, ChevronDown, ChevronRight,
} from "lucide-react";

interface PortalData {
  error?: string;
  cliente: { nombre: string; contacto: string | null; correo: string | null; logo: string | null };
  fecha: string;
  bogotaTime: string;
  kpis: { sedes: number; programados: number; ingresaron: number; cumplieron: number; efectividad: number };
  sedes: {
    id: string; nombre: string; direccion: string | null;
    programados: number; ingresaron: number; cumplieron: number; ausentes: number;
    status: "ok" | "warning" | "alert" | "idle";
    personal: {
      nombre: string; foto: string | null; turno: string;
      inicio: string | null; fin: string | null;
      ingreso: string | null; salida: string | null; estado: string;
    }[];
  }[];
}

const STATUS_LABEL: Record<string, string> = {
  ok: "Al día",
  warning: "Atención",
  alert: "Alerta",
  idle: "Sin turno",
};
const STATUS_BADGE: Record<string, "success" | "warning" | "destructive" | "secondary"> = {
  ok: "success",
  warning: "warning",
  alert: "destructive",
  idle: "secondary",
};

function fmtTime(value: string | null): string {
  if (!value) return "—";
  try {
    return new Date(value).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "America/Bogota" });
  } catch {
    return "—";
  }
}
function fmtShiftTime(value: string | null): string {
  if (!value) return "—";
  // value es "HH:MM:SS" o "HH:MM"
  const parts = value.split(":");
  if (parts.length < 2) return value;
  let h = Number(parts[0]);
  const m = parts[1];
  const ampm = h >= 12 ? "p.m." : "a.m.";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}

export default function ClientePortal() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const { data: res, error: invokeErr } = await supabase.functions.invoke("resolve-client-portal", {
        body: { portalToken: token },
      });
      if (invokeErr || (res as { error?: string })?.error) {
        setError((res as { error?: string })?.error ?? "No se pudo cargar el portal.");
        setData(null);
      } else {
        setData(res as PortalData);
        setError("");
      }
    } catch {
      setError("Sin conexión. Intenta de nuevo.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    load();
    const id = window.setInterval(load, 60000); // refresca cada minuto
    return () => window.clearInterval(id);
  }, [load]);

  const toggleSite = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const autoExpandFirst = useMemo(() => {
    if (data && data.sedes.length > 0 && expanded.size === 0) {
      setExpanded(new Set([data.sedes[0].id]));
    }
    return null;
  }, [data, expanded]);

  void autoExpandFirst;

  if (loading && !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-xl font-bold text-foreground">Portal no disponible</p>
        <p className="max-w-sm text-sm text-muted-foreground">{error}</p>
        <button
          type="button"
          onClick={load}
          className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground"
        >
          <RefreshCw className="h-4 w-4" /> Reintentar
        </button>
      </div>
    );
  }

  if (!data) return null;

  return (
    <div className="min-h-screen bg-background">
      {/* Encabezado */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-4">
          <div className="flex items-center gap-3">
            {data.cliente.logo ? (
              <img src={data.cliente.logo} alt={data.cliente.nombre} className="h-10 w-10 rounded-lg object-cover" crossOrigin="anonymous" />
            ) : (
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary text-primary-foreground">
                <Building2 className="h-5 w-5" />
              </div>
            )}
            <div>
              <p className="font-display text-lg font-bold text-foreground">{data.cliente.nombre}</p>
              <p className="text-xs text-muted-foreground">Portal de servicio · Solo lectura</p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-lg font-bold tabular-nums text-primary">{data.bogotaTime}</p>
              <p className="text-xs text-muted-foreground">{new Date(data.fecha + "T00:00:00").toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}</p>
            </div>
            <button
              type="button"
              onClick={load}
              className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted"
              title="Actualizar"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 md:p-6">
        {/* KPIs */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi icon={<MapPin className="h-5 w-5" />} label="Sedes" value={data.kpis.sedes} />
          <Kpi icon={<Users className="h-5 w-5" />} label="Programados" value={data.kpis.programados} />
          <Kpi icon={<CheckCircle2 className="h-5 w-5" />} label="Cumplieron" value={data.kpis.cumplieron} tone="success" />
          <Kpi icon={<TrendingUp className="h-5 w-5" />} label="Efectividad" value={`${data.kpis.efectividad}%`} tone="success" />
        </div>

        {/* Resumen de sedes */}
        <div className="space-y-3">
          <h2 className="font-display text-lg font-semibold text-foreground">Estado de sedes</h2>

          {data.sedes.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-sm text-muted-foreground">
              No hay sedes activas asignadas a tu cuenta.
            </div>
          ) : (
            data.sedes.map((s) => (
              <div key={s.id} className="overflow-hidden rounded-xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => toggleSite(s.id)}
                  className="flex w-full items-center justify-between gap-3 p-4 text-left"
                >
                  <div className="flex items-center gap-3">
                    {expanded.has(s.id) ? <ChevronDown className="h-4 w-4 text-muted-foreground" /> : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    <div>
                      <p className="font-semibold text-foreground">{s.nombre}</p>
                      {s.direccion && <p className="text-xs text-muted-foreground">{s.direccion}</p>}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="hidden text-xs text-muted-foreground sm:block">
                      {s.ingresaron}/{s.programados} ingresaron
                    </span>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      s.status === "ok" ? "bg-success/15 text-success"
                      : s.status === "warning" ? "bg-primary/15 text-primary"
                      : s.status === "alert" ? "bg-destructive/15 text-destructive"
                      : "bg-muted text-muted-foreground"
                    }`}>
                      {STATUS_LABEL[s.status]}
                    </span>
                  </div>
                </button>

                {expanded.has(s.id) && (
                  <div className="border-t border-border">
                    {s.personal.length === 0 ? (
                      <p className="p-4 text-center text-sm text-muted-foreground">Sin personal programado hoy.</p>
                    ) : (
                      <div className="divide-y divide-border">
                        {s.personal.map((p, i) => (
                          <div key={i} className="flex items-center gap-3 p-3">
                            {p.foto ? (
                              <img src={p.foto} alt={p.nombre} className="h-9 w-9 rounded-full object-cover" crossOrigin="anonymous" />
                            ) : (
                              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-muted text-xs font-medium text-muted-foreground">
                                {p.nombre.split(" ").slice(0, 2).map((w) => w[0]).join("")}
                              </div>
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="truncate text-sm font-medium text-foreground">{p.nombre}</p>
                              <p className="text-xs text-muted-foreground">
                                {p.turno} · {fmtShiftTime(p.inicio)}–{fmtShiftTime(p.fin)}
                              </p>
                            </div>
                            <div className="flex items-center gap-4 text-sm">
                              <div className="text-center">
                                <p className="text-xs text-muted-foreground">Ingreso</p>
                                <p className={`font-medium ${p.ingreso ? "text-foreground" : "text-muted-foreground"}`}>
                                  {fmtTime(p.ingreso)}
                                </p>
                              </div>
                              <div className="text-center">
                                <p className="text-xs text-muted-foreground">Salida</p>
                                <p className={`font-medium ${p.salida ? "text-foreground" : "text-muted-foreground"}`}>
                                  {fmtTime(p.salida)}
                                </p>
                              </div>
                              <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${
                                p.estado === "CUMPLIDO" ? "bg-success/15 text-success"
                                : p.estado === "EN_CURSO" ? "bg-primary/15 text-primary"
                                : p.estado === "NO_LLEGÓ" ? "bg-destructive/15 text-destructive"
                                : "bg-muted text-muted-foreground"
                              }`}>
                                {p.estado === "CUMPLIDO" ? "Cumplido"
                                  : p.estado === "EN_CURSO" ? "En turno"
                                  : p.estado === "NO_LLEGÓ" ? "No llegó"
                                  : "Programado"}
                              </span>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-2 rounded-xl bg-muted/40 p-3 text-xs text-muted-foreground">
          <Clock className="h-4 w-4" />
          Información en tiempo real · Zona horaria America/Bogotá · Hora del servidor · Actualización automática cada minuto.
        </div>
      </main>
    </div>
  );
}

function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number | string; tone?: "success" }) {
  const color = tone === "success" ? "text-success" : "text-primary";
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-center gap-2">
        <span className={color}>{icon}</span>
        <span className="text-xs text-muted-foreground">{label}</span>
      </div>
      <p className="mt-1 text-2xl font-bold text-foreground">{value}</p>
    </div>
  );
}
