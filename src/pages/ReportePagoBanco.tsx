import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { exportToExcel } from "@/lib/excel";
import { Loader2, Wallet, Download, FileDown } from "lucide-react";
import { type Employee, type PayrollRunLine, CAN_MANAGE_PAYROLL_RUNS } from "@/lib/types";

const NONE = "none";

interface PayrollRun {
  id: string;
  year: number;
  month: number;
  period_label: string | null;
  status: string;
}

const MONTH_LABELS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const ReportePagoBanco = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [lines, setLines] = useState<PayrollRunLine[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [bankEntities, setBankEntities] = useState<{ id: string; name: string }[]>([]);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_PAYROLL_RUNS) && can(profile, "nomina", "reporte_pago_banco", "create");

  useEffect(() => {
    Promise.all([
      supabase.from("payroll_runs").select("id, year, month, period_label, status").order("created_at", { ascending: false }),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("bank_entities").select("id, name").eq("status", "activo").order("name"),
    ]).then(([runsRes, empRes, bankRes]) => {
      setRuns((runsRes.data ?? []) as PayrollRun[]);
      setEmployees((empRes.data ?? []) as Employee[]);
      setBankEntities(bankRes.data ?? []);
      setLoading(false);
    });
  }, []);

  // Cargar líneas cuando se selecciona una liquidación.
  useEffect(() => {
    if (!selectedRunId) {
      setLines([]);
      return;
    }
    supabase
      .from("payroll_run_lines")
      .select("*")
      .eq("run_id", selectedRunId)
      .order("employee_id")
      .then(({ data, error }) => {
        if (error) {
          toast.error("No se pudieron cargar las líneas", { description: error.message });
          return;
        }
        setLines((data ?? []) as PayrollRunLine[]);
      });
  }, [selectedRunId]);

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const bankMap = useMemo(() => new Map(bankEntities.map((b) => [b.id, b.name])), [bankEntities]);

  const handleExportExcel = () => {
    if (lines.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }
    const rows = lines.map((l) => {
      const emp = employeesMap.get(l.employee_id);
      return {
        empleado: emp?.full_name ?? "—",
        documento: emp?.document_id ?? "—",
        banco: emp?.bank_entity_id ? bankMap.get(emp.bank_entity_id) ?? "—" : "—",
        tipo_cuenta: emp?.bank_account_type ?? "—",
        numero_cuenta: emp?.bank_account_number ?? "—",
        neto_pagar: l.net_total,
        salario_base: l.base_salary,
        dias_trabajados: l.worked_days ?? 0,
      };
    });
    exportToExcel(
      "Reporte pago/banco",
      [
        { header: "Empleado", key: "empleado", width: 28 },
        { header: "Documento", key: "documento", width: 16 },
        { header: "Banco", key: "banco", width: 20 },
        { header: "Tipo cuenta", key: "tipo_cuenta", width: 12 },
        { header: "Número cuenta", key: "numero_cuenta", width: 20 },
        { header: "Salario base", key: "salario_base", width: 16 },
        { header: "Días trabajados", key: "dias_trabajados", width: 14 },
        { header: "Neto a pagar", key: "neto_pagar", width: 16 },
      ],
      rows,
      "reporte-pago-banco",
      undefined
    );
    toast.success("Reporte de pago/banco exportado");
  };

  const totalNeto = lines.reduce((sum, l) => sum + l.net_total, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
          <Wallet className="h-4 w-4" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Reporte pago/banco</h1>
          <p className="text-sm text-muted-foreground">
            Reporte de pago de nómina por empleado con datos bancarios para consignación.
          </p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Seleccionar liquidación</CardTitle>
          <CardDescription>
            Elige una liquidación de nómina para generar el reporte de pago por banco.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[280px] flex-1 space-y-1.5">
              <label className="text-xs text-muted-foreground">Liquidación</label>
              <Select value={selectedRunId || NONE} onValueChange={(v) => setSelectedRunId(v === NONE ? "" : v)}>
                <SelectTrigger><SelectValue placeholder="Selecciona una liquidación" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin seleccionar</SelectItem>
                  {runs.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {MONTH_LABELS[r.month - 1]} {r.year} {r.period_label ? `— ${r.period_label}` : ""} ({r.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {canManage && (
              <Button variant="outline" onClick={handleExportExcel} disabled={lines.length === 0}>
                <Download className="h-4 w-4" />
                Exportar Excel
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : selectedRunId && lines.length === 0 ? (
        <p className="py-12 text-center text-sm text-muted-foreground">
          No hay líneas de nómina en esta liquidación.
        </p>
      ) : lines.length > 0 ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle className="text-base">Detalle de pago</CardTitle>
              <CardDescription>{lines.length} empleado(s) · Total: ${totalNeto.toLocaleString("es-CO")}</CardDescription>
            </div>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Banco</TableHead>
                  <TableHead>Tipo cuenta</TableHead>
                  <TableHead>Número cuenta</TableHead>
                  <TableHead className="text-right">Días trab.</TableHead>
                  <TableHead className="text-right">Neto a pagar</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {lines.map((l) => {
                  const emp = employeesMap.get(l.employee_id);
                  return (
                    <TableRow key={l.id}>
                      <TableCell className="font-medium">{emp?.full_name ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{emp?.document_id ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {emp?.bank_entity_id ? bankMap.get(emp.bank_entity_id) ?? "—" : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground capitalize">{emp?.bank_account_type ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{emp?.bank_account_number ?? "—"}</TableCell>
                      <TableCell className="text-right text-sm text-muted-foreground">{l.worked_days ?? 0}</TableCell>
                      <TableCell className="text-right font-medium">${l.net_total.toLocaleString("es-CO")}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
};

export default ReportePagoBanco;
