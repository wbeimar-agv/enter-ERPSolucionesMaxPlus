import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Tv, RefreshCw, MapPin, Activity, Users, AlertTriangle, Radio } from "lucide-react";
import { MonitoringMap, type SiteStatus } from "@/components/shared/monitoring-map";
import { getColombianHolidaySet } from "@/lib/colombian-holidays";

interface SiteRow { id: string; name: string; latitude: number | null; longitude: number | null; geofence_radius_m: number; client_id: string; }
interface EntryRow { id: string; site_id: string | null; attendance_status: string; schedule: { employee_id: string }; shift_types: { start_time: string | null; end_time: string | null; crosses_midnight: boolean } | null; employees: { full_name: string; photo_url: string | null } | null; }
interface FeedItem { id: string; kind: "marcacion" | "novedad"; text: string; time: string; tone: "ok" | "warning" | "alert" | "neutral"; }

function bogotaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}

export default function Monitoreo() {
  const [loading, setLoading] = useState(true);
  const [sites, setSites] = useState<SiteRow[]>([]);
  const [siteStatus, setSiteStatus] = useState<SiteStatus[]>([]);
  const [feed, setFeed] = useState<FeedItem[]>([]);
  const [selectedSite, setSelectedSite] = useState<string | null>(null);
  const [tv, setTv] = useState(false);
  const [tick, setTick] = useState(0);

  const load = useCallback(async () => {
    const today = bogotaToday();
    const yesterday = new Date(Date.now() - 86400000).toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
    const [sitesRes, entriesRes, recsRes, novRes] = await Promise.all([
      supabase.from("client_sites").select("id, name, latitude, longitude, geofence_radius_m, client_id").eq("active", true),
      supabase.from("monthly_shift_entries")
        .select("id, site_id, attendance_status, schedule:monthly_shift_schedules!inner(employee_id), shift_types(start_time, end_time, crosses_midnight), employees(full_name, photo_url)")
        .in("day", [today, yesterday]),
      supabase.from("attendance_records").select("id, employee_id, type, marked_at, result, result_reason").gte("marked_at", new Date(Date.now() - 36 * 3600000).toISOString()).order("marked_at", { ascending: false }).limit(40),
      supabase.from("attendance_novelties").select("id, employee_id, type, status, created_at, shift_entry_id").gte("created_at", new Date(Date.now() - 36 * 3600000).toISOString()).order("created_at", { ascending: false }).limit(40),
    ]);
    const siteRows = (sitesRes.data ?? []) as SiteRow[];
    setSites(siteRows);
    const entries = (entriesRes.data ?? []) as unknown as EntryRow[];
    const records = recsRes.data ?? [];
    const novelties = novRes.data ?? [];

    // Estado por sede.
    const bySite = new Map<string, SiteStatus>();
    for (const s of siteRows) {
      if (s.latitude == null || s.longitude == null) continue;
      bySite.set(s.id, { id: s.id, name: s.name, latitude: s.latitude, longitude: s.longitude, radiusM: s.geofence_radius_m, status: "idle", programados: 0, ingresaron: 0, alertas: 0 });
    }
    const empIngreso = new Set<string>();
    for (const r of records) if (r.type === "ingreso") empIngreso.add(r.employee_id);
    const entryBySite = new Map<string, EntryRow[]>();
    for (const e of entries) {
      if (!e.site_id) continue;
      const arr = entryBySite.get(e.site_id) ?? [];
      arr.push(e);
      entryBySite.set(e.site_id, arr);
    }
    for (const [sid, arr] of entryBySite) {
      const st = bySite.get(sid);
      if (!st) continue;
      st.programados = arr.length;
      st.ingresaron = arr.filter((e) => empIngreso.has(e.schedule.employee_id)).length;
    }
    // Alertas por sede (novedades abiertas de hoy → por shift_entry → site).
    const openNov = novelties.filter((n) => n.status === "abierta");
    for (const n of openNov) {
      // mapear novedad.shift_entry_id → site; ya tenemos entries
      const e = entries.find((x) => x.id === n.shift_entry_id);
      if (e?.site_id) {
        const st = bySite.get(e.site_id);
        if (st) st.alertas++;
      }
    }
    for (const st of bySite.values()) {
      if (st.programados === 0) st.status = "idle";
      else if (st.alertas > 0 || st.ingresaron < st.programados) st.status = st.alertas > 0 ? "alert" : "warning";
      else st.status = "ok";
    }
    setSiteStatus(Array.from(bySite.values()));

    // Feed unificado.
    const fItems: FeedItem[] = [];
    for (const r of records.slice(0, 20)) {
      const e = entries.find((x) => x.schedule.employee_id === r.employee_id)?.employees;
      fItems.push({
        id: r.id, kind: "marcacion",
        text: `${e?.full_name ?? "Empleado"} — ${r.type === "ingreso" ? "Ingreso" : "Salida"}${r.result === "pendiente" ? " (pendiente)" : ""}`,
        time: new Date(r.marked_at).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota" }),
        tone: r.result === "pendiente" ? "warning" : "ok",
      });
    }
    for (const n of novelties.slice(0, 20)) {
      const e = entries.find((x) => x.schedule.employee_id === n.employee_id)?.employees;
      fItems.push({
        id: n.id, kind: "novedad",
        text: `${e?.full_name ?? "Empleado"} — ${n.type.replace(/_/g, " ")}`,
        time: new Date(n.created_at).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota" }),
        tone: n.status === "abierta" ? (n.type === "no_llegada" ? "alert" : "warning") : "neutral",
      });
    }
    fItems.sort((a, b) => b.time.localeCompare(b.time));
    setFeed(fItems.slice(0, 25));
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
    // Realtime: refresca al insertar marcaciones o novedades.
    const ch = supabase
      .channel("monitoring")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attendance_records" }, () => load())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attendance_novelties" }, () => load())
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "attendance_pings" }, () => setTick((t) => t + 1))
      .subscribe();
    const clock = window.setInterval(() => setTick((t) => t + 1), 30000);
    return () => { supabase.removeChannel(ch); window.clearInterval(clock); };
  }, [load]);
  void tick;

  const kpis = useMemo(() => {
    const activas = siteStatus.filter((s) => s.programados > 0).length;
    const enTurno = siteStatus.reduce((a, s) => a + s.ingresaron, 0);
    const programados = siteStatus.reduce((a, s) => a + s.programados, 0);
    const alertas = siteStatus.reduce((a, s) => a + s.alertas, 0);
    return { activas, enTurno, programados, alertas };
  }, [siteStatus]);

  const bogotaClock = new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "America/Bogota" });
  const selectedDetail = siteStatus.find((s) => s.id === selectedSite) ?? null;

  if (tv) {
    return (
      <div className="fixed inset-0 z-50 flex flex-col gap-3 bg-background p-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Radio className="h-6 w-6 text-primary" />
            <span className="font-display text-xl text-foreground">Monitoreo en vivo</span>
            <span className="text-2xl font-bold tabular-nums text-primary">{bogotaClock}</span>
          </div>
          <Button variant="outline" size="sm" onClick={() => setTv(false)}>Salir TV</Button>
        </div>
        <div className="grid flex-1 grid-cols-3 gap-3">
          <div className="col-span-2">
            <MonitoringMap sites={siteStatus} selectedSiteId={selectedSite} onSelectSite={setSelectedSite} fullscreen />
          </div>
          <Card className="overflow-hidden">
            <CardContent className="p-3">
              <p className="mb-2 text-sm font-semibold text-foreground">Actividad reciente</p>
              <div className="space-y-1.5 overflow-auto" style={{ maxHeight: "70vh" }}>
                {feed.map((f) => (
                  <div key={f.id} className="flex items-center justify-between rounded bg-muted/40 px-2 py-1.5 text-sm">
                    <span className="truncate text-foreground">{f.text}</span>
                    <span className="ml-2 shrink-0 text-xs text-muted-foreground">{f.time}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-foreground">Monitoreo en vivo</h1>
          <p className="text-sm text-muted-foreground">Estado de sedes y empleados en tiempo real · {bogotaClock}</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={load} disabled={loading}>
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} /> Actualizar
          </Button>
          <Button size="sm" onClick={() => setTv(true)}>
            <Tv className="h-4 w-4" /> Modo TV
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi icon={<MapPin className="h-5 w-5" />} label="Sedes activas" value={kpis.activas} />
        <Kpi icon={<Users className="h-5 w-5" />} label="Programados" value={kpis.programados} />
        <Kpi icon={<Activity className="h-5 w-5" />} label="En turno" value={kpis.enTurno} tone="success" />
        <Kpi icon={<AlertTriangle className="h-5 w-5" />} label="Alertas" value={kpis.alertas} tone="alert" />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardContent className="p-3">
            {loading && siteStatus.length === 0 ? (
              <div className="flex h-80 items-center justify-center"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
            ) : siteStatus.length === 0 ? (
              <div className="flex h-80 items-center justify-center text-sm text-muted-foreground">
                Configura geocerca en las sedes para verlas en el mapa.
              </div>
            ) : (
              <MonitoringMap sites={siteStatus} selectedSiteId={selectedSite} onSelectSite={setSelectedSite} />
            )}
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-3">
            <p className="mb-2 text-sm font-semibold text-foreground">Actividad reciente</p>
            <div className="space-y-1.5 overflow-auto" style={{ maxHeight: 340 }}>
              {feed.length === 0 ? (
                <p className="py-6 text-center text-xs text-muted-foreground">Sin actividad reciente.</p>
              ) : feed.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded bg-muted/40 px-2 py-1.5 text-sm">
                  <span className="flex items-center gap-1.5 truncate text-foreground">
                    <span className={`h-2 w-2 shrink-0 rounded-full ${f.tone === "ok" ? "bg-success" : f.tone === "alert" ? "bg-destructive" : f.tone === "warning" ? "bg-primary" : "bg-muted-foreground"}`} />
                    {f.text}
                  </span>
                  <span className="ml-2 shrink-0 text-xs text-muted-foreground">{f.time}</span>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {selectedDetail && (
        <Card>
          <CardContent className="p-4">
            <div className="mb-2 flex items-center justify-between">
              <p className="font-semibold text-foreground">{selectedDetail.name}</p>
              <Badge variant={selectedDetail.status === "ok" ? "success" : selectedDetail.status === "alert" ? "destructive" : selectedDetail.status === "warning" ? "warning" : "secondary"}>
                {selectedDetail.status === "ok" ? "Al día" : selectedDetail.status === "alert" ? "Alerta" : selectedDetail.status === "warning" ? "Atención" : "Sin turno"}
              </Badge>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center text-sm">
              <div><p className="text-lg font-bold text-foreground">{selectedDetail.programados}</p><p className="text-xs text-muted-foreground">Programados</p></div>
              <div><p className="text-lg font-bold text-success">{selectedDetail.ingresaron}</p><p className="text-xs text-muted-foreground">Ingresaron</p></div>
              <div><p className="text-lg font-bold text-destructive">{selectedDetail.alertas}</p><p className="text-xs text-muted-foreground">Alertas</p></div>
            </div>
          </CardContent>
        </Card>
      )}

      <p className="text-xs text-muted-foreground">
        Actualización en tiempo real · {getColombianHolidaySet(new Date().getFullYear()).size} festivos/año · America/Bogotá.
      </p>
    </div>
  );
}

function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone?: "success" | "alert" }) {
  const color = tone === "alert" ? "text-destructive" : tone === "success" ? "text-success" : "text-primary";
  return (
    <Card>
      <CardContent className="flex items-center gap-3 p-4">
        <span className={color}>{icon}</span>
        <div>
          <p className="text-2xl font-bold text-foreground">{value}</p>
          <p className="text-xs text-muted-foreground">{label}</p>
        </div>
      </CardContent>
    </Card>
  );
}
