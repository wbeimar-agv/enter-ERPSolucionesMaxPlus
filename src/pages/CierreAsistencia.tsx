import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import { Loader2, FileDown, FileSpreadsheet, CheckCircle2, TrendingUp, Users, Clock, AlertTriangle } from "lucide-react";
import { isColombianHoliday } from "@/lib/colombian-holidays";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";

interface EntryRow {
  id: string; day: string; site_id: string | null; attendance_status: string;
  schedule: { employee_id: string };
  shift_types: {
    name: string; start_time: string | null; end_time: string | null; crosses_midnight: boolean;
    lunch_break_minutes: number; lunch_deducts_hours: boolean;
    applies_night_surcharge: boolean; applies_sunday_holiday_surcharge: boolean;
  } | null;
  employees: { full_name: string; document_id: string; status: string } | null;
  client_sites: { name: string } | null;
}

interface SummaryRow {
  entryId: string;
  employee: string;
  documentId: string;
  site: string;
  shift: string;
  start: string | null;
  end: string | null;
  ingreso: string | null;
  salida: string | null;
  workedMin: number;
  extraMin: number;
  nocturno: boolean;
  dominical: boolean;
  novedades: string;
  status: string;
}

function bogotaToday(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
}
function addDaysIso(iso: string, n: number): string {
  const d = new Date(iso + "T00:00:00");
  d.setDate(d.getDate() + n);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}
function fmtTime(iso: string | null): string {
  if (!iso) return "—";
  try { return new Date(iso).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "America/Bogota" }); }
  catch { return "—"; }
}
function minToHours(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return `${h}:${String(m).padStart(2, "0")}`;
}

