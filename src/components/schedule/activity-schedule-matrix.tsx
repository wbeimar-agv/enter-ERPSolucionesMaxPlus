import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DAYS_OF_WEEK, type Activity } from "@/lib/types";
import { CalendarCheck, X } from "lucide-react";

export interface ScheduleMatrixValue {
  days_of_week: string[];
  start_time: string;
  end_time: string;
}

interface ActivityScheduleMatrixProps {
  activities: Activity[];
  value: Record<string, ScheduleMatrixValue>;
  onChange: (activityId: string, patch: Partial<ScheduleMatrixValue>) => void;
  onClearRow?: (activityId: string) => void;
  /** Habilita la barra de acciones masivas (marcar todos los días y aplicar un horario a todas las filas). */
  enableBulkActions?: boolean;
}

const ALL_DAY_VALUES = DAYS_OF_WEEK.map((d) => d.value);

export function ActivityScheduleMatrix({
  activities,
  value,
  onChange,
  onClearRow,
  enableBulkActions,
}: ActivityScheduleMatrixProps) {
  const rowValue = (activityId: string): ScheduleMatrixValue =>
    value[activityId] ?? { days_of_week: [], start_time: "", end_time: "" };

  const toggleDay = (activityId: string, day: string) => {
    const current = rowValue(activityId);
    const days_of_week = current.days_of_week.includes(day)
      ? current.days_of_week.filter((d) => d !== day)
      : [...current.days_of_week, day];
    onChange(activityId, { days_of_week });
  };

  // Estado derivado para "marcar todos los días en todas las actividades": se considera activo
  // cuando cada fila visible tiene seleccionados los 7 días. Aplicar la acción fuerza los 7 días
  // en cada fila; desmarcar limpia los días de todas las filas.
  const allDaysChecked =
    activities.length > 0 &&
    activities.every((a) => {
      const days = rowValue(a.id).days_of_week;
      return ALL_DAY_VALUES.every((d) => days.includes(d));
    });

  const applyAllDays = (checked: boolean) => {
    const days_of_week = checked ? [...ALL_DAY_VALUES] : [];
    for (const activity of activities) {
      onChange(activity.id, { days_of_week: [...days_of_week] });
    }
  };

  // Acción masiva de horario: aplica la misma hora de inicio/fin a cada fila. Requiere que el
  // usuario haya capturado al menos una de las dos horas para evitar limpiar datos por accidente.
  const applyTimeToAll = (start_time: string, end_time: string) => {
    if (!start_time && !end_time) return;
    for (const activity of activities) {
      onChange(activity.id, {
        start_time,
        end_time,
      });
    }
  };

  return (
    <div className="space-y-3">
      {enableBulkActions && activities.length > 0 && (
        <BulkActionsBar
          allDaysChecked={allDaysChecked}
          onToggleAllDays={applyAllDays}
          onApplyTime={applyTimeToAll}
        />
      )}
      <div className="overflow-x-auto rounded-lg border border-border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="min-w-[180px]">Actividad</TableHead>
              {DAYS_OF_WEEK.map((day) => (
                <TableHead key={day.value} className="w-12 text-center">
                  {day.label}
                </TableHead>
              ))}
              <TableHead className="w-28">Hora inicio</TableHead>
              <TableHead className="w-28">Hora fin</TableHead>
              {onClearRow && <TableHead className="w-10" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {activities.length === 0 ? (
              <TableRow>
                <TableCell colSpan={DAYS_OF_WEEK.length + 3 + (onClearRow ? 1 : 0)}>
                  <p className="py-6 text-center text-sm text-muted-foreground">
                    No hay actividades activas registradas para este cargo. Créalas primero en la
                    pestaña "Actividades".
                  </p>
                </TableCell>
              </TableRow>
            ) : (
              activities.map((activity) => {
                const row = rowValue(activity.id);
                return (
                  <TableRow key={activity.id}>
                    <TableCell className="font-medium">{activity.name}</TableCell>
                    {DAYS_OF_WEEK.map((day) => (
                      <TableCell key={day.value} className="text-center">
                        <Checkbox
                          checked={row.days_of_week.includes(day.value)}
                          onCheckedChange={() => toggleDay(activity.id, day.value)}
                        />
                      </TableCell>
                    ))}
                    <TableCell>
                      <Input
                        type="time"
                        className="h-8 text-sm"
                        value={row.start_time}
                        onChange={(e) => onChange(activity.id, { start_time: e.target.value })}
                      />
                    </TableCell>
                    <TableCell>
                      <Input
                        type="time"
                        className="h-8 text-sm"
                        value={row.end_time}
                        onChange={(e) => onChange(activity.id, { end_time: e.target.value })}
                      />
                    </TableCell>
                    {onClearRow && (
                      <TableCell>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => onClearRow(activity.id)}
                          title="Quitar del cronograma"
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

interface BulkActionsBarProps {
  allDaysChecked: boolean;
  onToggleAllDays: (checked: boolean) => void;
  onApplyTime: (start_time: string, end_time: string) => void;
}

function BulkActionsBar({ allDaysChecked, onToggleAllDays, onApplyTime }: BulkActionsBarProps) {
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  return (
    <div className="flex flex-col gap-3 rounded-lg border border-primary/30 bg-primary/5 p-3 lg:flex-row lg:items-end lg:justify-between">
      <label className="flex items-center gap-2 text-sm font-medium text-foreground">
        <Checkbox checked={allDaysChecked} onCheckedChange={(v) => onToggleAllDays(v === true)} />
        Marcar todos los días en todas las actividades
      </label>
      <div className="flex flex-wrap items-end gap-2">
        <div className="space-y-1">
          <Label htmlFor="bulk-start-time" className="text-xs text-muted-foreground">
            Hora inicio
          </Label>
          <Input
            id="bulk-start-time"
            type="time"
            className="h-8 w-32 text-sm"
            value={startTime}
            onChange={(e) => setStartTime(e.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="bulk-end-time" className="text-xs text-muted-foreground">
            Hora fin
          </Label>
          <Input
            id="bulk-end-time"
            type="time"
            className="h-8 w-32 text-sm"
            value={endTime}
            onChange={(e) => setEndTime(e.target.value)}
          />
        </div>
        <Button
          type="button"
          size="sm"
          disabled={!startTime && !endTime}
          onClick={() => onApplyTime(startTime, endTime)}
        >
          <CalendarCheck className="h-4 w-4" />
          Aplicar a todas las actividades
        </Button>
      </div>
    </div>
  );
}
