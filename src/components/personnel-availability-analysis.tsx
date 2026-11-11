import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  Legend,
} from "recharts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { Loader2, Users, ShieldCheck, HeartPulse, DollarSign } from "lucide-react";

const MONTH_LABELS = Array.from({ length: 12 }, (_, i) =>
  new Date(2000, i, 1).toLocaleDateString("es-CO", { month: "short" })
);

/** Días calendario aproximados que cubren 15 días hábiles de vacaciones. */
const VACATION_WINDOW_DAYS = 21;
const SMLV_FALLBACK = 1423500; // SMLV 2025, sólo si no hay parámetro configurado.

interface EmpLite {
  hire_date: string | null;
  termination_date: string | null;
  status: string;
}

const parseDate = (s: string | null): Date | null =>
  s ? new Date(s + "T00:00:00") : null;

const monthStart = (year: number, m: number) => new Date(year, m, 1);
const monthEnd = (year: number, m: number) => new Date(year, m + 1, 0, 23, 59, 59, 999);

/** ¿El empleado estaba presente en el mes m del año? (ingresado y no retirado) */
function presentInMonth(e: EmpLite, year: number, m: number): boolean {
  const hire = parseDate(e.hire_date);
  if (!hire) return false;
  const term = parseDate(e.termination_date);
  return hire <= monthEnd(year, m) && (!term || term >= monthStart(year, m));
}

/** ¿Las vacaciones estimadas del empleado caen en el mes m? (aniversario + 15 hábiles) */
function vacationInMonth(e: EmpLite, year: number, m: number): boolean {
  const hire = parseDate(e.hire_date);
  if (!hire || hire.getFullYear() >= year) return false; // aún no cumple un año
  const anniv = new Date(year, hire.getMonth(), hire.getDate());
  const vacEnd = new Date(year, hire.getMonth(), hire.getDate() + VACATION_WINDOW_DAYS);
  return anniv <= monthEnd(year, m) && vacEnd >= monthStart(year, m);
}

const cop = (n: number) =>
  n.toLocaleString("es-CO", { style: "currency", currency: "COP", maximumFractionDigits: 0 });

/**
 * Análisis de personal disponible y flotante para el Balanced Scorecard:
 * - Empleados por mes según fecha de ingreso/retiro.
 * - Personal flotante necesario para cubrir vacaciones estimadas (aniversario de ingreso).
 * - Supervisores requeridos para visitar los puestos (clientes activos).
 * - Costo estimado al SMLV de la vigencia.
 */
