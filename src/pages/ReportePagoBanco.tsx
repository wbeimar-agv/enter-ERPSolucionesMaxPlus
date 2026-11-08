import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import ExcelJS from "exceljs";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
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
import { Loader2, Wallet, Download, FileDown, Building } from "lucide-react";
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
  const [loading, setLoading] = useState(true);
  const [runs, setRuns] = useState<PayrollRun[]>([]);
  const [selectedRunId, setSelectedRunId] = useState("");
  const [lines, setLines] = useState<PayrollRunLine[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [bankEntities, setBankEntities] = useState<BankEntityWithCode[]>([]);
  const [documentTypes, setDocumentTypes] = useState<DocumentTypeRow[]>([]);
  const [exportingBancolombia, setExportingBancolombia] = useState(false);
  const [exportingAvVillas, setExportingAvVillas] = useState(false);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_PAYROLL_RUNS) && can(profile, "nomina", "reporte_pago_banco", "create");

  useEffect(() => {
    Promise.all([
      supabase.from("payroll_runs").select("id, year, month, pay_period, status").order("created_at", { ascending: false }),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("bank_entities").select("id, name, code").eq("status", "activo").order("name"),
      supabase.from("document_types").select("id, code, name").eq("status", "activo").order("code"),
    ]).then(([runsRes, empRes, bankRes, docTypesRes]) => {
      setRuns((runsRes.data ?? []) as PayrollRun[]);
      setEmployees((empRes.data ?? []) as Employee[]);
      setBankEntities((bankRes.data ?? []) as BankEntityWithCode[]);
      setDocumentTypes((docTypesRes.data ?? []) as DocumentTypeRow[]);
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

  // Exporta el archivo con la estructura del formato ACH de Bancolombia.
  // Estructura: fila 3 = header del pagador, fila 4 = datos del pagador,
  // fila 5 = header de beneficiarios, filas 6+ = un beneficiario por fila.
  const handleExportBancolombia = async () => {
    if (lines.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }
    setExportingBancolombia(true);
    try {
      const selectedRun = runs.find((r) => r.id === selectedRunId);
      const year = selectedRun?.year ?? new Date().getFullYear();
      const month = selectedRun?.month ?? new Date().getMonth() + 1;
      const periodLabel = selectedRun?.pay_period ?? "";
      // Descripción del pago: NOM + MMDD (mes/día de aplicación).
      const monthStr = String(month).padStart(2, "0");
      const descPago = `NOM${monthStr}${periodLabel.includes("Primera") ? "01" : periodLabel.includes("Segunda") ? "15" : "00"}`;
      const fechaApp = `${year}${monthStr}${periodLabel.includes("Primera") ? "15" : periodLabel.includes("Segunda") ? String(new Date(year, month, 0).getDate()).padStart(2, "0") : "01"}`;

      const companyNIT = (companyProfile?.nit ?? "").replace(/\D/g, "");
      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Personal en Misión";
      const sheet = workbook.addWorksheet("FORMATOPAB");

      // Fila 1: vacía (título opcional).
      sheet.getCell("A1").value = "FORMATO PAGO ACH BANCOLOMBIA";

      // Fila 3: Header del pagador.
      const headerRow = sheet.getRow(3);
      headerRow.values = [
        "NIT PAGADOR",
        "TIPO DE PAGO",
        "APLICACIÓN",
        "SECUENCIA DE ENVÍO",
        "NRO CUENTA A DEBITAR",
        "TIPO DE CUENTA A DEBITAR",
        "DESCRIPCIÓN DEL PAGO",
      ];
      headerRow.font = { bold: true };

      // Fila 4: Datos del pagador (valores fijos de la empresa).
      const pagadorRow = sheet.getRow(4);
      pagadorRow.values = [
        companyNIT,           // NIT Pagador
        "225",                // Tipo de pago (ACH)
        "I",                  // Aplicación (Inmediata)
        "A1",                 // Secuencia de envío
        companyProfile?.address ?? "", // Nro cuenta a debitar (parametrizable)
        "S",                  // Tipo cuenta a debitar (S = Ahorros)
        descPago,             // Descripción del pago
      ];

      // Fila 5: Header de beneficiarios.
      const benHeaderRow = sheet.getRow(5);
      benHeaderRow.values = [
        "Tipo Documento Beneficiario",
        "Nit Beneficiario cedula o documento",
        "Nombre Beneficiario",
        "Tipo Transaccion",
        "Código Banco",
        "No Cuenta Beneficiario",
        "Email",
        "Documento Autorizado",
        "Referencia",
        "Celular Beneficiario",
        "ValorTransaccion",
        "Fecha de aplicación",
      ];
      benHeaderRow.font = { bold: true };

      // Filas 6+: Un beneficiario por cada línea de nómina.
      let rowIdx = 6;
      for (const l of lines) {
        const emp = employeesMap.get(l.employee_id);
        if (!emp) continue;
        const bank = emp.bank_entity_id ? bankMap.get(emp.bank_entity_id) : null;
        const docType = emp.document_type_id ? docTypeMap.get(emp.document_type_id) : null;
        // Tipo de documento: código del tipo (1=CC, 2=CE, 3=NIT, 4=TI, 5=Pasaporte).
        const tipoDoc = docType?.code ?? "1";
        // Tipo de transacción: 37 = pago a tercero (ACH).
        const tipoTrans = "37";
        // Código del banco: del bank_entities.code (ACH).
        const codBanco = bank?.code ?? "";
        // Tipo de cuenta: S=Ahorros, D=Corriente.
        const tipoCuenta = emp.bank_account_type === "corriente" ? "D" : "S";

        const row = sheet.getRow(rowIdx);
        row.values = [
          tipoDoc,
          emp.document_id ?? "",
          emp.full_name ?? "",
          tipoTrans,
          codBanco,
          emp.bank_account_number ?? "",
          emp.email ?? "",
          "",
          descPago,
          emp.phone ?? "",
          l.net_total,
          fechaApp,
        ];
        // Formato numérico para el valor.
        row.getCell(11).numFmt = "#,##0.00";
        rowIdx++;
      }

      // Ajustar anchos de columna.
      sheet.columns.forEach((col) => {
        col.width = 22;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `bancolombia-ACH-${monthStr}-${year}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);

      toast.success("Archivo Bancolombia generado");
    } catch (err) {
      toast.error("No se pudo generar el archivo", { description: String(err) });
    } finally {
      setExportingBancolombia(false);
    }
  };

  // Exporta el archivo con la estructura del formato ACH de AV Villas.
  // Estructura: filas 1-7 = info del pagador, fila 8 = header de beneficiarios,
  // filas 9+ = un beneficiario por fila.
  const handleExportAvVillas = async () => {
    if (lines.length === 0) {
      toast.error("No hay datos para exportar");
      return;
    }
    setExportingAvVillas(true);
    try {
      const selectedRun = runs.find((r) => r.id === selectedRunId);
      const year = selectedRun?.year ?? new Date().getFullYear();
      const month = selectedRun?.month ?? new Date().getMonth() + 1;
      const periodLabel = selectedRun?.pay_period ?? "";
      const monthStr = String(month).padStart(2, "0");
      const dayStr = periodLabel.includes("Primera") ? "15" : periodLabel.includes("Segunda") ? String(new Date(year, month, 0).getDate()).padStart(2, "0") : "01";
      const fechaApp = `${year}${monthStr}${dayStr}`;
      const companyNIT = (companyProfile?.nit ?? "").replace(/\D/g, "");

      const workbook = new ExcelJS.Workbook();
      workbook.creator = "Personal en Misión";
      const sheet = workbook.addWorksheet("PAGOS");

      // Filas 1-7: Información del pagador (estructura AV Villas).
      sheet.getCell("A1").value = "FORMATO PAGO ACH AV VILLAS";
      sheet.getCell("A3").value = "NIT Pagador:";
      sheet.getCell("B3").value = companyNIT;
      sheet.getCell("A4").value = "Tipo de Pago:";
      sheet.getCell("B4").value = "ACH";
      sheet.getCell("A5").value = "Fecha de Aplicación:";
      sheet.getCell("B5").value = fechaApp;
      sheet.getCell("A6").value = "Cuenta a Debitar:";
      sheet.getCell("B6").value = companyProfile?.address ?? "";
      sheet.getCell("A7").value = "Total a Pagar:";
      const totalPagar = lines.reduce((sum, l) => sum + l.net_total, 0);
      sheet.getCell("B7").value = totalPagar;
      sheet.getCell("B7").numFmt = "#,##0.00";

      // Fila 8: Header de beneficiarios (estructura AV Villas).
      const headerRow = sheet.getRow(8);
      headerRow.values = [
        "Tipo Documento",
        "Número Documento",
        "Nombre Beneficiario",
        "Código Banco",
        "Tipo Cuenta",
        "Número Cuenta",
        "Valor a Pagar",
        "Concepto",
        "Email",
        "Teléfono",
        "Fecha Aplicación",
      ];
      headerRow.font = { bold: true };
      headerRow.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1B4332" } };
      headerRow.font = { bold: true, color: { argb: "FFFFFFFF" } };

      // Filas 9+: Un beneficiario por cada línea de nómina.
      let rowIdx = 9;
      for (const l of lines) {
        const emp = employeesMap.get(l.employee_id);
        if (!emp) continue;
        const bank = emp.bank_entity_id ? bankMap.get(emp.bank_entity_id) : null;
        const docType = emp.document_type_id ? docTypeMap.get(emp.document_type_id) : null;
        const tipoDoc = docType?.code ?? "1";
        const codBanco = bank?.code ?? "";
        const tipoCuenta = emp.bank_account_type === "corriente" ? "D" : "S";

        const row = sheet.getRow(rowIdx);
        row.values = [
          tipoDoc,
          emp.document_id ?? "",
          emp.full_name ?? "",
          codBanco,
          tipoCuenta,
          emp.bank_account_number ?? "",
          l.net_total,
          `NOMINA ${monthStr}/${year}`,
          emp.email ?? "",
          emp.phone ?? "",
          fechaApp,
        ];
        row.getCell(7).numFmt = "#,##0.00";
        rowIdx++;
      }

      // Ajustar anchos de columna.
      sheet.columns.forEach((col, i) => {
        col.width = [12, 18, 30, 12, 10, 20, 16, 22, 25, 15, 14][i] ?? 18;
      });

      const buffer = await workbook.xlsx.writeBuffer();
      const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `av-villas-ACH-${monthStr}-${year}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);

      toast.success("Archivo AV Villas generado");
    } catch (err) {
      toast.error("No se pudo generar el archivo", { description: String(err) });
    } finally {
      setExportingAvVillas(false);
    }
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
                <Button variant="default" onClick={handleExportBancolombia} disabled={lines.length === 0 || exportingBancolombia}>
                  {exportingBancolombia ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Building className="h-4 w-4" />
                  )}
                  Bancolombia (ACH)
                </Button>
                <Button variant="default" onClick={handleExportAvVillas} disabled={lines.length === 0 || exportingAvVillas}>
                  {exportingAvVillas ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Building className="h-4 w-4" />
                  )}
                  AV Villas (ACH)
                </Button>
              </>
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
                        {emp?.bank_entity_id ? bankMap.get(emp.bank_entity_id)?.name ?? "—" : "—"}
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
