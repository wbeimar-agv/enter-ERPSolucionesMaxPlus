import { useMemo, useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { PAYROLL_EVENT_LABELS } from "@/lib/gerencial-types";
import type { PayrollEvent, Employee, Client, Assignment } from "@/lib/types";

interface TopByTypeProps {
  events: PayrollEvent[];
  employees: Employee[];
  clients: Client[];
  assignments: Assignment[];
  employeeFilter: Set<string> | null;
  emptyLabel?: string;
}

export default function TopByType({ events, employees, clients, assignments, employeeFilter, emptyLabel = "Sin datos suficientes" }: TopByTypeProps) {
  const types = Object.keys(PAYROLL_EVENT_LABELS);
  const [selectedType, setSelectedType] = useState(types[0]);

  const rows = useMemo(() => {
    const empName = (id: string) => {
      const e = employees.find((x) => x.id === id);
      return e ? `${e.first_name} ${e.last_name}`.trim() : id.slice(0, 8);
    };
    const clientOf = (empId: string) => {
      const a = assignments.find((x) => x.employee_id === empId && x.status === "activa");
      if (!a) return "—";
      return clients.find((c) => c.id === a.client_id)?.name ?? "—";
    };
    const supervisorOf = (empId: string) => {
      const a = assignments.find((x) => x.employee_id === empId && x.status === "activa");
      return a?.created_by ? a.created_by.slice(0, 8) : "—";
    };

    const counts = new Map<string, number>();
    for (const p of events) {
      if (p.event_type !== selectedType) continue;
      if (employeeFilter && !employeeFilter.has(p.employee_id)) continue;
      counts.set(p.employee_id, (counts.get(p.employee_id) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([id, value]) => ({
        empleado: empName(id),
        cliente: clientOf(id),
        supervisor: supervisorOf(id),
        count: value,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);
  }, [events, employees, clients, assignments, employeeFilter, selectedType]);

  const total = rows.reduce((s, r) => s + r.count, 0);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <CardTitle className="text-base">Top 10 empleados con más novedades</CardTitle>
            <CardDescription>Por tipo de novedad seleccionado · {total} registros</CardDescription>
          </div>
          <Select value={selectedType} onValueChange={setSelectedType}>
            <SelectTrigger className="w-56"><SelectValue /></SelectTrigger>
            <SelectContent>
              {types.map((t) => (
                <SelectItem key={t} value={t}>{PAYROLL_EVENT_LABELS[t]}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardHeader>
      <CardContent>
        {rows.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">{emptyLabel}</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-10">#</TableHead>
                <TableHead>Empleado</TableHead>
                <TableHead>Cliente</TableHead>
                <TableHead>Supervisor</TableHead>
                <TableHead className="text-right">Novedades</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((r, i) => (
                <TableRow key={i}>
                  <TableCell className="text-muted-foreground">{i + 1}</TableCell>
                  <TableCell className="font-medium">{r.empleado}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.cliente}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{r.supervisor}</TableCell>
                  <TableCell className="text-right"><Badge variant="secondary">{r.count}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