export function PersonnelAvailabilityAnalysis() {
  const [year, setYear] = useState<number>(new Date().getFullYear());
  const [clientsPerSupervisor, setClientsPerSupervisor] = useState<number>(10);
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<EmpLite[]>([]);
  const [activeClients, setActiveClients] = useState(0);
  const [smlv, setSmlv] = useState<number>(SMLV_FALLBACK);
  const [smlvYear, setSmlvYear] = useState<number>(new Date().getFullYear());

  useEffect(() => {
    let active = true;
    const run = async () => {
      setLoading(true);
      const [empRes, clientRes, wageRes] = await Promise.all([
        supabase.from("employees").select("hire_date, termination_date, status"),
        supabase.from("clients").select("id").eq("status", "activo"),
        supabase.from("wage_rate_parameters").select("*").eq("status", "activo"),
      ]);
      if (!active) return;
      setEmployees((empRes.data ?? []) as EmpLite[]);
      setActiveClients(clientRes.data?.length ?? 0);

      const wageRows = (wageRes.data ?? []) as {
        code: string;
        value: number;
        vigencia_year: number;
      }[];
      const smlvRows = wageRows
        .filter((p) => /salario_minimo|smmlv/i.test(p.code))
        .sort((a, b) => b.vigencia_year - a.vigencia_year);
      const exact = smlvRows.find((p) => p.vigencia_year === year);
      const chosen = exact ?? smlvRows[0];
      if (chosen) {
        setSmlv(chosen.value);
        setSmlvYear(chosen.vigencia_year);
      } else {
        setSmlv(SMLV_FALLBACK);
        setSmlvYear(year);
      }
      setLoading(false);
    };
    run();
    return () => {
      active = false;
    };
  }, [year]);

  const employeesByMonth = useMemo(
    () =>
      Array.from({ length: 12 }, (_, m) =>
        employees.filter((e) => presentInMonth(e, year, m)).length
      ),
    [employees, year]
  );

  const flotanteByMonth = useMemo(
    () =>
      Array.from({ length: 12 }, (_, m) =>
        employees.filter((e) => vacationInMonth(e, year, m)).length
      ),
    [employees, year]
  );

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "activo").length,
    [employees]
  );

  const peakFlotante = useMemo(
    () => Math.max(0, ...flotanteByMonth),
    [flotanteByMonth]
  );
  const avgEmployees = useMemo(
    () => Math.round(employeesByMonth.reduce((a, b) => a + b, 0) / 12),
    [employeesByMonth]
  );

  const supervisorsNeeded = Math.max(0, Math.ceil(activeClients / Math.max(1, clientsPerSupervisor)));

  const flotanteMonthlyCost = peakFlotante * smlv;
  const flotanteAnnualCost = flotanteMonthlyCost * 12;
  const supervisorsMonthlyCost = supervisorsNeeded * smlv;
  const totalMonthlyEstimated = (peakFlotante + supervisorsNeeded) * smlv;

  const chartData = MONTH_LABELS.map((label, i) => ({
    label,
    empleados: employeesByMonth[i],
    flotante: flotanteByMonth[i],
  }));

  const yearOptions = Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 2 + i);

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Users className="h-4 w-4 text-primary" />
          Personal disponible y flotante estimado
        </CardTitle>
        <CardDescription>
          Empleados por mes, flotante para cubrir vacaciones (según fecha de ingreso),
          supervisores para los puestos y costo estimado al SMLV de la vigencia.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap items-end gap-3">
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Año / vigencia</label>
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
          <div className="space-y-1">
            <label className="text-xs text-muted-foreground">Clientes por supervisor</label>
            <Input
              type="number"
              min="1"
              value={String(clientsPerSupervisor)}
              onChange={(e) => setClientsPerSupervisor(Math.max(1, Number(e.target.value) || 1))}
              className="w-40"
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Kpi
            icon={<HeartPulse className="h-4 w-4 text-primary" />}
            label="Flotante requerido (pico mes)"
            value={String(peakFlotante)}
            sub={`Cubre vacaciones simultáneas`}
          />
          <Kpi
            icon={<ShieldCheck className="h-4 w-4 text-primary" />}
            label="Supervisores requeridos"
            value={String(supervisorsNeeded)}
            sub={`${activeClients} clientes activos · ${clientsPerSupervisor}/sup.`}
          />
          <Kpi
            icon={<DollarSign className="h-4 w-4 text-primary" />}
            label="Costo mensual flotante"
            value={cop(flotanteMonthlyCost)}
            sub={`${cop(smlv)}/empleado (SMLV)`}
          />
          <Kpi
            icon={<DollarSign className="h-4 w-4 text-primary" />}
            label="Costo mensual total estimado"
            value={cop(totalMonthlyEstimated)}
            sub="Flotante + supervisores"
          />
        </div>

        <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
          <span className="font-medium text-foreground">Supuestos:</span> empleados activos actuales{" "}
          <span className="font-medium text-foreground">{activeEmployees}</span> (promedio/año{" "}
          {avgEmployees}); SMLV vigencia {smlvYear} = <span className="font-medium text-foreground">{cop(smlv)}</span>
          {smlvYear !== year && " (vigencia más cercana disponible)"}; vacaciones estimadas como 15 días
          hábiles (~{VACATION_WINDOW_DAYS} calendario) alrededor del aniversario de ingreso de cada
          empleado; costo anual flotante estimado ={" "}
          <span className="font-medium text-foreground">{cop(flotanteAnnualCost)}</span>.
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-10">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <>
            <div>
              <p className="mb-2 text-sm font-medium text-foreground">
                Empleados por mes vs. flotante necesario — {year}
              </p>
              <ChartContainer
                config={{
                  empleados: { label: "Empleados", color: "hsl(var(--primary))" },
                  flotante: { label: "Flotante", color: "hsl(var(--warning))" },
                }}
                className="h-64 w-full"
              >
                <BarChart data={chartData} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} />
                  <Tooltip content={<ChartTooltipContent />} />
                  <Legend />
                  <Bar dataKey="empleados" fill="var(--color-empleados)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="flotante" fill="var(--color-flotante)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ChartContainer>
            </div>

            <div className="overflow-x-auto">
              <p className="mb-2 text-sm font-medium text-foreground">
                Detalle mensual — personal, vacaciones y costo flotante
              </p>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Mes</TableHead>
                    <TableHead className="text-center">Empleados</TableHead>
                    <TableHead className="text-center">En vacaciones</TableHead>
                    <TableHead className="text-center">Flotante requerido</TableHead>
                    <TableHead className="text-right">Costo flotante del mes</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {MONTH_LABELS.map((m, i) => (
                    <TableRow key={m}>
                      <TableCell className="font-medium">{m}</TableCell>
                      <TableCell className="text-center">{employeesByMonth[i]}</TableCell>
                      <TableCell className="text-center">{flotanteByMonth[i]}</TableCell>
                      <TableCell className="text-center font-semibold">
                        {flotanteByMonth[i]}
                      </TableCell>
                      <TableCell className="text-right text-sm">
                        {cop(flotanteByMonth[i] * smlv)}
                      </TableCell>
                    </TableRow>
                  ))}
                  <TableRow>
                    <TableCell className="font-semibold">Total / pico</TableCell>
                    <TableCell className="text-center font-semibold">{avgEmployees} (prom)</TableCell>
                    <TableCell className="text-center">—</TableCell>
                    <TableCell className="text-center font-semibold">{peakFlotante} (pico)</TableCell>
                    <TableCell className="text-right font-semibold">
                      {cop(flotanteAnnualCost)} (anual pico)
                    </TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Kpi({
  icon,
  label,
  value,
  sub,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <div className="rounded-lg border border-border p-4">
      <div className="mb-1 flex items-center gap-2">
        {icon}
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className="font-display text-xl font-semibold text-foreground">{value}</p>
      {sub && <p className="mt-0.5 text-[11px] text-muted-foreground">{sub}</p>}
    </div>
  );
}
