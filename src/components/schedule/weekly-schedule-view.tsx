import { DAYS_OF_WEEK, type Activity } from "@/lib/types";
import { FileText } from "lucide-react";
import type { ScheduleMatrixValue } from "@/components/schedule/activity-schedule-matrix";

interface WeeklyScheduleViewProps {
  activities: Activity[];
  value: Record<string, ScheduleMatrixValue>;
}

interface DayTask {
  activity: Activity;
  start_time: string;
  end_time: string;
}

export function WeeklyScheduleView({ activities, value }: WeeklyScheduleViewProps) {
  const tasksByDay: Record<string, DayTask[]> = {};
  for (const day of DAYS_OF_WEEK) tasksByDay[day.value] = [];

  for (const activity of activities) {
    const row = value[activity.id];
    if (!row) continue;
    for (const day of row.days_of_week) {
      if (!tasksByDay[day]) continue;
      tasksByDay[day].push({ activity, start_time: row.start_time, end_time: row.end_time });
    }
  }
  for (const day of DAYS_OF_WEEK) {
    tasksByDay[day.value].sort((a, b) => (a.start_time || "").localeCompare(b.start_time || ""));
  }

  const hasAnyTask = Object.values(tasksByDay).some((tasks) => tasks.length > 0);

  if (!hasAnyTask) {
    return (
      <p className="py-6 text-center text-sm text-muted-foreground">
        No hay actividades programadas todavía.
      </p>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
      {DAYS_OF_WEEK.map((day) => (
        <div key={day.value} className="space-y-2 rounded-lg border border-border p-2">
          <p className="text-center text-xs font-semibold uppercase text-muted-foreground">{day.label}</p>
          {tasksByDay[day.value].length === 0 ? (
            <p className="py-4 text-center text-[11px] text-muted-foreground">Sin actividades</p>
          ) : (
            <div className="space-y-1.5">
              {tasksByDay[day.value].map((task, idx) => {
                const hasPdf = !!task.activity.instructions_pdf_url;
                return (
                  <button
                    key={`${task.activity.id}-${idx}`}
                    type="button"
                    onClick={() =>
                      hasPdf && window.open(task.activity.instructions_pdf_url!, "_blank", "noreferrer")
                    }
                    disabled={!hasPdf}
                    className="w-full space-y-0.5 rounded-md bg-primary/10 p-2 text-left transition-colors hover:bg-primary/20 disabled:cursor-default disabled:opacity-80 disabled:hover:bg-primary/10"
                    title={hasPdf ? "Ver instrucciones (PDF)" : "Sin PDF de instrucciones"}
                  >
                    <span className="flex items-center gap-1 text-xs font-medium text-primary">
                      <span className="truncate">{task.activity.name}</span>
                      {hasPdf && <FileText className="h-3 w-3 shrink-0" />}
                    </span>
                    {(task.start_time || task.end_time) && (
                      <span className="block text-[11px] text-muted-foreground">
                        {task.start_time ? task.start_time.slice(0, 5) : "—"} -{" "}
                        {task.end_time ? task.end_time.slice(0, 5) : "—"}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
