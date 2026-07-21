import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { SPECIALTY_LABELS, type Assignment, type Client, type Employee, type PayrollEvent } from "@/lib/types";

const JS_DAY_TO_CODE = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];

interface DayEntry {
  employeeName: string;
  clientName: string;
  serviceLabel: string;
  shift: string;
}

interface MonthCalendarProps {
  assignments: Assignment[];
  payrollEvents: PayrollEvent[];
  employees: Employee[];
  clients: Client[];
}

export function MonthCalendar({ assignments, payrollEvents, employees, clients }: MonthCalendarProps) {
  const [cursor, setCursor] = useState(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  // Approved leave/absence events block the employee's schedule on the covered dates.
  const approvedEventsByEmployee = useMemo(() => {
    const map = new Map<string, PayrollEvent[]>();
    for (const ev of payrollEvents) {
      if (ev.status !== "aprobada") continue;
      const list = map.get(ev.employee_id) ?? [];
      list.push(ev);
      map.set(ev.employee_id, list);
    }
    return map;
  }, [payrollEvents]);

  const isBlockedByEvent = (employeeId: string, dateStr: string) => {
    const events = approvedEventsByEmployee.get(employeeId);
    if (!events) return false;
    return events.some((ev) => dateStr >= ev.start_date && dateStr <= (ev.end_date ?? ev.start_date));
  };

  const year = cursor.getFullYear();
  const month = cursor.getMonth();
  const firstDay = new Date(year, month, 1);
  const startOffset = firstDay.getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  const cells: { date: Date | null; entries: DayEntry[]; dateStr: string }[] = [];
  for (let i = 0; i < startOffset; i++) cells.push({ date: null, entries: [], dateStr: "" });

  for (let d = 1; d <= daysInMonth; d++) {
    const date = new Date(year, month, d);
    const dateStr = date.toISOString().slice(0, 10);
    const dayCode = JS_DAY_TO_CODE[date.getDay()];
    const entries: DayEntry[] = [];

    for (const a of assignments) {
      if (a.status !== "activa") continue;
      if (!a.days_of_week.includes(dayCode)) continue;
      if (dateStr < a.start_date) continue;
      if (a.end_date && dateStr > a.end_date) continue;
      if (isBlockedByEvent(a.employee_id, dateStr)) continue;

      const emp = employeesMap.get(a.employee_id);
      const client = clientsMap.get(a.client_id);
      entries.push({
        employeeName: emp?.full_name ?? "—",
        clientName: client?.name ?? "—",
        serviceLabel: SPECIALTY_LABELS[a.service_type],
        shift:
          a.shift_start_time && a.shift_end_time
            ? `${a.shift_start_time.slice(0, 5)}-${a.shift_end_time.slice(0, 5)}`
            : "",
      });
    }

    cells.push({ date, entries, dateStr });
  }

  const monthLabel = cursor.toLocaleDateString("es-CO", { month: "long", year: "numeric" });

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <CalendarDays className="h-4 w-4 text-module" />
          <span className="text-sm font-medium capitalize text-foreground">{monthLabel}</span>
        </div>
        <div className="flex gap-1">
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8 border-module-border"
            onClick={() => setCursor(new Date(year, month - 1, 1))}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            size="icon"
            variant="outline"
            className="h-8 w-8 border-module-border"
            onClick={() => setCursor(new Date(year, month + 1, 1))}
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-1 text-center text-xs font-medium text-muted-foreground">
        {["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"].map((d) => (
          <div key={d} className="py-1">
            {d}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {cells.map((cell, idx) => {
          if (!cell.date) {
            return <div key={idx} className="aspect-square rounded-md" />;
          }
          const isToday = cell.dateStr === new Date().toISOString().slice(0, 10);
          return (
            <Popover key={idx}>
              <PopoverTrigger asChild>
                <button
                  className={`flex aspect-square w-full flex-col items-start justify-start rounded-md border p-1.5 text-left transition-colors hover:bg-module-soft ${
                    isToday ? "border-module bg-module-soft" : "border-module-border/60 bg-card"
                  }`}
                >
                  <span className="text-xs font-medium text-foreground">{cell.date.getDate()}</span>
                  {cell.entries.length > 0 && (
                    <Badge variant="secondary" className="mt-auto bg-module text-module-foreground">
                      {cell.entries.length}
                    </Badge>
                  )}
                </button>
              </PopoverTrigger>
              {cell.entries.length > 0 && (
                <PopoverContent className="w-72 border-module-border">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    {cell.date.toLocaleDateString("es-CO", { weekday: "long", day: "numeric", month: "long" })}
                  </p>
                  <div className="space-y-2">
                    {cell.entries.map((entry, i) => (
                      <div key={i} className="rounded-md bg-module-soft p-2 text-xs">
                        <p className="font-medium text-foreground">{entry.employeeName}</p>
                        <p className="text-muted-foreground">
                          {entry.clientName} · {entry.serviceLabel} {entry.shift && `· ${entry.shift}`}
                        </p>
                      </div>
                    ))}
                  </div>
                </PopoverContent>
              )}
            </Popover>
          );
        })}
      </div>
    </div>
  );
}
