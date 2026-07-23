import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DAYS_OF_WEEK, type Activity } from "@/lib/types";
import { X } from "lucide-react";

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
}

export function ActivityScheduleMatrix({ activities, value, onChange, onClearRow }: ActivityScheduleMatrixProps) {
  if (activities.length === 0) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No hay actividades activas registradas para este cargo. Créalas primero en la pestaña "Actividades".
      </p>
    );
  }

  const rowValue = (activityId: string): ScheduleMatrixValue =>
    value[activityId] ?? { days_of_week: [], start_time: "", end_time: "" };

  const toggleDay = (activityId: string, day: string) => {
    const current = rowValue(activityId);
    const days_of_week = current.days_of_week.includes(day)
      ? current.days_of_week.filter((d) => d !== day)
      : [...current.days_of_week, day];
    onChange(activityId, { days_of_week });
  };

  return (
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
          {activities.map((activity) => {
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
          })}
        </TableBody>
      </Table>
    </div>
  );
}
