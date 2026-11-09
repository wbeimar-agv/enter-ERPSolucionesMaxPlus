import { DAYS_OF_WEEK, type Assignment, type Employee } from "@/lib/types";
import { Clock } from "lucide-react";
import { EmployeeAvatar } from "@/components/employees/employee-avatar";

interface ClientScheduleMatrixProps {
  assignments: Assignment[];
  employees: Employee[];
}

/** Extrae la etiqueta de actividad desde las notas generadas por el plan de trabajo
 *  ("Generado desde plan de trabajo — {actividad}"); si no aplica, usa las notas tal cual. */
function activityLabel(notes: string | null): string {
  if (!notes) return "Servicio";
  const parts = notes.split("—");
  const tail = parts[parts.length - 1]?.trim();
  return tail || notes.trim();
}

const fmtTime = (value: string | null | undefined) => (value ? value.slice(0, 5) : "—");

export function ClientScheduleMatrix({ assignments, employees }: ClientScheduleMatrixProps) {
  const employeesMap = new Map(employees.map((e) => [e.id, e]));

  const tasksByDay: Record<string, Assignment[]> = {};
  for (const day of DAYS_OF_WEEK) tasksByDay[day.value] = [];

  for (const a of assignments) {
    for (const day of a.days_of_week) {
      if (tasksByDay[day]) tasksByDay[day].push(a);
    }
  }
  for (const day of DAYS_OF_WEEK) {
    tasksByDay[day.value].sort((a, b) => (a.shift_start_time ?? "").localeCompare(b.shift_start_time ?? ""));
  }

  const hasAny = Object.values(tasksByDay).some((list) => list.length > 0);

  if (!hasAny) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No hay asignaciones activas para este cliente.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {DAYS_OF_WEEK.map((day) => {
        const list = tasksByDay[day.value];
        return (
          <div key={day.value} className="space-y-2 rounded-lg border border-border p-2">
            <p className="text-center text-xs font-semibold uppercase text-muted-foreground">{day.label}</p>
            {list.length === 0 ? (
              <p className="py-4 text-center text-[11px] text-muted-foreground">Sin asignaciones</p>
            ) : (
              <div className="space-y-1.5">
                {list.map((a, idx) => (
                  <div
                    key={`${a.id}-${idx}`}
                    className="space-y-1 rounded-md bg-primary/10 p-2 text-left"
                  >
                    <span className="block truncate text-xs font-medium text-primary">
                      {activityLabel(a.notes)}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-foreground">
                      {(() => {
                        const emp = employeesMap.get(a.employee_id);
                        return (
                          <EmployeeAvatar
                            name={emp?.full_name ?? "—"}
                            photoUrl={emp?.photo_url}
                          />
                        );
                      })()}
                    </span>
                    <span className="flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock className="h-3 w-3 shrink-0" />
                      {fmtTime(a.shift_start_time)} - {fmtTime(a.shift_end_time)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
