import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { Loader2 } from "lucide-react";
import { PAYROLL_TYPE_LABELS, type Client, type Employee, type PayrollEvent } from "@/lib/types";

const Reports = () => {
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<PayrollEvent[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [assignmentCounts, setAssignmentCounts] = useState<Record<string, number>>({});

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [eventsRes, employeesRes, clientsRes, assignmentsRes] = await Promise.all([
        supabase.from("payroll_events").select("*").eq("status", "aprobada"),
        supabase.from("employees").select("*"),
        supabase.from("clients").select("*"),
        supabase.from("assignments").select("client_id").eq("status", "activa"),
      ]);
      setEvents(eventsRes.data ?? []);
      setEmployees(employeesRes.data ?? []);
      setClients(clientsRes.data ?? []);
      const counts: Record<string, number> = {};
      for (const a of assignmentsRes.data ?? []) {
        counts[a.client_id] = (counts[a.client_id] ?? 0) + 1;
      }
      setAssignmentCounts(counts);
      setLoading(false);
    };
    load();
  }, []);

  const byType = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of events) {
      counts[e.type] = (counts[e.type] ?? 0) + 1;
    }
    return Object.entries(counts).map(([type, count]) => ({
      type: PAYROLL_TYPE_LABELS[type as PayrollEvent["type"]],
      count,
    }));
  }, [events]);

  const byClient = useMemo(
    () =>
      clients
        .map((c) => ({ client: c, count: assignmentCounts[c.id] ?? 0 }))
        .sort((a, b) => b.count - a.count)
        .filter((c) => c.count > 0),
    [clients, assignmentCounts]
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Reportes</h1>
        <p className="text-sm text-muted-foreground">
          Indicadores de ausentismo aprobado y distribución de personal por cliente.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Novedades aprobadas por tipo</CardTitle>
            <CardDescription>Total de {events.length} novedades aprobadas históricamente</CardDescription>
          </CardHeader>
          <CardContent>
            {byType.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Aún no hay novedades aprobadas.</p>
            ) : (
              <ChartContainer
                config={{ count: { label: "Novedades", color: "hsl(var(--primary))" } }}
                className="h-72 w-full"
              >
                <BarChart data={byType} layout="vertical" margin={{ left: 16 }}>
                  <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="type" width={140} tick={{ fontSize: 12 }} />
                  <Tooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                </BarChart>
              </ChartContainer>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Personal activo por cliente</CardTitle>
            <CardDescription>Empleados con asignación vigente por cliente</CardDescription>
          </CardHeader>
          <CardContent>
            {byClient.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">No hay asignaciones activas.</p>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Cliente</TableHead>
                    <TableHead className="text-right">Empleados asignados</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {byClient.map(({ client, count }) => (
                    <TableRow key={client.id}>
                      <TableCell className="font-medium">{client.name}</TableCell>
                      <TableCell className="text-right">{count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumen de plantilla</CardTitle>
          <CardDescription>Empleados registrados en el sistema</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Total empleados</p>
              <p className="font-display text-2xl font-semibold">{employees.length}</p>
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Activos</p>
              <p className="font-display text-2xl font-semibold">
                {employees.filter((e) => e.status === "activo").length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Inactivos</p>
              <p className="font-display text-2xl font-semibold">
                {employees.filter((e) => e.status === "inactivo").length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Clientes activos</p>
              <p className="font-display text-2xl font-semibold">
                {clients.filter((c) => c.status === "activo").length}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default Reports;
