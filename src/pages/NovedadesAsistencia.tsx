import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Play, UserCheck, CheckCircle2, XCircle, AlertTriangle, Clock, FileText, Radio, Copy } from "lucide-react";
import { getColombianHolidaySet } from "@/lib/colombian-holidays";
import { createPresenceCheck } from "@/lib/marcacion";

interface NovedadeRow {
  id: string;
  type: string;
  status: string;
  minutes: number | null;
  notes: string | null;
  created_at: string;
  employee_id: string;
  shift_entry_id: string | null;
  employees: { full_name: string; photo_url: string | null } | null;
  shift_entry: { day: string; site_id: string | null; shift_type_id: string | null; client_sites: { name: string } | null; shift_types: { name: string; start_time: string | null } | null } | null;
}

const TYPE_LABELS: Record<string, string> = {
  tardanza: "Tardanza",
  no_llegada: "No llegó",
  ingreso_no_marcado: "Ingreso no marcado",
  salida_no_marcada: "Salida no marcada",
  salida_anticipada: "Salida anticipada",
  ingreso_anticipado: "Ingreso anticipado",
  fuera_de_geocerca: "Fuera de geocerca",
  sin_respuesta_presencia: "Sin respuesta presencia",
  horas_extra: "Horas extra",
  permiso: "Permiso",
  enfermedad: "Enfermedad",
  reemplazo: "Reemplazo",
  puesto_sin_cubrir: "Puesto sin cubrir",
};

const STATUS_BADGE: Record<string, "warning" | "success" | "destructive" | "secondary"> = {
  abierta: "warning",
  justificada: "secondary",
  aprobada: "success",
  rechazada: "destructive",
  cerrada: "secondary",
};