export default function CierreAsistencia() {
  const { profile } = useAuth();
  const [date, setDate] = useState(bogotaToday());
  const [loading, setLoading] = useState(false);
  const [rows, setRows] = useState<SummaryRow[]>([]);
  const [confirmed, setConfirmed] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setConfirmed(false);
    const yesterday = addDaysIso(date, -1);
    const { data: entriesRaw, error } = await supabase
      .from("monthly_shift_entries")
      .select(
        "id, day, site_id, attendance_status, schedule:monthly_shift_schedules!inner(employee_id), shift_types(name, start_time, end_time, crosses_midnight, lunch_break_minutes, lunch_deducts_hours, applies_night_surcharge, applies_sunday_holiday_surcharge), employees(full_name, document_id, status), client_sites(name)"
      )
      .in("day", [date, yesterday]);
    if (error) { toast.error("No se pudo cargar el cierre", { description: error.message }); setLoading(false); return; }
    // Solo empleados activos en el cierre e informes.
    const entries = ((entriesRaw ?? []) as unknown as EntryRow[]).filter(
      (e) => e.employees?.status === "activo"
    );

    // Registros y novedades para los empleados/turnos del día.
    const empIds = Array.from(new Set(entries.map((e) => e.schedule.employee_id)));
    const entryIds = entries.map((e) => e.id);
    const since = new Date(`${yesterday}T00:00:00-05:00`).toISOString();
    const until = new Date(`${addDaysIso(date, 1)}T23:59:59-05:00`).toISOString();
    const [recsRes, novRes] = await Promise.all([
      supabase.from("attendance_records").select("id, employee_id, type, marked_at, result").in("employee_id", empIds).gte("marked_at", since).lte("marked_at", until).order("marked_at"),
      supabase.from("attendance_novelties").select("id, shift_entry_id, type, minutes, status").in("shift_entry_id", entryIds),
    ]);
    const records = recsRes.data ?? [];
    const novelties = novRes.data ?? [];
    const dom = isColombianHoliday(date);

    const summary: SummaryRow[] = entries.map((e) => {
      const st = e.shift_types;
      const empRecs = records.filter((r) => r.employee_id === e.schedule.employee_id);
      const ingreso = empRecs.find((r) => r.type === "ingreso");
      const salida = empRecs.find((r) => r.type === "salida");
      let workedMin = 0;
      if (ingreso && salida) workedMin = Math.max(0, Math.round((new Date(salida.marked_at).getTime() - new Date(ingreso.marked_at).getTime()) / 60000));
      const plannedMin = st ? shiftMinutes(st.start_time, st.end_time, e.day, st.crosses_midnight, st.lunch_break_minutes, st.lunch_deducts_hours) : 0;
      const extraFromNov = (novelties.filter((n) => n.shift_entry_id === e.id && n.type === "horas_extra").reduce((a, n) => a + (n.minutes ?? 0), 0));
      const extraMin = Math.max(workedMin - plannedMin, extraFromNov);
      const empNov = novelties.filter((n) => n.shift_entry_id === e.id);
      return {
        entryId: e.id,
        employee: e.employees?.full_name ?? "—",
        documentId: e.employees?.document_id ?? "—",
        site: e.client_sites?.name ?? "—",
        shift: st?.name ?? "—",
        start: st?.start_time ?? null,
        end: st?.end_time ?? null,
        ingreso: ingreso?.marked_at ?? null,
        salida: salida?.marked_at ?? null,
        workedMin,
        extraMin,
        nocturno: !!st?.applies_night_surcharge,
        dominical: dom || !!st?.applies_sunday_holiday_surcharge,
        novedades: empNov.length ? empNov.map((n) => n.type.replace(/_/g, " ")).join(", ") : "",
        status: e.attendance_status,
      };
    });
    setRows(summary);
    setLoading(false);
  }, [date]);

  useEffect(() => { load(); }, [load]);

  const indicators = useMemo(() => {
    const programados = rows.length;
    const cumplidos = rows.filter((r) => r.status === "CUMPLIDO" || (r.ingreso && r.salida)).length;
    const noLlegaron = rows.filter((r) => r.status === "NO_LLEGÓ" || (!r.ingreso)).length;
    const tardanzas = rows.filter((r) => r.novedades.includes("tardanza")).length;
    const ausentismo = programados ? Math.round((noLlegaron / programados) * 100) : 0;
    const puntualidad = programados ? Math.round(((programados - tardanzas - noLlegaron) / programados) * 100) : 0;
    const totalExtra = rows.reduce((a, r) => a + r.extraMin, 0);
    return { programados, cumplidos, noLlegaron, tardanzas, ausentismo, puntualidad, totalExtra };
  }, [rows]);

  const exportCsv = () => {
    const header = ["Cédula", "Empleado", "Sede", "Turno", "Ingreso", "Salida", "Horas", "Extra", "Nocturno", "Dominical", "Novedades", "Estado"];
    const lines = rows.map((r) => [
      r.documentId, r.employee, r.site, r.shift, fmtTime(r.ingreso), fmtTime(r.salida),
      minToHours(r.workedMin), minToHours(r.extraMin), r.nocturno ? "Sí" : "No", r.dominical ? "Sí" : "No",
      r.novedades, r.status,
    ].map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","));
    const csv = [header.join(","), ...lines].join("\n");
    const blob = new Blob([`\ufeff${csv}`], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `prenomina-${date}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Prenómina exportada (CSV)");
  };

  const exportPdf = () => {
    const doc = new jsPDF({ orientation: "landscape" });
    doc.setFontSize(14);
    doc.text(`Informe diario de asistencia — ${date}`, 14, 16);
    doc.setFontSize(9);
    doc.text(`Programados: ${indicators.programados} · Cumplidos: ${indicators.cumplidos} · No llegaron: ${indicators.noLlegaron} · Tardanzas: ${indicators.tardanzas} · Ausentismo: ${indicators.ausentismo}% · Puntualidad: ${indicators.puntualidad}%`, 14, 22);
    autoTable(doc, {
      startY: 26,
      head: [["Empleado", "Sede", "Turno", "Ingreso", "Salida", "Horas", "Extra", "Nov", "Estado"]],
      body: rows.map((r) => [
        r.employee, r.site, r.shift, fmtTime(r.ingreso), fmtTime(r.salida),
        minToHours(r.workedMin), minToHours(r.extraMin), r.novedades, r.status,
      ]),
      styles: { fontSize: 7, cellPadding: 1.5 },
      headStyles: { fillColor: [22, 110, 90] },
    });
    doc.save(`informe-asistencia-${date}.pdf`);
    toast.success("Informe PDF generado");
  };

  const confirmCierre = async () => {
    // Marca los turnos cumplidos del día como CUMPLIDO si no lo están (cierre del supervisor).
    const toClose = rows.filter((r) => r.ingreso && r.salida && r.status !== "CUMPLIDO");
    if (toClose.length === 0) { setConfirmed(true); toast.success("Cierre confirmado"); return; }
    const { error } = await supabase
      .from("monthly_shift_entries")
      .update({ attendance_status: "CUMPLIDO" })
      .in("id", toClose.map((r) => r.entryId));
    if (error) toast.error("No se pudo confirmar el cierre", { description: error.message });
    else { setConfirmed(true); toast.success(`Cierre confirmado: ${toClose.length} turnos cerrados`); }
  };

  const canConfirm = !!profile && ["admin", "director_operativo", "coordinador_rrhh", "supervisor"].includes(profile.role);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-foreground">Cierre e informes</h1>
          <p className="text-sm text-muted-foreground">Consolidado diario, indicadores y prenómina.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
          <Button variant="outline" size="sm" onClick={exportCsv} disabled={rows.length === 0}>
            <FileSpreadsheet className="h-4 w-4" /> Prenómina CSV
          </Button>
          <Button variant="outline" size="sm" onClick={exportPdf} disabled={rows.length === 0}>
            <FileDown className="h-4 w-4" /> Informe PDF
          </Button>
          <InactiveEmployeesReportButton scopeLabel="cierre-asistencia" />
          {canConfirm && (
            <Button size="sm" onClick={confirmCierre} disabled={loading || confirmed}>
              <CheckCircle2 className="h-4 w-4" /> {confirmed ? "Cierre confirmado" : "Confirmar cierre"}
            </Button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
        <Kpi icon={<Users className="h-5 w-5" />} label="Programados" value={indicators.programados} />
        <Kpi icon={<CheckCircle2 className="h-5 w-5" />} label="Cumplidos" value={indicators.cumplidos} tone="success" />
        <Kpi icon={<AlertTriangle className="h-5 w-5" />} label="No llegaron" value={indicators.noLlegaron} tone="alert" />
        <Kpi icon={<Clock className="h-5 w-5" />} label="Tardanzas" value={indicators.tardanzas} />
        <Kpi icon={<TrendingUp className="h-5 w-5" />} label="Ausentismo" value={`${indicators.ausentismo}%`} tone="alert" />
        <Kpi icon={<TrendingUp className="h-5 w-5" />} label="Puntualidad" value={`${indicators.puntualidad}%`} tone="success" />
      </div>

      <Card>
        <CardContent className="p-4">
          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : rows.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Sin turnos programados para {date}.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Sede</TableHead>
                  <TableHead>Turno</TableHead>
                  <TableHead>Ingreso</TableHead>
                  <TableHead>Salida</TableHead>
                  <TableHead>Horas</TableHead>
                  <TableHead>Extra</TableHead>
                  <TableHead>Recargos</TableHead>
                  <TableHead>Novedades</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((r) => (
                  <TableRow key={r.entryId}>
                    <TableCell>
                      <p className="font-medium text-foreground">{r.employee}</p>
                      <p className="text-xs text-muted-foreground">{r.documentId}</p>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.site}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{r.shift}</TableCell>
                    <TableCell className="text-sm">{fmtTime(r.ingreso)}</TableCell>
                    <TableCell className="text-sm">{fmtTime(r.salida)}</TableCell>
                    <TableCell className="text-sm font-medium tabular-nums">{minToHours(r.workedMin)}</TableCell>
                    <TableCell className="text-sm tabular-nums">{r.extraMin > 0 ? minToHours(r.extraMin) : "—"}</TableCell>
                    <TableCell className="text-xs">
                      {r.nocturno && <Badge variant="secondary" className="mr-1">Noct.</Badge>}
                      {r.dominical && <Badge variant="secondary">Dom.</Badge>}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">{r.novedades || "—"}</TableCell>
                    <TableCell>
                      <Badge variant={r.status === "CUMPLIDO" ? "success" : r.status === "NO_LLEGÓ" ? "destructive" : r.status === "EN_CURSO" ? "warning" : "secondary"}>
                        {r.status}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      <p className="text-xs text-muted-foreground">Horas en formato h:mm · Recargos según tipo de turno y festivos oficiales · America/Bogotá.</p>
    </div>
  );
}

function shiftMinutes(start: string | null, end: string | null, day: string, crosses: boolean, lunch: number, deducts: boolean): number {
  if (!start || !end) return 0;
  const s = new Date(`${day}T${start}-05:00`);
  let endDay = day;
  if (crosses || end <= start) endDay = addDaysIso(day, 1);
  const e = new Date(`${endDay}T${end}-05:00`);
  let min = Math.max(0, Math.round((e.getTime() - s.getTime()) / 60000));
  if (deducts) min -= lunch ?? 0;
  return Math.max(0, min);
}

function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number | string; tone?: "success" | "alert" }) {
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
