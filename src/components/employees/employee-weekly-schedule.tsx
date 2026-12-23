import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Save, Clock, CalendarDays, Download, Building2, Check } from "lucide-react";

// Tipo local para las filas de horario semanal
interface ScheduleRow {
  id?: string;
  employee_id: string;
  day_of_week: number;
  is_working_day: boolean;
  start_time: string | null;
  end_time: string | null;
  breakfast_time: string | null;
  breakfast_duration_minutes: number;
  lunch_time: string | null;
  lunch_duration_minutes: number;
}

const DAYS = [
  { num: 1, label: "Lunes", short: "Lun" },
  { num: 2, label: "Martes", short: "Mar" },
  { num: 3, label: "Miércoles", short: "Mié" },
  { num: 4, label: "Jueves", short: "Jue" },
  { num: 5, label: "Viernes", short: "Vie" },
  { num: 6, label: "Sábado", short: "Sáb" },
  { num: 7, label: "Domingo", short: "Dom" },
];

/** Convierte el día de una plantilla de turnos ("lun", "mar", "mié"...) a 1..7. */
function dayTextToNum(day: string | null): number | null {
  if (!day) return null;
  const key = day
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .slice(0, 3);
  const map: Record<string, number> = { lun: 1, mar: 2, mie: 3, jue: 4, vie: 5, sab: 6, dom: 7 };
  return map[key] ?? null;
}

function timeToMinutes(t: string | null): number | null {
  if (!t) return null;
  const [h, m] = t.split(":").map(Number);
  if (isNaN(h) || isNaN(m)) return null;
  return h * 60 + m;
}

