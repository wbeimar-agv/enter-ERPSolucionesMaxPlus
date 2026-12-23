import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  Tooltip,
} from "recharts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { Loader2, HeartPulse, CalendarClock, Download } from "lucide-react";
import { daysBetween, type Area, type Employee } from "@/lib/types";

type Domain = "incapacidad" | "permiso";
type GroupBy = "empleado" | "area";

const MONTH_LABELS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString("es-CO", { month: "short" })
);

interface IncidenceRecord {
  id: string;
  employeeId: string;
  typeId: string;
  typeName: string;
  startDate: string;
  days: number;
}

interface Props {
  defaultDomain?: Domain;
}

/**
 * Indicador + reporte de incapacidades y permisos: días por mes, por
 * empleado / área y por tipo. Sirve para validar ausentismo mes a mes.
 */
export function IncidenceAnalytics({ defaultDomain = "incapacidad" }: Props) {
  const [domain, setDomain] = useState<Domain>(defaultDomain);
  const [groupBy, setGroupBy] = useState<GroupBy>("empleado");
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [incapRecords, setIncapRecords] = useState<IncidenceRecord[]>([]);
  const [permisoRecords, setPermisoRecords] = useState<IncidenceRecord[]>([]);

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      const [empRes, areaRes, etRes, evRes, prRes, ptRes] = await Promise.all([
        supabase.from("employees").select("*").eq("status", "activo"),
        supabase.from("areas").select("*").order("name"),
        supabase.from("payroll_event_types").select("*"),
        supabase.from("payroll_events").select("*"),
        supabase.from("permission_requests").select("*"),
        supabase.from("permission_types").select("*"),
      ]);
      if (!active) return;
      setEmployees(empRes.data ?? []);
      setAreas(areaRes.data ?? []);

      const etMap = new Map((etRes.data ?? []).map((t) => [t.id, t]));
      const incap: IncidenceRecord[] = (evRes.data ?? [])
        .filter((e) => {
          const t = e.event_type_id ? etMap.get(e.event_type_id) : null;
          return t?.code === "incapacidad";
        })
        .map((e) => ({
          id: e.id,
          employeeId: e.employee_id,
          typeId: e.event_type_id ?? "incapacidad",
          typeName: e.event_type_id ? etMap.get(e.event_type_id)?.name ?? "Incapacidad" : "Incapacidad",
          startDate: e.start_date,
          days: e.end_date ? daysBetween(e.start_date, e.end_date) + 1 : 1,
        }));
      setIncapRecords(incap);

      const ptMap = new Map((ptRes.data ?? []).map((t) => [t.id, t]));
      const permis: IncidenceRecord[] = (prRes.data ?? []).map((p) => ({
        id: p.id,
        employeeId: p.employee_id,
        typeId: p.permission_type_id,
        typeName: ptMap.get(p.permission_type_id)?.name ?? "Permiso",
        startDate: p.start_date,
        days: p.end_date ? daysBetween(p.start_date, p.end_date) + 1 : 1,
      }));
      setPermisoRecords(permis);
      setLoading(false);
    };
    run();
    return () => {
      active = false;
    };
  }, []);

  const records = domain === "incapacidad" ? incapRecords : permisoRecords;

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const areasMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);

  const yearRecords = useMemo(
    () =>
      records
        // Solo empleados activos en el reporte de incidencias.
        .filter((r) => employeesMap.has(r.employeeId))
        .map((r) => {
          const d = new Date(r.startDate + "T00:00:00");
          return { ...r, year: d.getFullYear(), month: d.getMonth() };
        })
        .filter((r) => r.year === year),
    [records, year, employeesMap]
  );

  // Matrix: rows = entidad (empleado o área), cols = 12 meses, celda = días.
  const matrix = useMemo(() => {
    const rowsMap = new Map<
      string,
      { key: string; label: string; months: number[]; total: number; count: number }
    >();
    for (const r of yearRecords) {
      const emp = employeesMap.get(r.employeeId);
      let key: string;
      let label: string;
      if (groupBy === "empleado") {
        key = r.employeeId;
        label = emp?.full_name ?? "Empleado eliminado";
      } else {
        const areaId = emp?.area_id ?? "";
        key = areaId || "__sin_area__";
        label = areaId ? areasMap.get(areaId) ?? "Área" : "Sin área";
      }
      let row = rowsMap.get(key);
      if (!row) {
        row = { key, label, months: Array.from({ length: 12 }, () => 0), total: 0, count: 0 };
        rowsMap.set(key, row);
      }
      row.months[r.month] += r.days;
      row.total += r.days;
      row.count += 1;
    }
    return Array.from(rowsMap.values()).sort((a, b) => b.total - a.total);
  }, [yearRecords, groupBy, employeesMap, areasMap]);

  const monthTotals = useMemo(() => {
    const arr = Array.from({ length: 12 }, () => 0);
    for (const r of yearRecords) arr[r.month] += r.days;
    return arr;
  }, [yearRecords]);

  const totalDays = monthTotals.reduce((a, b) => a + b, 0);
  const totalRecords = yearRecords.length;

  const typeBreakdown = useMemo(() => {
    const m = new Map<string, { typeName: string; days: number; count: number }>();
    for (const r of yearRecords) {
      const cur = m.get(r.typeId) ?? { typeName: r.typeName, days: 0, count: 0 };
      cur.days += r.days;
      cur.count += 1;
      m.set(r.typeId, cur);
    }
    return Array.from(m.values()).sort((a, b) => b.days - a.days);
  }, [yearRecords]);

  const chartData = MONTH_LABELS.map((label, i) => ({ label, dias: monthTotals[i] }));

  const exportCsv = () => {
    const header = [
      groupBy === "empleado" ? "Empleado" : "Área",
      ...MONTH_LABELS,
      "Total días",
      "Registros",
    ];
    const rows = matrix.map((r) => [r.label, ...r.months, r.total, r.count]);
    const csv = [header, ...rows]
      .map((row) => row.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${domain === "incapacidad" ? "incapacidades" : "permisos"}-por-${groupBy}-${year}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const domainLabel = domain === "incapacidad" ? "incapacidades" : "permisos";
  const yearOptions = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 3 + i);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          {domain === "incapacidad" ? (
            <HeartPulse className="h-4 w-4 text-primary" />
          ) : (
            <CalendarClock className="h-4 w-4 text-primary" />
          )}
          Incapacidades y permisos — días por mes
        </CardTitle>
        <CardDescription>
          Días de {domainLabel} agrupados por mes, {groupBy === "empleado" ? "empleado" : "área"} y tipo,
          para validar ausentismo.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Incidencia</label>
            <Select value={domain} onValueChange={(v) => setDomain(v as Domain)}>
              <SelectTrigger className="w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="incapacidad">Incapacidades</SelectItem>
                <SelectItem value="permiso">Permisos</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Agrupar por</label>
            <Select value={groupBy} onValueChange={(v) => setGroupBy(v as GroupBy)}>
              <SelectTrigger className="w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="empleado">Empleado</SelectItem>
                <SelectItem value="area">Área</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Año</label>
            <Select value={String(year)} onValueChange={(v) => setYear(Number(v))}>
              <SelectTrigger className="w-28">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {yearOptions.map((y) => (
                  <SelectItem key={y} value={String(y)}>
                    {y}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={loading || matrix.length === 0}
          >
            <Download className="h-4 w-4" />
            Exportar CSV
          </Button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi label={`Días de ${domainLabel}`} value={totalDays} />
          <Kpi label={`${domainLabel} registradas`} value={totalRecords} />
          <Kpi
            label={groupBy === "empleado" ? "Empleados afectados" : "Áreas afectadas"}
            value={matrix.length}
          />
          <Kpi
            label="Promedio días/registro"
            value={totalRecords ? (totalDays / totalRecords).toFixed(1) : "0"}
          />
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : totalRecords === 0 ? (
          <p className="py-10 text-center text-sm text-muted-foreground">
            No hay {domainLabel} registradas en {year}.
          </p>
        ) : (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">
                Días de {domainLabel} por mes — {year}
              </p>
              <ChartContainer
                config={{ dias: { label: "Días", color: "hsl(var(--primary))" } }}
                className="h-56 w-full"
              >
                <BarChart data={chartData} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip content={<ChartTooltipContent />} />
                  <Bar dataKey="dias" fill="var(--color-dias)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>

            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium text-foreground">
                Días por {groupBy === "empleado" ? "empleado" : "área"} y mes
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead className="min-w-[160px]">
                      {groupBy === "empleado" ? "Empleado" : "Área"}
                    </TableHead>
                    {MONTH_LABELS.map((m) => (
                      <TableHead key={m} className="text-center text-xs">
                        {m}
                      </TableHead>
                    ))}
                    <TableHead className="text-center">Total</TableHead>
                    <TableHead className="text-center">Regs.</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {matrix.map((r) => (
                    <TableRow key={r.key}>
                      <TableCell className="font-medium">{r.label}</TableCell>
                      {r.months.map((v, i) => (
                        <TableCell key={i} className="text-center text-sm text-muted-foreground">
                          {v > 0 ? v : ""}
                        </TableCell>
                      ))}
                      <TableCell className="text-center font-semibold">{r.total}</TableCell>
                      <TableCell className="text-center text-sm">{r.count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>

            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium text-foreground">
                Desglose por tipo — {year}
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tipo</TableHead>
                    <TableHead className="text-center">Días</TableHead>
                    <TableHead className="text-center">Registros</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {typeBreakdown.map((t) => (
                    <TableRow key={t.typeName}>
                      <TableCell className="font-medium">{t.typeName}</TableCell>
                      <TableCell className="text-center font-semibold">{t.days}</TableCell>
                      <TableCell className="text-center">{t.count}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Kpi({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-lg border border-border p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="font-display text-2xl font-semibold text-foreground">{value}</p>
    </div>
  );
}