export default function NovedadesAsistencia() {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const [loading, setLoading] = useState(true);
  const [rows, setRows] = useState<NovedadeRow[]>([]);
  const [filterType, setFilterType] = useState("all");
  const [filterStatus, setFilterStatus] = useState("all");
  const [running, setRunning] = useState(false);
  const [replaceTarget, setReplaceTarget] = useState<NovedadeRow | null>(null);
  const [presenceLink, setPresenceLink] = useState<{ url: string; name: string; employeeId: string; shiftEntryId: string | null } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("attendance_novelties")
      .select(
        "id, type, status, minutes, notes, created_at, employee_id, shift_entry_id, employees(full_name, photo_url), shift_entry:monthly_shift_entries(day, site_id, shift_type_id, client_sites(name), shift_types(name, start_time))"
      )
      .order("created_at", { ascending: false })
      .limit(200);
    if (error) toast.error("No se pudieron cargar las novedades", { description: error.message });
    setRows((data ?? []) as unknown as NovedadeRow[]);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const filtered = useMemo(
    () => rows.filter((r) =>
      (filterType === "all" || r.type === filterType) &&
      (filterStatus === "all" || r.status === filterStatus)
    ),
    [rows, filterType, filterStatus]
  );

  const kpis = useMemo(() => {
    const open = rows.filter((r) => r.status === "abierta").length;
    const noLlegada = rows.filter((r) => r.type === "no_llegada" && r.status === "abierta").length;
    const tardanza = rows.filter((r) => r.type === "tardanza").length;
    const extra = rows.filter((r) => r.type === "horas_extra" && r.status === "abierta").length;
    return { open, noLlegada, tardanza, extra };
  }, [rows]);

  const runRules = async () => {
    setRunning(true);
    try {
      const { data, error } = await supabase.functions.invoke("run-attendance-rules", {
        body: { date: new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" }) },
      });
      if (error || (data as { error?: string })?.error) {
        toast.error("No se pudieron ejecutar las reglas", { description: (data as { error?: string })?.error ?? String(error) });
      } else {
        const d = data as { noLlegada?: number; salidaNoMarcada?: number; ingresoNoMarcado?: number; excused?: number };
        toast.success(`Reglas ejecutadas`, {
          description: `No llegó: ${d.noLlegada ?? 0} · Salida sin marcar: ${d.salidaNoMarcada ?? 0} · Ingreso sin marcar: ${d.ingresoNoMarcado ?? 0} · Excepciones: ${d.excused ?? 0}`,
        });
        await load();
      }
    } catch (e) {
      toast.error("No se pudieron ejecutar las reglas", { description: String(e) });
    } finally {
      setRunning(false);
    }
  };

  const updateStatus = async (id: string, status: string, extraNotes?: string) => {
    const row = rows.find((r) => r.id === id);
    const notes = extraNotes ? `${row?.notes ?? ""} | ${extraNotes}` : row?.notes;
    const { error } = await supabase
      .from("attendance_novelties")
      .update({ status, notes, approved_by: profile?.id ?? null })
      .eq("id", id);
    if (error) toast.error("No se pudo actualizar", { description: error.message });
    else { toast.success("Novedad actualizada"); setRows((rs) => rs.map((r) => (r.id === id ? { ...r, status } : r))); }
  };

  const canApprove = !!profile && ["admin", "director_operativo", "coordinador_rrhh", "supervisor"].includes(profile.role);

  const verifyPresence = async (row: NovedadeRow) => {
    const res = await createPresenceCheck(row.employee_id, row.shift_entry_id, profile?.id ?? null);
    if (!res) { toast.error("No se pudo crear la verificación"); return; }
    setPresenceLink({ url: res.url, name: row.employees?.full_name ?? "Empleado", employeeId: row.employee_id, shiftEntryId: row.shift_entry_id });
  };

  const markNoResponse = async (employeeId: string, shiftEntryId: string | null) => {
    const { error } = await supabase.from("attendance_novelties").insert({
      employee_id: employeeId, shift_entry_id: shiftEntryId,
      type: "sin_respuesta_presencia", status: "abierta",
      notes: "Sin respuesta en 15 min a la verificación de presencia.",
    });
    if (error) toast.error("No se pudo registrar", { description: error.message });
    else { toast.success("Marcada sin respuesta de presencia"); load(); }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-foreground">Novedades de asistencia</h1>
          <p className="text-sm text-muted-foreground">Tardanzas, faltas, salidas sin marcar, horas extra y reemplazos.</p>
        </div>
        <Button onClick={runRules} disabled={running}>
          {running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
          Verificar novedades
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Kpi icon={<AlertTriangle className="h-5 w-5" />} label="Abiertas" value={kpis.open} tone="warning" />
        <Kpi icon={<XCircle className="h-5 w-5" />} label="No llegó" value={kpis.noLlegada} tone="destructive" />
        <Kpi icon={<Clock className="h-5 w-5" />} label="Tardanzas" value={kpis.tardanza} tone="secondary" />
        <Kpi icon={<Clock className="h-5 w-5" />} label="Horas extra" value={kpis.extra} tone="secondary" />
      </div>

      <Card>
        <CardContent className="p-4">
          <div className="mb-3 flex flex-wrap gap-2">
            <Select value={filterType} onValueChange={setFilterType}>
              <SelectTrigger className="w-48"><SelectValue placeholder="Tipo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los tipos</SelectItem>
                {Object.entries(TYPE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
              </SelectContent>
            </Select>
            <Select value={filterStatus} onValueChange={setFilterStatus}>
              <SelectTrigger className="w-44"><SelectValue placeholder="Estado" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="abierta">Abierta</SelectItem>
                <SelectItem value="justificada">Justificada</SelectItem>
                <SelectItem value="aprobada">Aprobada</SelectItem>
                <SelectItem value="rechazada">Rechazada</SelectItem>
                <SelectItem value="cerrada">Cerrada</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Sin novedades para los filtros seleccionados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead>Sede / Turno</TableHead>
                  <TableHead>Detalle</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-48">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const isExtra = r.type === "horas_extra";
                  const extraOver = isExtra && (r.minutes ?? 0) > 120;
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.employees?.full_name ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant={r.type === "no_llegada" ? "destructive" : r.type === "tardanza" ? "warning" : "secondary"}>
                          {TYPE_LABELS[r.type] ?? r.type}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.shift_entry?.client_sites?.name ?? "—"}
                        <span className="block text-xs">{r.shift_entry?.shift_types?.name ?? "—"}</span>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.minutes != null ? `${r.minutes} min` : "—"}
                        {extraOver && <span className="block text-xs text-destructive">Excede 2 h</span>}
                        {r.notes && <span className="block text-xs">{r.notes}</span>}
                      </TableCell>
                      <TableCell><Badge variant={STATUS_BADGE[r.status] ?? "secondary"}>{r.status}</Badge></TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {canApprove && r.status === "abierta" && (
                            <>
                              <Button size="sm" variant="outline" onClick={() => verifyPresence(r)}>
                                <Radio className="h-3.5 w-3.5" /> Presencia
                              </Button>
                              {(r.type === "no_llegada" || r.type === "puesto_sin_cubrir") && (
                                <Button size="sm" variant="outline" onClick={() => setReplaceTarget(r)}>
                                  <UserCheck className="h-3.5 w-3.5" /> Reemplazo
                                </Button>
                              )}
                              {isExtra && (
                                <Button size="sm" variant="outline" onClick={() => updateStatus(r.id, "aprobada", "Horas extra autorizadas")}>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Autorizar
                                </Button>
                              )}
                              {(r.type === "salida_anticipada" || r.type === "fuera_de_geocerca") && (
                                <Button size="sm" variant="outline" onClick={() => updateStatus(r.id, "aprobada", "Aprobada")}>
                                  <CheckCircle2 className="h-3.5 w-3.5" /> Aprobar
                                </Button>
                              )}
                              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => updateStatus(r.id, "rechazada", "Rechazada")}>
                                <XCircle className="h-3.5 w-3.5" />
                              </Button>
                            </>
                          )}
                          {canApprove && (r.status === "aprobada" || r.status === "justificada") && (
                            <Button size="sm" variant="ghost" onClick={() => updateStatus(r.id, "cerrada")}>
                              <FileText className="h-3.5 w-3.5" /> Cerrar
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <p className="text-xs text-muted-foreground">
        Festivos aplicados: {getColombianHolidaySet(new Date().getFullYear()).size} días/año · Zona America/Bogotá · Hora del servidor.
      </p>

      {replaceTarget && (
        <ReplaceDialog novedad={replaceTarget} onClose={() => setReplaceTarget(null)} onAssigned={load} />
      )}

      {presenceLink && (
        <Dialog open onOpenChange={(o) => !o && setPresenceLink(null)}>
          <DialogContent className="max-w-md">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><Radio className="h-5 w-5 text-primary" /> Verificación de presencia</DialogTitle>
              <DialogDescription>
                Envía este enlace a {presenceLink.name} por WhatsApp/SMS. Expira en 15 min; si no responde, marca "sin respuesta".
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2 text-sm">
                <span className="flex-1 truncate text-foreground">{presenceLink.url}</span>
                <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(presenceLink.url); toast.success("Enlace copiado"); }}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" className="flex-1" asChild>
                  <a href={`https://wa.me/?text=${encodeURIComponent("Confirma tu presencia: " + presenceLink.url)}`} target="_blank" rel="noreferrer">WhatsApp</a>
                </Button>
                <Button variant="outline" size="sm" className="flex-1" onClick={() => { if (presenceLink) { markNoResponse(presenceLink.employeeId, presenceLink.shiftEntryId); setPresenceLink(null); } }}>
                  Sin respuesta
                </Button>
              </div>
            </div>
          </DialogContent>
        </Dialog>
      )}
    </div>
  );
}

function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: number; tone: "warning" | "destructive" | "secondary" | "success" }) {
  const color = tone === "destructive" ? "text-destructive" : tone === "warning" ? "text-primary" : "text-muted-foreground";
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

function ReplaceDialog({ novedad, onClose, onAssigned }: { novedad: NovedadeRow; onClose: () => void; onAssigned: () => void }) {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const [loading, setLoading] = useState(true);
  const [candidates, setCandidates] = useState<{ id: string; full_name: string; photo_url: string | null; phone: string | null; assigned: boolean }[]>([]);
  const [assigning, setAssigning] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      setLoading(true);
      const se = novedad.shift_entry;
      if (!se) { setLoading(false); return; }
      // Cargo del empleado original.
      const { data: orig } = await supabase.from("employees").select("job_position_id").eq("id", novedad.employee_id).maybeSingle();
      const jp = orig?.job_position_id;
      // Candidatos: mismo cargo, activos, distinto al original.
      let q = supabase.from("employees").select("id, full_name, photo_url, phone").eq("status", "activo").eq("is_special", isSpecial).neq("id", novedad.employee_id);
      if (jp) q = q.eq("job_position_id", jp);
      const { data: emps } = await q;
      // Quiénes ya tienen turno ese día.
      const { data: busy } = await supabase
        .from("monthly_shift_entries")
        .select("schedule:monthly_shift_schedules!inner(employee_id)")
        .eq("day", se.day);
      const busyIds = new Set((busy ?? []).map((b: { schedule: { employee_id: string } }) => b.schedule.employee_id));
      setCandidates((emps ?? []).map((e) => ({ ...e, assigned: busyIds.has(e.id) })));
      setLoading(false);
    })();
  }, [novedad]);

  const assign = async (emp: { id: string; full_name: string }) => {
    setAssigning(emp.id);
    try {
      const se = novedad.shift_entry!;
      const [yr, mo] = se.day.split("-").map(Number);
      const { data: sched } = await supabase.from("monthly_shift_schedules").select("id").eq("employee_id", emp.id).eq("year", yr).eq("month", mo).maybeSingle();
      let scheduleId = sched?.id;
      if (!scheduleId) {
        const { data: ns, error: nsErr } = await supabase.from("monthly_shift_schedules").insert({ employee_id: emp.id, year: yr, month: mo, status: "aprobado", created_by: profile?.id ?? null }).select("id").single();
        if (nsErr) throw nsErr;
        scheduleId = ns.id;
      }
      const { error: eErr } = await supabase.from("monthly_shift_entries").insert({
        schedule_id: scheduleId, day: se.day, shift_type_id: se.shift_type_id, site_id: se.site_id,
        is_replacement: true, replaced_employee_id: novedad.employee_id, attendance_status: "PROGRAMADO",
      });
      if (eErr) throw eErr;
      await supabase.from("attendance_novelties").update({ status: "cerrada", notes: `${novedad.notes ?? ""} | Reemplazo asignado: ${emp.full_name}` }).eq("id", novedad.id);
      toast.success(`Reemplazo asignado: ${emp.full_name}`);
      onAssigned();
      onClose();
    } catch (e) {
      toast.error("No se pudo asignar el reemplazo", { description: String(e) });
    } finally {
      setAssigning(null);
    }
  };

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><UserCheck className="h-5 w-5 text-primary" /> Asignar reemplazo</DialogTitle>
          <DialogDescription>
            Empleados disponibles con el mismo cargo para {novedad.employees?.full_name} el {novedad.shift_entry?.day}.
          </DialogDescription>
        </DialogHeader>
        {loading ? (
          <div className="flex justify-center py-6"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : candidates.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No hay empleados disponibles con ese cargo.</p>
        ) : (
          <div className="max-h-72 space-y-1 overflow-auto">
            {candidates.map((c) => (
              <button
                key={c.id}
                type="button"
                disabled={c.assigned || assigning === c.id}
                onClick={() => assign(c)}
                className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-left text-sm hover:bg-muted/50 disabled:opacity-50"
              >
                <span className="font-medium text-foreground">{c.full_name}</span>
                {c.assigned ? <Badge variant="secondary">Con turno</Badge> : assigning === c.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Badge variant="success">Disponible</Badge>}
              </button>
            ))}
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Cerrar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
