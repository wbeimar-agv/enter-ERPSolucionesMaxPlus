import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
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
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import {
  buildConfigFromRow,
  buildPaymentFormatFile,
  getPaymentFormatConfig,
  type PaymentBankAccount,
  type PaymentFormatField,
  type PaymentResolveDeps,
} from "@/lib/payment-formats";
import { usePaymentFormats } from "@/hooks/use-payment-formats";
import { Loader2, Wallet, Download, Building } from "lucide-react";
import { type Employee, type PayrollRunLine, CAN_MANAGE_PAYROLL_RUNS } from "@/lib/types";

const NONE = "none";

interface PayrollRun {
  id: string;
  year: number;
  month: number;
  pay_period: string | null;
  status: string;
}

interface BankEntityWithCode {
  id: string;
  name: string;
  code: string | null;
}

interface DocumentTypeRow {
  id: string;
  code: string;
  name: string;
}

const MONTH_LABELS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

const ReportePagoBanco = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const { formats: paymentFormats } = usePaymentFormats();
  const [loading, setLoading] = useState(true);
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [lines, setLines] = useState<PayrollRunLine[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [bankEntities, setBankEntities] = useState<BankEntityWithCode[]>([]);
  const [documentTypes, setDocumentTypes] = useState<DocumentTypeRow[]>([]);
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentBankAccount[]>([]);
  const [exportingFormat, setExportingFormat] = useState<string | null>(null);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_PAYROLL_RUNS) && can(profile, "nomina", "reporte_pago_banco", "create");

  useEffect(() => {
    Promise.all([
      supabase.from("payroll_runs").select("id, year, month, pay_period, status").order("created_at", { ascending: false }),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("bank_entities").select("id, name, code").eq("status", "activo").order("name"),
      supabase.from("document_types").select("id, code, name").eq("status", "activo").order("code"),
      supabase
        .from("company_bank_accounts")
        .select("id, bank_name, account_type, account_number, payment_format_code, bank_entity_id, is_payment_account")
        .eq("is_payment_account", true)
        .order("bank_name"),
    ]).then(([runsRes, empRes, bankRes, docTypesRes, accountsRes]) => {
      setRuns((runsRes.data ?? []) as PayrollRun[]);
      setEmployees((empRes.data ?? []) as Employee[]);
      setBankEntities((bankRes.data ?? []) as BankEntityWithCode[]);
      setDocumentTypes((docTypesRes.data ?? []) as DocumentTypeRow[]);
      setPaymentAccounts((accountsRes.data ?? []) as PaymentBankAccount[]);
      setLoading(false);
    });
  }, []);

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
  const bankMap = useMemo(() => new Map(bankEntities.map((b) => [b.id, b])), [bankEntities]);
  const docTypeMap = useMemo(() => new Map(documentTypes.map((d) => [d.id, d])), [documentTypes]);
  const paymentAccountMap = useMemo(() => new Map(paymentAccounts.map((a) => [a.id, a])), [paymentAccounts]);
  const unassignedCount = useMemo(
    () =>
      lines.filter((l) => {
        const emp = employeesMap.get(l.employee_id);
        const accId = emp?.payment_bank_account_id;
        return !accId || !paymentAccountMap.has(accId);
      }).length,
    [lines, employeesMap, paymentAccountMap]
  );

  const handleExportExcel = () => {
    if (lines.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }
    const rows = lines.map((l) => {
      const emp = employeesMap.get(l.employee_id);
      const bank = emp?.bank_entity_id ? bankMap.get(emp.bank_entity_id) : null;
      return {
        empleado: emp?.full_name ?? "—",
        documento: emp?.document_id ?? "—",
        banco: bank?.name ?? "—",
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

  // Genera el archivo de un formato bancario según la parametrización de cada empleado:
  // agrupa las líneas por la cuenta bancaria asignada al empleado (cuyo formato coincide con
  // el formato solicitado) y genera un archivo por cuenta origen, usando los campos
  // parametrizados en `payment_format_fields`.
  const handleExportFormat = async (formatCode: string) => {
    if (lines.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }
    const row = paymentFormats.find((f) => f.code === formatCode);
    const config = row ? buildConfigFromRow(row) : getPaymentFormatConfig(formatCode);
    if (!config) {
      toast.error("Formato no configurado");
      return;
    }

    // Agrupa las líneas por la cuenta bancaria asignada al empleado cuyo formato coincide.
    const groups = new Map<string, { account: PaymentBankAccount; lines: PayrollRunLine[] }>();
    for (const line of lines) {
      const emp = employeesMap.get(line.employee_id);
      const accId = emp?.payment_bank_account_id;
      const acc = accId ? paymentAccountMap.get(accId) ?? null : null;
      if (!acc || acc.payment_format_code !== formatCode) continue;
      const g = groups.get(acc.id);
      if (g) g.lines.push(line);
      else groups.set(acc.id, { account: acc, lines: [line] });
    }

    if (groups.size === 0) {
      toast.error(`No hay empleados asignados al formato ${config.label}`, {
        description:
          "Asigna a cada empleado el banco por el que se genera el pago (en su hoja de vida → Banco para reporte pago/banco).",
      });
      return;
    }

    setExportingFormat(formatCode);
    try {
      const { data, error } = await supabase
        .from("payment_format_fields")
        .select("*")
        .eq("format_code", formatCode)
        .order("section")
        .order("field_order");
      if (error) throw error;
      const fields = (data ?? []) as PaymentFormatField[];
      if (fields.length === 0) {
        throw new Error("El formato no tiene campos parametrizados. Configúralos en Tablas maestras → Formatos de pago.");
      }

      const selectedRun = runs.find((r) => r.id === selectedRunId);
      const year = selectedRun?.year ?? new Date().getFullYear();
      const month = selectedRun?.month ?? new Date().getMonth() + 1;

      let fileCount = 0;
      let empCount = 0;
      for (const g of groups.values()) {
        const deps: PaymentResolveDeps = {
          companyProfile,
          bankAccount: g.account,
          bankEntities: bankMap,
          documentTypes: docTypeMap,
          year,
          month,
          payPeriod: selectedRun?.pay_period ?? null,
        };
        const { blob, fileName } = await buildPaymentFormatFile({
          config,
          fields,
          lines: g.lines,
          employeesMap,
          deps,
        });
        const url = URL.createObjectURL(blob);
        const link = document.createElement("a");
        link.href = url;
        link.download = fileName;
        link.click();
        URL.revokeObjectURL(url);
        fileCount++;
        empCount += g.lines.length;
      }

      toast.success(`${config.label} generado`, {
        description: `${fileCount} archivo(s) · ${empCount} empleado(s).`,
      });
    } catch (err) {
      toast.error("No se pudo generar el archivo", { description: String(err) });
    } finally {
      setExportingFormat(null);
    }
  };

  const totalNeto = lines.reduce((sum, l) => sum + l.net_total, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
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
        <InactiveEmployeesReportButton company={companyProfile} scopeLabel="pago-banco" />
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
                      {MONTH_LABELS[r.month - 1]} {r.year} {r.pay_period ? `— ${r.pay_period}` : ""} ({r.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {canManage && (
              <>
                <Button variant="outline" onClick={handleExportExcel} disabled={lines.length === 0}>
                  <Download className="h-4 w-4" />
                  Exportar Excel
                </Button>
                {paymentFormats.map((f) => (
                  <Button
                    key={f.id}
                    variant="default"
                    onClick={() => handleExportFormat(f.code)}
                    disabled={lines.length === 0 || exportingFormat !== null}
                  >
                    {exportingFormat === f.code ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Building className="h-4 w-4" />
                    )}
                    {f.label}
                  </Button>
                ))}
              </>
            )}
          </div>
          {canManage && lines.length > 0 && unassignedCount > 0 && (
            <p className="text-xs text-muted-foreground">
              {unassignedCount} empleado(s) sin banco asignado: no se incluyen en los archivos bancarios.
              Asígnales un banco en su hoja de vida (campo "Banco para reporte pago/banco").
            </p>
          )}
          {canManage && paymentAccounts.length === 0 && (
            <p className="text-xs text-muted-foreground">
              No hay cuentas marcadas como "Cuenta para pago". Configúralas en Mi empresa → Cuentas bancarias
              y asócialas a un formato para generar los archivos bancarios.
            </p>
          )}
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
                  <TableHead>Banco pago</TableHead>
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
                        {emp?.bank_entity_id ? bankMap.get(emp.bank_entity_id)?.name ?? "—" : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground capitalize">{emp?.bank_account_type ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{emp?.bank_account_number ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {(() => {
                          const acc = emp?.payment_bank_account_id
                            ? paymentAccountMap.get(emp.payment_bank_account_id) ?? null
                            : null;
                          const fmt = acc?.payment_format_code
                            ? paymentFormats.find((f) => f.code === acc.payment_format_code)
                            : null;
                          if (!acc) return <span className="text-destructive">Sin asignar</span>;
                          return `${acc.bank_name}${fmt ? ` · ${fmt.label}` : ""}`;
                        })()}
                      </TableCell>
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
