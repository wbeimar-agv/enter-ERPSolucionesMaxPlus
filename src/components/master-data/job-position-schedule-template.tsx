import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Loader2, Save, CalendarDays } from "lucide-react";

interface ScheduleRow {
  id?: string;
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

function calcDayMinutes(row: ScheduleRow): number {
  if (!row.is_working_day) return 0;
  const start = timeToMinutes(row.start_time);
  const end = timeToMinutes(row.end_time);
  if (start == null || end == null) return 0;
  let endMin = end;
  if (endMin <= start) endMin += 24 * 60;
  return Math.max(0, endMin - start - row.breakfast_duration_minutes - row.lunch_duration_minutes);
}

function emptyRows(): ScheduleRow[] {
  return DAYS.map(() => ({
    is_working_day: false,
    start_time: null,
    end_time: null,
    breakfast_time: null,
    breakfast_duration_minutes: 0,
    lunch_time: null,
    lunch_duration_minutes: 0,
  }));
}

interface JobPositionScheduleTemplateProps {
  jobPositionId: string;
  canEdit: boolean;
}

export function JobPositionScheduleTemplate({ jobPositionId, canEdit }: JobPositionScheduleTemplateProps) {
  const [rows, setRows] = useState<ScheduleRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("job_position_weekly_schedules")
      .select("*")
      .eq("job_position_id", jobPositionId);
    if (error) {
      setRows(emptyRows());
    } else {
      const existing = (data ?? []) as (ScheduleRow & { day_of_week: number })[];
      setRows(DAYS.map((d, i) => {
        const found = existing.find((e) => e.day_of_week === d.num);
        return found ? { ...found } : emptyRows()[i];
      }));
    }
    setLoading(false);
  }, [jobPositionId]);

  useEffect(() => {
    load();
  }, [load]);

  const updateRow = (day: number, field: keyof ScheduleRow, value: unknown) => {
    setRows((prev) => prev.map((r, i) => (DAYS[i].num === day ? { ...r, [field]: value } : r)));
  };

  const handleSave = async () => {
    setSaving(true);
    await supabase.from("job_position_weekly_schedules").delete().eq("job_position_id", jobPositionId);
    const insertRows = rows.map((r, i) => ({
      job_position_id: jobPositionId,
      day_of_week: DAYS[i].num,
      is_working_day: r.is_working_day,
      start_time: r.start_time || null,
      end_time: r.end_time || null,
      breakfast_time: r.breakfast_time || null,
      breakfast_duration_minutes: r.breakfast_duration_minutes,
      lunch_time: r.lunch_time || null,
      lunch_duration_minutes: r.lunch_duration_minutes,
    }));
    const { error } = await supabase.from("job_position_weekly_schedules").insert(insertRows);
    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar la plantilla", { description: error.message });
      return;
    }
    toast.success("Plantilla de horario guardada");
    load();
  };

  const totalWeek = rows.reduce((s, r) => s + calcDayMinutes(r), 0);

  if (loading) {
    return <div className="flex items-center justify-center py-8"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;
  }

  return (
    <Card className="border-primary/20">
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-sm">
              <CalendarDays className="h-4 w-4 text-primary" />
              Plantilla de horario semanal
            </CardTitle>
            <CardDescription>Esta plantilla se precarga automáticamente al crear un empleado con este cargo.</CardDescription>
          </div>
          {canEdit && (
            <Button size="sm" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              Guardar plantilla
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-24">Día</TableHead>
              <TableHead className="w-16 text-center">Labora</TableHead>
              <TableHead className="w-24">Ingreso</TableHead>
              <TableHead className="w-24">Salida</TableHead>
              <TableHead className="w-24">Desayuno</TableHead>
              <TableHead className="w-16 text-center">Min</TableHead>
              <TableHead className="w-24">Almuerzo</TableHead>
              <TableHead className="w-16 text-center">Min</TableHead>
              <TableHead className="w-20 text-right">Total</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row, i) => {
              const day = DAYS[i];
              const dayMin = calcDayMinutes(row);
              return (
                <TableRow key={day.num} className={!row.is_working_day ? "opacity-50" : ""}>
                  <TableCell className="font-medium text-sm">{day.label}</TableCell>
                  <TableCell className="text-center">
                    <Switch checked={row.is_working_day} onCheckedChange={(v) => updateRow(day.num, "is_working_day", v)} disabled={!canEdit} />
                  </TableCell>
                  <TableCell><Input type="time" value={row.start_time ?? ""} onChange={(e) => updateRow(day.num, "start_time", e.target.value || null)} disabled={!canEdit || !row.is_working_day} className="h-8 w-24" /></TableCell>
                  <TableCell><Input type="time" value={row.end_time ?? ""} onChange={(e) => updateRow(day.num, "end_time", e.target.value || null)} disabled={!canEdit || !row.is_working_day} className="h-8 w-24" /></TableCell>
                  <TableCell><Input type="time" value={row.breakfast_time ?? ""} onChange={(e) => updateRow(day.num, "breakfast_time", e.target.value || null)} disabled={!canEdit || !row.is_working_day} className="h-8 w-24" /></TableCell>
                  <TableCell><Input type="number" min={0} max={120} value={row.breakfast_duration_minutes} onChange={(e) => updateRow(day.num, "breakfast_duration_minutes", parseInt(e.target.value) || 0)} disabled={!canEdit || !row.is_working_day} className="h-8 w-14 text-center" /></TableCell>
                  <TableCell><Input type="time" value={row.lunch_time ?? ""} onChange={(e) => updateRow(day.num, "lunch_time", e.target.value || null)} disabled={!canEdit || !row.is_working_day} className="h-8 w-24" /></TableCell>
                  <TableCell><Input type="number" min={0} max={180} value={row.lunch_duration_minutes} onChange={(e) => updateRow(day.num, "lunch_duration_minutes", parseInt(e.target.value) || 0)} disabled={!canEdit || !row.is_working_day} className="h-8 w-14 text-center" /></TableCell>
                  <TableCell className="text-right"><Badge variant={dayMin > 0 ? "default" : "secondary"}>{minutesToLabel(dayMin)}</Badge></TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </CardContent>
      <div className="flex items-center justify-end gap-2 p-3 text-sm">
        <span className="text-muted-foreground">Total semanal:</span>
        <Badge variant="default">{minutesToLabel(totalWeek)}</Badge>
      </div>
    </Card>
  );
}
