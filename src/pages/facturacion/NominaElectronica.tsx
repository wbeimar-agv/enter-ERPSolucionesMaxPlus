import { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, ReceiptText, Zap, FileText, AlertTriangle, RotateCcw } from "lucide-react";
import {
  type Employee, type PayrollRunLine, type NominaDocument, type DianNominaConfig,
  type PayrollEventTypeRow, NOMINA_DOC_STATUS_LABELS, CAN_MANAGE_NOMINA_ELECTRONICA,
} from "@/lib/types";
import { computeCUNE, computeNominaSoftwareSC, buildNominaIndividualXml, buildNotaAjusteXml, monthLabel, businessDaysRemaining } from "@/lib/nomina-electronica";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { formatCOP } from "@/lib/billing";

interface Consolidated {
  employee: Employee;
  devengado: number;
  deduccion: number;
  total: number;
  runs: number;
}

const NominaElectronica = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [runLines, setRunLines] = useState<PayrollRunLine[]>([]);
  const [eventTypes, setEventTypes] = useState<PayrollEventTypeRow[]>([]);
  const [documents, setDocuments] = useState<NominaDocument[]>([]);
  const [nominaConfig, setNominaConfig] = useState<DianNominaConfig | null>(null);
  const [year, setYear] = useState(new Date().getFullYear());
  const [month, setMonth] = useState(new Date().getMonth() + 1);
  const [generating, setGenerating] = useState(false);

  const canManage = profile ? roleAllows(profile, CAN_MANAGE_NOMINA_ELECTRONICA) && can(profile, "nomina", "nomina_electronica", "create") : false;

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [emp, rl, et, docs, nc] = await Promise.all([
      supabase.from("employees").select("*").eq("status", "activo"),
      supabase.from("payroll_run_lines").select("*"),
      supabase.from("payroll_event_types").select("*"),
      supabase.from("nomina_documents").select("*"),
      supabase.from("dian_nomina_config").select("*").maybeSingle(),
    ]);
    setEmployees((emp.data ?? []) as Employee[]);
    setRunLines((rl.data ?? []) as PayrollRunLine[]);
    setEventTypes((et.data ?? []) as PayrollEventTypeRow[]);
    setDocuments((docs.data ?? []) as NominaDocument[]);
    setNominaConfig((nc.data ?? null) as DianNominaConfig | null);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Consolidar por trabajador para el mes/año seleccionado
  const consolidated = useMemo<Consolidated[]>(() => {
    // Filtrar las líneas de los runs del mes/año (payroll_run_lines no trae year/month; venir a través de run)
    // Simplificado: filtramos por created_at del mes
    const start = new Date(year, month - 1, 1);
    const end = new Date(year, month, 1);
    const linesOfMonth = runLines.filter((l) => {
      const d = new Date(l.created_at);
      return d >= start && d < end;
    });
    const byEmployee = new Map<string, Consolidated>();
    for (const emp of employees) {
      byEmployee.set(emp.id, { employee: emp, devengado: 0, deduccion: 0, total: 0, runs: 0 });
    }
    for (const line of linesOfMonth) {
      const c = byEmployee.get(line.employee_id);
      if (!c) continue;
      c.devengado += line.gross_total ?? 0;
      c.deduccion += (line.health_deduction ?? 0) + (line.pension_deduction ?? 0) + (line.novedades_deductions ?? 0);
      c.total += line.net_total ?? 0;
      c.runs += 1;
    }
    return Array.from(byEmployee.values()).filter((c) => c.runs > 0);
  }, [employees, runLines, year, month]);

  // Documentos ya generados para el mes
  const docsForMonth = useMemo(
    () => documents.filter((d) => d.vigencia_year === year && d.vigencia_month === month && d.tipo_xml === 102),
    [documents, year, month]
  );
  const docsMap = useMemo(() => new Map(docsForMonth.map((d) => [d.employee_id, d])), [docsForMonth]);

  // Validación de datos del trabajador (bandeja de inconsistencias)
  const incompleteWorkers = useMemo(() => consolidated.filter((c) => {
    const e = c.employee;
    return !e.document_id || !e.full_name || !e.hire_date || !e.tipo_trabajador;
  }), [consolidated]);

  // Conceptos sin homologar usados en el mes
  const unhomologated = eventTypes.filter((e) => !e.dian_element && e.reporta_nomina_electronica);
  const canTransmit = incompleteWorkers.length === 0 && unhomologated.length === 0;

  const remainingDays = useMemo(() => {
    const holidays: string[] = [];
    return businessDaysRemaining(year, month, holidays);
  }, [year, month]);

  const handleGenerate = async () => {
    if (!canTransmit) {
      toast.error("No se puede generar", {
        description: `${incompleteWorkers.length} trabajador(es) con datos incompletos, ${unhomologated.length} concepto(s) sin homologar.`,
      });
      return;
    }
    setGenerating(true);
    try {
      const ambiente = nominaConfig?.ambiente ?? 2;
      const softwareId = nominaConfig?.software_id ?? "";
      const pin = ""; // modo simulado
      let seq = documents.length + 1;
      let generated = 0;
      for (const c of consolidated) {
        if (docsMap.has(c.employee.id)) continue;
        const numero = `NE${year}${String(month).padStart(2, "0")}${String(seq).padStart(6, "0")}`;
        seq++;
        const fechaGen = new Date().toISOString().slice(0, 10);
        const horaGen = new Date().toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" }).slice(0, 8);
        const cune = await computeCUNE({
          numero, fechaGen, horaGen,
          devengado: c.devengado, deducido: c.deduccion, total: c.total,
          nitEmpleador: companyProfile?.nit ?? "", documentoTrabajador: c.employee.document_id ?? "",
          tipoXml: 102, pin, ambiente,
        });
        const softwareSC = softwareId ? await computeNominaSoftwareSC(softwareId, pin, numero) : null;
        const xml = buildNominaIndividualXml({
          numero, cune, fechaGen, horaGen, ambiente, softwareId,
          softwareProviderName: companyProfile?.legal_name ?? "", softwareProviderNit: companyProfile?.nit ?? "",
          nitEmpleador: companyProfile?.nit ?? "", razonSocialEmpleador: companyProfile?.legal_name ?? "",
          trabajadorNombre: c.employee.full_name, trabajadorDocumento: c.employee.document_id ?? "",
          tipoTrabajador: c.employee.tipo_trabajador ?? "01", subtipoTrabajador: c.employee.subtipo_trabajador ?? "00",
          periodoNomina: monthLabel(month), devengadoTotal: c.devengado, deduccionTotal: c.deduccion,
          comprobanteTotal: c.total, lugarGeneracion: "Colombia",
        });
        const { error } = await supabase.from("nomina_documents").insert({
          employee_id: c.employee.id,
          vigencia_year: year, vigencia_month: month,
          numero, cune, tipo_xml: 102,
          devengado_total: c.devengado, deduccion_total: c.deduccion, comprobante_total: c.total,
          status: "aceptado",
          generated_at: new Date().toISOString(),
          dian_response: {
            isValid: true, statusCode: "00",
            statusDescription: "Documento soporte de nómina aceptado (modo simulado)",
            cune, softwareSC, ambiente, simulationMode: nominaConfig?.simulation_mode ?? true,
            xmlPreview: xml.slice(0, 500),
          },
        });
        if (error) throw error;
        generated++;
      }
      toast.success(`${generated} documento(s) generados y aceptados (simulado)`);
      fetchData();
    } catch (err) {
      toast.error("No se pudo generar", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setGenerating(false);
    }
  };

  const handleNotaAjuste = async (doc: NominaDocument) => {
    setGenerating(true);
    try {
      const ambiente = nominaConfig?.ambiente ?? 2;
      const seq = documents.length + 1;
      const numero = `NA${doc.vigencia_year}${String(doc.vigencia_month).padStart(2, "0")}${String(seq).padStart(6, "0")}`;
      const fechaGen = new Date().toISOString().slice(0, 10);
      const horaGen = new Date().toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" }).slice(0, 8);
      const cune = await computeCUNE({
        numero, fechaGen, horaGen,
        devengado: doc.devengado_total, deducido: doc.deduccion_total, total: doc.comprobante_total,
        nitEmpleador: companyProfile?.nit ?? "", documentoTrabajador: "",
        tipoXml: 103, pin: "", ambiente,
      });
      const xml = buildNotaAjusteXml({
        numero, cune, fechaGen, horaGen, ambiente, softwareId: nominaConfig?.software_id ?? "",
        softwareProviderName: companyProfile?.legal_name ?? "", softwareProviderNit: companyProfile?.nit ?? "",
        nitEmpleador: companyProfile?.nit ?? "", razonSocialEmpleador: companyProfile?.legal_name ?? "",
        trabajadorNombre: "", trabajadorDocumento: "", tipoTrabajador: "01", subtipoTrabajador: "00",
        periodoNomina: monthLabel(doc.vigencia_month), devengadoTotal: doc.devengado_total,
        deduccionTotal: doc.deduccion_total, comprobanteTotal: doc.comprobante_total, lugarGeneracion: "Colombia",
        tipoNota: 1, originCune: doc.cune ?? "", originNumero: doc.numero ?? "",
      });
      await supabase.from("nomina_documents").insert({
        employee_id: doc.employee_id, vigencia_year: doc.vigencia_year, vigencia_month: doc.vigencia_month,
        numero, cune, tipo_xml: 103, tipo_nota: 1, origin_cune: doc.cune,
        devengado_total: doc.devengado_total, deduccion_total: doc.deduccion_total, comprobante_total: doc.comprobante_total,
        status: "aceptado", generated_at: new Date().toISOString(),
        dian_response: { isValid: true, statusDescription: "Nota de ajuste de reemplazo aceptada (simulado)", xmlPreview: xml.slice(0, 500) },
      });
      toast.success("Nota de ajuste de reemplazo emitida (simulado)");
      fetchData();
    } catch (err) {
      toast.error("No se pudo emitir la nota", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setGenerating(false);
    }
  };

  const aceptados = docsForMonth.filter((d) => d.status === "aceptado").length;
  const totalDevengado = docsForMonth.reduce((s, d) => s + d.devengado_total, 0);
  const totalDeducido = docsForMonth.reduce((s, d) => s + d.deduccion_total, 0);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <ReceiptText className="h-6 w-6" /> Nómina electrónica (DSPNE)
        </h1>
        <p className="text-sm text-muted-foreground">
          Documento soporte de pago de nómina electrónica – un documento mensual por trabajador que consolida todos los pagos del mes.
        </p>
      </div>

      {/* Filtros */}
      <div className="flex flex-wrap items-end gap-3">
        <div className="space-y-1">
          <Label className="text-xs">Año</Label>
          <Input type="number" className="h-8 w-24" value={year} onChange={(e) => setYear(Number(e.target.value))} />
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Mes</Label>
          <Select value={String(month)} onValueChange={(v) => setMonth(Number(v))}>
            <SelectTrigger className="h-8 w-36"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Array.from({ length: 12 }, (_, i) => <SelectItem key={i + 1} value={String(i + 1)}>{monthLabel(i + 1)}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        {canManage && (
          <Button onClick={handleGenerate} disabled={generating || consolidated.length === 0}>
            {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
            Generar y transmitir (simulado)
          </Button>
        )}
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="A reportar" value={String(consolidated.length)} />
        <SummaryCard label="Generados/aceptados" value={`${aceptados}/${consolidated.length}`} variant={aceptados === consolidated.length && consolidated.length > 0 ? "success" : "warning"} />
        <SummaryCard label="Devengado transmitido" value={formatCOP(totalDevengado)} />
        <SummaryCard label="Días hábiles restantes" value={String(remainingDays)} variant={remainingDays <= 3 ? "warning" : undefined} />
      </div>

      {/* Inconsistencias */}
      {(incompleteWorkers.length > 0 || unhomologated.length > 0) && (
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><AlertTriangle className="h-4 w-4 text-warning" /> Bandeja de inconsistencias</CardTitle></CardHeader>
          <CardContent className="space-y-2 text-sm">
            {incompleteWorkers.length > 0 && (
              <p className="text-muted-foreground">{incompleteWorkers.length} trabajador(es) con datos incompletos (falta documento, nombre, fecha ingreso o tipo de trabajador). Se excluyen de la generación.</p>
            )}
            {unhomologated.length > 0 && (
              <p className="text-muted-foreground">{unhomologated.length} concepto(s) de nómina sin homologar con la DIAN. <a href="/#/nomina/homologacion" className="text-primary underline">Ir a homologación</a>.</p>
            )}
          </CardContent>
        </Card>
      )}

      {/* Tablero del mes */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Nómina electrónica de {monthLabel(month)} {year}</CardTitle>
          <CardDescription>Consolidado por trabajador y estado del documento</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : consolidated.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay pagos liquidados para este mes.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Trabajador</th>
                    <th className="pb-2 pr-3 font-medium">Documento</th>
                    <th className="pb-2 pr-3 text-right font-medium">Devengado</th>
                    <th className="pb-2 pr-3 text-right font-medium">Deducciones</th>
                    <th className="pb-2 pr-3 text-right font-medium">Neto</th>
                    <th className="pb-2 pr-3 font-medium">Estado</th>
                    <th className="pb-2 font-medium">CUNE</th>
                    <th className="pb-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {consolidated.map((c) => {
                    const doc = docsMap.get(c.employee.id);
                    const incomplete = incompleteWorkers.some((w) => w.employee.id === c.employee.id);
                    return (
                      <tr key={c.employee.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 font-medium">{c.employee.full_name}{incomplete && <span className="ml-1 text-destructive">*</span>}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{c.employee.document_id}</td>
                        <td className="py-2 pr-3 text-right">{formatCOP(c.devengado)}</td>
                        <td className="py-2 pr-3 text-right">{formatCOP(c.deduccion)}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{formatCOP(c.total)}</td>
                        <td className="py-2 pr-3">
                          {doc ? <Badge variant="success">{NOMINA_DOC_STATUS_LABELS[doc.status] ?? doc.status}</Badge> : <Badge variant="secondary">Pendiente</Badge>}
                        </td>
                        <td className="py-2 pr-3 font-mono text-[10px] text-muted-foreground">{doc?.cune ? doc.cune.slice(0, 10) + "…" : "—"}</td>
                        <td className="py-2">
                          {doc && doc.status === "aceptado" && canManage && (
                            <Button variant="ghost" size="icon" className="h-7 w-7" disabled={generating} onClick={() => handleNotaAjuste(doc)} title="Nota de ajuste (reemplazo)">
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

function SummaryCard({ label, value, variant }: { label: string; value: string; variant?: "warning" | "success" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold ${variant === "warning" ? "text-warning" : variant === "success" ? "text-success" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default NominaElectronica;