function minutesToLabel(min: number): string {
  if (min <= 0) return "0h";
  const h = Math.floor(min / 60);
  const m = Math.round(min % 60);
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

// Calcula minutos a laborar = (salida - ingreso) - desayuno - almuerzo
function calcDayMinutes(row: ScheduleRow): number {
  if (!row.is_working_day) return 0;
  const start = timeToMinutes(row.start_time);
  const end = timeToMinutes(row.end_time);
  if (start == null || end == null) return 0;
  let endMin = end;
  if (endMin <= start) endMin += 24 * 60; // cruza medianoche
  const worked = endMin - start;
  return Math.max(0, worked - row.breakfast_duration_minutes - row.lunch_duration_minutes);
}

function emptyRows(employeeId: string): ScheduleRow[] {
  return DAYS.map((d) => ({
    employee_id: employeeId,
    day_of_week: d.num,
    is_working_day: false,
    start_time: null,
    end_time: null,
    breakfast_time: null,
    breakfast_duration_minutes: 0,
    lunch_time: null,
    lunch_duration_minutes: 0,
  }));
}

interface EmployeeWeeklyScheduleProps {
  employeeId: string;
  canEdit: boolean;
  jobPositionId?: string | null;
}

interface CargoTemplate {
  /** Clave única de la opción (puede haber varias plantillas por cargo). */
  key: string;
  cargoId: string;
  name: string;
  /** Origen/descripción de la plantilla (horario semanal o plantilla de turnos). */
  sourceLabel: string;
  rows: ScheduleRow[];
  workingDays: number;
  weekMinutes: number;
  firstStart: string | null;
  firstEnd: string | null;
}

export function EmployeeWeeklySchedule({ employeeId, canEdit, jobPositionId }: EmployeeWeeklyScheduleProps) {
  const [rows, setRows] = useState<ScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("employee_weekly_schedules")
      .select("*")
      .eq("employee_id", employeeId);
    if (error) {
      toast.error("No se pudo cargar el horario", { description: error.message });
      setRows(emptyRows(employeeId));
    } else {
      const existing = (data ?? []) as ScheduleRow[];
      const merged = emptyRows(employeeId).map((base) => {
        const found = existing.find((e) => e.day_of_week === base.day_of_week);
        return found ? { ...base, ...found } : base;
      });
      setRows(merged);
    }
    setLoading(false);
  }, [employeeId]);

  useEffect(() => {
    load();
  }, [load]);

  const updateRow = (day: number, field: keyof ScheduleRow, value: unknown) => {
    setRows((prev) => prev.map((r) => (r.day_of_week === day ? { ...r, [field]: value } : r)));
  };

  const handleSave = async () => {
    setSaving(true);
    // Upsert: delete existing + insert all (simple y evita conflictos)
    const { error: delErr } = await supabase
      .from("employee_weekly_schedules")
      .delete()
      .eq("employee_id", employeeId);
    if (delErr) {
      setSaving(false);
      toast.error("No se pudo guardar el horario", { description: delErr.message });
      return;
    }
    const insertRows = rows.map((r) => ({
      employee_id: r.employee_id,
      day_of_week: r.day_of_week,
      is_working_day: r.is_working_day,
      start_time: r.start_time || null,
      end_time: r.end_time || null,
      breakfast_time: r.breakfast_time || null,
      breakfast_duration_minutes: r.breakfast_duration_minutes,
      lunch_time: r.lunch_time || null,
      lunch_duration_minutes: r.lunch_duration_minutes,
    }));
    const { error: insErr } = await supabase.from("employee_weekly_schedules").insert(insertRows);
    setSaving(false);
    if (insErr) {
      toast.error("No se pudo guardar el horario", { description: insErr.message });
      return;
    }
    toast.success("Horario semanal guardado");
    load();
  };

  const [importOpen, setImportOpen] = useState(false);
  const [loadingCargos, setLoadingCargos] = useState(false);
  const [cargoTemplates, setCargoTemplates] = useState<CargoTemplate[]>([]);
  const [selectedCargoId, setSelectedCargoId] = useState<string>("");

  const openImportDialog = async () => {
    setImportOpen(true);
    setLoadingCargos(true);
    const [posRes, tplRes, shiftTplRes, shiftEntRes, shiftTypesRes] = await Promise.all([
      supabase.from("job_positions").select("id, name").order("name"),
      supabase.from("job_position_weekly_schedules").select("*"),
      supabase
        .from("shift_schedule_templates")
        .select("id, name, job_position_id")
        .eq("status", "activo")
        .order("name"),
      supabase.from("shift_schedule_template_entries").select("template_id, day_of_week, shift_type_id"),
      supabase
        .from("shift_types")
        .select("id, name, start_time, end_time, counts_as_work, lunch_break_minutes, lunch_deducts_hours"),
    ]);
    if (posRes.error || tplRes.error || shiftTplRes.error || shiftEntRes.error || shiftTypesRes.error) {
      setLoadingCargos(false);
      toast.error("No se pudieron cargar los cargos parametrizados", {
        description:
          posRes.error?.message ??
          tplRes.error?.message ??
          shiftTplRes.error?.message ??
          shiftEntRes.error?.message ??
          shiftTypesRes.error?.message,
      });
      return;
    }

    const positions = (posRes.data ?? []) as { id: string; name: string }[];
    const posNameById = new Map(positions.map((p) => [p.id, p.name]));
    const list: CargoTemplate[] = [];

    const makeTemplate = (cargoId: string, key: string, sourceLabel: string, rows: ScheduleRow[]) => {
      const working = rows.filter((r) => r.is_working_day);
      const first = working[0] ?? null;
      list.push({
        key,
        cargoId,
        name: posNameById.get(cargoId) ?? "Cargo",
        sourceLabel,
        rows,
        workingDays: working.length,
        weekMinutes: rows.reduce((s, r) => s + calcDayMinutes(r), 0),
        firstStart: first?.start_time ?? null,
        firstEnd: first?.end_time ?? null,
      });
    };

    // 1) Plantillas de horario semanal por cargo (job_position_weekly_schedules).
    const weeklyByCargo = new Map<string, ScheduleRow[]>();
    for (const t of (tplRes.data ?? []) as (ScheduleRow & { job_position_id: string })[]) {
      if (!weeklyByCargo.has(t.job_position_id)) weeklyByCargo.set(t.job_position_id, []);
      weeklyByCargo.get(t.job_position_id)!.push({ ...t, employee_id: employeeId });
    }
    for (const [cargoId, tplRows] of weeklyByCargo) {
      if (!posNameById.has(cargoId)) continue;
      const rows = DAYS.map((d) => {
        const found = tplRows.find((t) => t.day_of_week === d.num);
        return found ? { ...found, employee_id: employeeId } : emptyRows(employeeId)[d.num - 1];
      });
      if (rows.some((r) => r.is_working_day)) {
        makeTemplate(cargoId, `weekly:${cargoId}`, "Horario semanal del cargo", rows);
      }
    }

    // 2) Plantillas de turnos asignadas a un cargo (shift_schedule_templates).
    const shiftTypeById = new Map(
      ((shiftTypesRes.data ?? []) as {
        id: string;
        name: string;
        start_time: string | null;
        end_time: string | null;
        counts_as_work: boolean;
        lunch_break_minutes: number | null;
        lunch_deducts_hours: boolean | null;
      }[]).map((s) => [s.id, s])
    );
    const entriesByTemplate = new Map<string, { day_of_week: string | null; shift_type_id: string | null }[]>();
    for (const e of (shiftEntRes.data ?? []) as {
      template_id: string;
      day_of_week: string | null;
      shift_type_id: string | null;
    }[]) {
      if (!entriesByTemplate.has(e.template_id)) entriesByTemplate.set(e.template_id, []);
      entriesByTemplate.get(e.template_id)!.push(e);
    }
    for (const tpl of (shiftTplRes.data ?? []) as { id: string; name: string; job_position_id: string | null }[]) {
      if (!tpl.job_position_id || !posNameById.has(tpl.job_position_id)) continue;
      const ents = entriesByTemplate.get(tpl.id) ?? [];
      const rows = DAYS.map((d) => {
        const found = ents.find((e) => dayTextToNum(e.day_of_week) === d.num);
        const st = found?.shift_type_id ? shiftTypeById.get(found.shift_type_id) : undefined;
        const works = !!st && st.counts_as_work && !!st.start_time && !!st.end_time;
        return {
          employee_id: employeeId,
          day_of_week: d.num,
          is_working_day: works,
          start_time: works ? st!.start_time : null,
          end_time: works ? st!.end_time : null,
          breakfast_time: null,
          breakfast_duration_minutes: 0,
          lunch_time: null,
          lunch_duration_minutes:
            works && st!.lunch_deducts_hours ? st!.lunch_break_minutes ?? 0 : 0,
        } as ScheduleRow;
      });
      if (rows.some((r) => r.is_working_day)) {
        makeTemplate(
          tpl.job_position_id,
          `shift:${tpl.id}`,
          `Plantilla de turnos: ${tpl.name}`,
          rows
        );
      }
    }

    list.sort((a, b) => a.name.localeCompare(b.name) || a.sourceLabel.localeCompare(b.sourceLabel));
    setCargoTemplates(list);
    const preferred =
      list.find((c) => c.cargoId === jobPositionId) ?? list[0] ?? null;
    setSelectedCargoId(preferred?.key ?? "");
    setLoadingCargos(false);
  };

  const applyCargoTemplate = () => {
    const template = cargoTemplates.find((c) => c.key === selectedCargoId);
    if (!template) {
      toast.error("Selecciona un cargo parametrizado");
      return;
    }
    setRows((prev) =>
      prev.map((r) => {
        const found = template.rows.find((t) => t.day_of_week === r.day_of_week);
        return found
          ? {
              ...r,
              is_working_day: found.is_working_day,
              start_time: found.start_time,
              end_time: found.end_time,
              breakfast_time: found.breakfast_time,
              breakfast_duration_minutes: found.breakfast_duration_minutes,
              lunch_time: found.lunch_time,
              lunch_duration_minutes: found.lunch_duration_minutes,
            }
          : {
              ...r,
              is_working_day: false,
              start_time: null,
              end_time: null,
              breakfast_time: null,
              breakfast_duration_minutes: 0,
              lunch_time: null,
              lunch_duration_minutes: 0,
            };
      })
    );
    setImportOpen(false);
    toast.success(
      `Horario del cargo "${template.name}" cargado (${template.sourceLabel}). Recuerda guardar para aplicar los cambios.`
    );
  };

  const totalWeekMinutes = rows.reduce((s, r) => s + calcDayMinutes(r), 0);
  const workingDays = rows.filter((r) => r.is_working_day).length;

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h3 className="flex items-center gap-2 text-base font-semibold text-foreground">
            <CalendarDays className="h-4 w-4 text-primary" />
            Horario semanal
          </h3>
          <p className="text-sm text-muted-foreground">
            Parametriza los días y horarios laborales. Estos datos se usan para cotejar las marcaciones.
          </p>
        </div>
        {canEdit && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={openImportDialog} disabled={saving}>
              <Download className="h-4 w-4" />
              Importar del cargo
            </Button>
            <Button size="sm" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar horario
            </Button>
          </div>
        )}
      </div>

      {/* Matriz de horarios por día */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-sm">Jornada por día</CardTitle>
          <CardDescription>
            Ingresa la hora de ingreso y salida (formato 24h / AM-PM), y los tiempos de desayuno y almuerzo.
            El total se calcula automáticamente.
          </CardDescription>
        </CardHeader>
        <CardContent className="overflow-x-auto p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-28">Día</TableHead>
                <TableHead className="w-20 text-center">Labora</TableHead>
                <TableHead className="w-28">Ingreso</TableHead>
                <TableHead className="w-28">Salida</TableHead>
                <TableHead className="w-28">Desayuno</TableHead>
                <TableHead className="w-24 text-center">Min. desay.</TableHead>
                <TableHead className="w-28">Almuerzo</TableHead>
                <TableHead className="w-24 text-center">Min. almuerzo</TableHead>
                <TableHead className="w-24 text-right">Total día</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => {
                const day = DAYS.find((d) => d.num === row.day_of_week)!;
                const dayMin = calcDayMinutes(row);
                return (
                  <TableRow key={row.day_of_week} className={!row.is_working_day ? "opacity-50" : ""}>
                    <TableCell className="font-medium">{day.label}</TableCell>
                    <TableCell className="text-center">
                      <Switch
                        checked={row.is_working_day}
                        onCheckedChange={(v) => updateRow(row.day_of_week, "is_working_day", v)}
                        disabled={!canEdit}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        value={row.start_time ?? ""}
                        onChange={(e) => updateRow(row.day_of_week, "start_time", e.target.value || null)}
                        disabled={!canEdit || !row.is_working_day}
                        className="h-8 w-28"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        value={row.end_time ?? ""}
                        onChange={(e) => updateRow(row.day_of_week, "end_time", e.target.value || null)}
                        disabled={!canEdit || !row.is_working_day}
                        className="h-8 w-28"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        value={row.breakfast_time ?? ""}
                        onChange={(e) => updateRow(row.day_of_week, "breakfast_time", e.target.value || null)}
                        disabled={!canEdit || !row.is_working_day}
                        className="h-8 w-28"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={0}
                        max={120}
                        value={row.breakfast_duration_minutes}
                        onChange={(e) => updateRow(row.day_of_week, "breakfast_duration_minutes", parseInt(e.target.value) || 0)}
                        disabled={!canEdit || !row.is_working_day}
                        className="h-8 w-20 text-center"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        value={row.lunch_time ?? ""}
                        onChange={(e) => updateRow(row.day_of_week, "lunch_time", e.target.value || null)}
                        disabled={!canEdit || !row.is_working_day}
                        className="h-8 w-28"
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="number"
                        min={0}
                        max={180}
                        value={row.lunch_duration_minutes}
                        onChange={(e) => updateRow(row.day_of_week, "lunch_duration_minutes", parseInt(e.target.value) || 0)}
                        disabled={!canEdit || !row.is_working_day}
                        className="h-8 w-20 text-center"
                      />
                    </TableCell>
                    <TableCell className="text-right">
                      <Badge variant={dayMin > 0 ? "default" : "secondary"}>
                        {minutesToLabel(dayMin)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* Cuadrante matricial resumen */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm">
            <Clock className="h-4 w-4 text-primary" />
            Cuadrante de jornada semanal
          </CardTitle>
          <CardDescription>Resumen matricial de la jornada a laborar.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-7 gap-2">
            {rows.map((row) => {
              const day = DAYS.find((d) => d.num === row.day_of_week)!;
              const dayMin = calcDayMinutes(row);
              return (
                <div
                  key={row.day_of_week}
                  className={`rounded-lg border p-3 text-center ${
                    row.is_working_day
                      ? "border-primary/30 bg-primary/5"
                      : "border-border bg-muted/30"
                  }`}
                >
                  <p className="text-xs font-semibold text-muted-foreground">{day.short}</p>
                  {row.is_working_day ? (
                    <>
                      <p className="mt-1 text-sm font-medium text-foreground">
                        {row.start_time?.slice(0, 5) ?? "—"} - {row.end_time?.slice(0, 5) ?? "—"}
                      </p>
                      {(row.breakfast_duration_minutes > 0 || row.lunch_duration_minutes > 0) && (
                        <p className="text-[10px] text-muted-foreground">
                          {row.breakfast_duration_minutes > 0 && `Des ${row.breakfast_duration_minutes}m`}
                          {row.breakfast_duration_minutes > 0 && row.lunch_duration_minutes > 0 && " · "}
                          {row.lunch_duration_minutes > 0 && `Alm ${row.lunch_duration_minutes}m`}
                        </p>
                      )}
                      <Badge variant="default" className="mt-1 text-xs">
                        {minutesToLabel(dayMin)}
                      </Badge>
                    </>
                  ) : (
                    <p className="mt-1 text-xs text-muted-foreground">No labora</p>
                  )}
                </div>
              );
            })}
          </div>
          <div className="mt-4 flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3">
            <div className="flex items-center gap-4">
              <div>
                <p className="text-xs text-muted-foreground">Días laborables</p>
                <p className="font-display text-lg font-semibold text-foreground">{workingDays}</p>
              </div>
              <div className="h-8 w-px bg-border" />
              <div>
                <p className="text-xs text-muted-foreground">Total horas / semana</p>
                <p className="font-display text-lg font-semibold text-primary">
                  {minutesToLabel(totalWeekMinutes)}
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      <Dialog open={importOpen} onOpenChange={setImportOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Importar plantilla del cargo</DialogTitle>
            <DialogDescription>
              Elige un cargo con horario parametrizado (horario semanal del cargo o plantilla de
              turnos) para cargarlo en la hoja de vida del empleado.
            </DialogDescription>
          </DialogHeader>
          {loadingCargos ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : cargoTemplates.length === 0 ? (
            <p className="py-6 text-sm text-muted-foreground">
              No hay cargos con horario parametrizado. Configúralo en Tablas maestras → Cargos →
              Plantilla de horario semanal o en Turnos → Plantillas de turnos.
            </p>
          ) : (
            <div className="max-h-80 space-y-2 overflow-y-auto pr-1">
              {cargoTemplates.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  onClick={() => setSelectedCargoId(c.key)}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg border p-3 text-left transition-colors ${
                    selectedCargoId === c.key
                      ? "border-primary bg-primary/5"
                      : "border-border hover:bg-muted/40"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                      <Building2 className="h-4 w-4 text-muted-foreground" />
                      {c.name}
                    </p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">{c.sourceLabel}</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {c.workingDays} día(s) laborables
                      {c.firstStart && c.firstEnd
                        ? ` · ${c.firstStart.slice(0, 5)}–${c.firstEnd.slice(0, 5)}`
                        : ""}
                      {` · ${minutesToLabel(c.weekMinutes)}/semana`}
                    </p>
                  </div>
                  {selectedCargoId === c.key && <Check className="h-4 w-4 shrink-0 text-primary" />}
                </button>
              ))}
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setImportOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              onClick={applyCargoTemplate}
              disabled={loadingCargos || !selectedCargoId}
            >
              <Download className="h-4 w-4" />
              Cargar plantilla
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
