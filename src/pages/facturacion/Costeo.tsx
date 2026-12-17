import { useEffect, useState, useCallback } from "react";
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
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, Pencil, Trash2, Calculator, Save, Check } from "lucide-react";
import {
  type JobPosition, type CostingConcept, type CostingSheet, type ArlRisk, type CostCenter,
  type Area, CAN_MANAGE_COSTEO,
} from "@/lib/types";
import { computeCostingWithSurcharges, computeCostingSheet, type CostingConceptInput, formatCOP } from "@/lib/billing";

type Tab = "cargos" | "conceptos" | "hoja";

const Costeo = () => {
  const { profile } = useAuth();
  const [tab, setTab] = useState<Tab>("cargos");
  const [loading, setLoading] = useState(true);
  const [cargos, setCargos] = useState<JobPosition[]>([]);
  const [concepts, setConcepts] = useState<CostingConcept[]>([]);
  const [arlRisks, setArlRisks] = useState<ArlRisk[]>([]);
  const [costCenters, setCostCenters] = useState<CostCenter[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [sheets, setSheets] = useState<CostingSheet[]>([]);

  const canManage = profile ? roleAllows(profile, CAN_MANAGE_COSTEO) && can(profile, "costeo", "hoja_costeo", "update") : false;

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [jp, cc, ar, ctr, ar2, sh] = await Promise.all([
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("costing_concepts").select("*").order("name"),
      supabase.from("arl_risks").select("*").order("nivel"),
      supabase.from("cost_centers").select("*").order("name"),
      supabase.from("areas").select("*").order("name"),
      supabase.from("costing_sheets").select("*").order("vigencia_year", { ascending: false }),
    ]);
    setCargos((jp.data ?? []) as JobPosition[]);
    setConcepts((cc.data ?? []) as CostingConcept[]);
    setArlRisks((ar.data ?? []) as ArlRisk[]);
    setCostCenters((ctr.data ?? []) as CostCenter[]);
    setAreas((ar2.data ?? []) as Area[]);
    setSheets((sh.data ?? []) as CostingSheet[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const tabs: { key: Tab; label: string }[] = [
    { key: "cargos", label: "Cargos" },
    { key: "conceptos", label: "Conceptos de costeo" },
    { key: "hoja", label: "Hoja de costeo" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <Calculator className="h-6 w-6" /> Costeo por cargo
        </h1>
        <p className="text-sm text-muted-foreground">
          Calcula el costo de cada cargo (salario + seguridad social + parafiscales + prestaciones) para alimentar el valor costo de los conceptos de facturación.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button key={t.key} variant={tab === t.key ? "default" : "outline"} size="sm" onClick={() => setTab(t.key)}>
            {t.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
      ) : tab === "cargos" ? (
        <CargosTab cargos={cargos} arlRisks={arlRisks} costCenters={costCenters} areas={areas} canManage={canManage} onSaved={fetchData} />
      ) : tab === "conceptos" ? (
        <ConceptosTab concepts={concepts} canManage={canManage} onSaved={fetchData} />
      ) : (
        <HojaTab cargos={cargos} concepts={concepts} sheets={sheets} canManage={canManage} onSaved={fetchData} />
      )}
    </div>
  );
};

// ---------------- Cargos ----------------
function CargosTab({ cargos, arlRisks, costCenters, areas, canManage, onSaved }: {
  cargos: JobPosition[]; arlRisks: ArlRisk[]; costCenters: CostCenter[]; areas: Area[];
  canManage: boolean; onSaved: () => void;
}) {
  const [editing, setEditing] = useState<JobPosition | null>(null);
  const [open, setOpen] = useState(false);
  const arlMap = new Map(arlRisks.map((a) => [a.id, `${a.clase ?? a.nivel ?? ""}`]));
  const ccMap = new Map(costCenters.map((c) => [c.id, c.name]));

  const save = async (form: Record<string, string>, cargo: JobPosition | null) => {
    const payload = {
      nivel: form.nivel || null,
      cost_center_id: form.cost_center_id || null,
      base_salary: Number(form.base_salary) || 0,
      tipo_salario: form.tipo_salario || "ordinario",
      arl_risk_id: form.arl_risk_id || null,
      jornada_semanal: Number(form.jornada_semanal) || 48,
      aplica_auxilio_transporte: form.aplica_auxilio === "true",
    };
    const { error } = cargo
      ? await supabase.from("job_positions").update(payload).eq("id", cargo.id)
      : null;
    if (error) toast.error("No se pudo guardar", { description: error.message });
    else { toast.success("Cargo actualizado"); onSaved(); setOpen(false); }
  };

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Cargos</CardTitle><CardDescription>Configura salario base, tipo de salario, riesgo ARL, jornada y centro de costo.</CardDescription></CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="pb-2 pr-3 font-medium">Cargo</th>
              <th className="pb-2 pr-3 font-medium">Área</th>
              <th className="pb-2 pr-3 text-right font-medium">Salario base</th>
              <th className="pb-2 pr-3 font-medium">Tipo</th>
              <th className="pb-2 pr-3 font-medium">Riesgo</th>
              <th className="pb-2 pr-3 text-right font-medium">Jornada</th>
              <th className="pb-2 pr-3 font-medium">C. costo</th>
              <th className="pb-2"></th>
            </tr></thead>
            <tbody>
              {cargos.map((c) => (
                <tr key={c.id} className="border-b border-border/60">
                  <td className="py-2 pr-3 font-medium">{c.name}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{areas.find((a) => a.id === c.area_id)?.name ?? "—"}</td>
                  <td className="py-2 pr-3 text-right">{formatCOP(c.base_salary ?? 0)}</td>
                  <td className="py-2 pr-3">{c.tipo_salario === "integral" ? "Integral" : "Ordinario"}</td>
                  <td className="py-2 pr-3">{arlMap.get(c.arl_risk_id ?? "") ?? "—"}</td>
                  <td className="py-2 pr-3 text-right">{c.jornada_semanal ?? 48}h</td>
                  <td className="py-2 pr-3 text-muted-foreground">{ccMap.get(c.cost_center_id ?? "") ?? "—"}</td>
                  <td className="py-2">{canManage && <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setEditing(c); setOpen(true); }}><Pencil className="h-3.5 w-3.5" /></Button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
      {open && <CargoDialog cargo={editing} arlRisks={arlRisks} costCenters={costCenters} onOpenChange={setOpen} onSave={save} />}
    </Card>
  );
}

function CargoDialog({ cargo, arlRisks, costCenters, onOpenChange, onSave }: {
  cargo: JobPosition | null; arlRisks: ArlRisk[]; costCenters: CostCenter[];
  onOpenChange: (v: boolean) => void; onSave: (form: Record<string, string>, cargo: JobPosition | null) => void;
}) {
  const [form, setForm] = useState({
    nivel: cargo?.nivel ?? "",
    cost_center_id: cargo?.cost_center_id ?? "",
    base_salary: String(cargo?.base_salary ?? 0),
    tipo_salario: cargo?.tipo_salario ?? "ordinario",
    arl_risk_id: cargo?.arl_risk_id ?? "",
    jornada_semanal: String(cargo?.jornada_semanal ?? 48),
    aplica_auxilio: String(cargo?.aplica_auxilio_transporte ?? true),
  });
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Configurar costeo de cargo</DialogTitle><DialogDescription>{cargo?.name}</DialogDescription></DialogHeader>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2"><Label>Salario base (COP)</Label><Input type="number" value={form.base_salary} onChange={(e) => setForm({ ...form, base_salary: e.target.value })} /></div>
          <div className="space-y-2"><Label>Tipo de salario</Label>
            <Select value={form.tipo_salario} onValueChange={(v) => setForm({ ...form, tipo_salario: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="ordinario">Ordinario</SelectItem><SelectItem value="integral">Integral</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Riesgo ARL</Label>
            <Select value={form.arl_risk_id || "none"} onValueChange={(v) => setForm({ ...form, arl_risk_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent><SelectItem value="none">Sin definir</SelectItem>{arlRisks.map((r) => <SelectItem key={r.id} value={r.id}>Clase {r.clase ?? r.nivel}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Jornada semanal (h)</Label><Input type="number" value={form.jornada_semanal} onChange={(e) => setForm({ ...form, jornada_semanal: e.target.value })} /></div>
          <div className="space-y-2"><Label>Centro de costo</Label>
            <Select value={form.cost_center_id || "none"} onValueChange={(v) => setForm({ ...form, cost_center_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent><SelectItem value="none">Sin definir</SelectItem>{costCenters.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="space-y-2"><Label>Nivel</Label><Input value={form.nivel} onChange={(e) => setForm({ ...form, nivel: e.target.value })} /></div>
          <div className="space-y-2"><Label>Auxilio transporte</Label>
            <Select value={form.aplica_auxilio} onValueChange={(v) => setForm({ ...form, aplica_auxilio: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="true">Sí aplica</SelectItem><SelectItem value="false">No aplica</SelectItem></SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={() => onSave(form, cargo)}><Save className="h-4 w-4" />Guardar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Conceptos de costeo ----------------
function ConceptosTab({ concepts, canManage, onSaved }: { concepts: CostingConcept[]; canManage: boolean; onSaved: () => void }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ code: "", name: "", concept_type: "salarial", calc_method: "porcentaje_salario", calc_value: "0", base_for_prestaciones: "false", base_for_ss: "false", cuenta_contable: "" });

  const add = async () => {
    if (!form.code.trim() || !form.name.trim()) { toast.error("Código y nombre obligatorios"); return; }
    const { error } = await supabase.from("costing_concepts").insert({
      code: form.code, name: form.name, concept_type: form.concept_type, calc_method: form.calc_method,
      calc_value: Number(form.calc_value) || 0, base_for_prestaciones: form.base_for_prestaciones === "true",
      base_for_ss: form.base_for_ss === "true", cuenta_contable: form.cuenta_contable || null,
    });
    if (error) { toast.error("No se pudo guardar", { description: error.message }); return; }
    toast.success("Concepto creado"); onSaved(); setOpen(false);
    setForm({ code: "", name: "", concept_type: "salarial", calc_method: "porcentaje_salario", calc_value: "0", base_for_prestaciones: "false", base_for_ss: "false", cuenta_contable: "" });
  };

  const del = async (c: CostingConcept) => {
    const { error } = await supabase.from("costing_concepts").delete().eq("id", c.id);
    if (error) toast.error("No se pudo eliminar", { description: error.message });
    else { toast.success("Eliminado"); onSaved(); }
  };

  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div><CardTitle className="text-base">Conceptos de costeo</CardTitle><CardDescription>{concepts.length} conceptos</CardDescription></div>
        {canManage && <Button size="sm" onClick={() => setOpen(true)}><Plus className="h-4 w-4" />Nuevo</Button>}
      </CardHeader>
      <CardContent>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="pb-2 pr-3 font-medium">Código</th><th className="pb-2 pr-3 font-medium">Nombre</th><th className="pb-2 pr-3 font-medium">Tipo</th>
              <th className="pb-2 pr-3 font-medium">Método</th><th className="pb-2 pr-3 text-right font-medium">Valor</th><th className="pb-2"></th>
            </tr></thead>
            <tbody>
              {concepts.map((c) => (
                <tr key={c.id} className="border-b border-border/60">
                  <td className="py-2 pr-3 font-mono text-xs">{c.code}</td>
                  <td className="py-2 pr-3 font-medium">{c.name}</td>
                  <td className="py-2 pr-3"><Badge variant="secondary">{c.concept_type}</Badge></td>
                  <td className="py-2 pr-3 text-muted-foreground">{c.calc_method}</td>
                  <td className="py-2 pr-3 text-right">{c.calc_value}{c.calc_method !== "fijo" && c.calc_method !== "anual_prorrateado" ? "%" : ""}</td>
                  <td className="py-2">{canManage && <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => del(c)}><Trash2 className="h-3.5 w-3.5" /></Button>}</td>
                </tr>
              ))}
              {concepts.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">Sin conceptos</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
      {open && (
        <Dialog open onOpenChange={setOpen}>
          <DialogContent className="max-w-lg">
            <DialogHeader><DialogTitle>Nuevo concepto de costeo</DialogTitle></DialogHeader>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2"><Label>Código *</Label><Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} /></div>
              <div className="space-y-2"><Label>Nombre *</Label><Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
              <div className="space-y-2"><Label>Tipo</Label>
                <Select value={form.concept_type} onValueChange={(v) => setForm({ ...form, concept_type: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{["salarial","prestacional","seguridad_social","parafiscal","dotacion","auxilios","examenes","indirecto","otros"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Método de cálculo</Label>
                <Select value={form.calc_method} onValueChange={(v) => setForm({ ...form, calc_method: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>{["fijo","porcentaje_salario","porcentaje_base","anual_prorrateado"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Valor (% o COP)</Label><Input type="number" value={form.calc_value} onChange={(e) => setForm({ ...form, calc_value: e.target.value })} /></div>
              <div className="space-y-2"><Label>Cuenta contable</Label><Input value={form.cuenta_contable} onChange={(e) => setForm({ ...form, cuenta_contable: e.target.value })} /></div>
              <div className="space-y-2"><Label>Base SS</Label>
                <Select value={form.base_for_ss} onValueChange={(v) => setForm({ ...form, base_for_ss: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="false">No</SelectItem><SelectItem value="true">Sí</SelectItem></SelectContent>
                </Select>
              </div>
              <div className="space-y-2"><Label>Base prestaciones</Label>
                <Select value={form.base_for_prestaciones} onValueChange={(v) => setForm({ ...form, base_for_prestaciones: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="false">No</SelectItem><SelectItem value="true">Sí</SelectItem></SelectContent>
                </Select>
              </div>
            </div>
            <DialogFooter><Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button><Button onClick={add}><Save className="h-4 w-4" />Crear</Button></DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </Card>
  );
}

// ---------------- Hoja de costeo ----------------
function HojaTab({ cargos, concepts, sheets, canManage, onSaved }: {
  cargos: JobPosition[]; concepts: CostingConcept[]; sheets: CostingSheet[]; canManage: boolean; onSaved: () => void;
}) {
  const [selectedCargo, setSelectedCargo] = useState("");
  const [selectedConceptIds, setSelectedConceptIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [schedule, setSchedule] = useState({
    incluye_recargo_nocturno: false,
    horas_nocturnas_mes: "0",
    incluye_dominical: false,
    dias_dominicales_mes: "0",
    incluye_festivo: false,
    dias_festivos_mes: "0",
    incluye_horas_extra: false,
    horas_extra_diurna_mes: "0",
    horas_extra_nocturna_mes: "0",
    incluye_dotacion: false,
    dotacion_valor_anual: "0",
    aiu_pct: "10",
  });

  const cargo = cargos.find((c) => c.id === selectedCargo);
  const cargoSheets = sheets.filter((s) => s.job_position_id === selectedCargo);
  const latestSheet = cargoSheets[0];

  const conceptInputs: CostingConceptInput[] = concepts
    .filter((c) => selectedConceptIds.includes(c.id))
    .map((c) => ({ id: c.id, name: c.name, concept_type: c.concept_type, calc_method: c.calc_method, calc_value: c.calc_value, base_for_prestaciones: c.base_for_prestaciones, base_for_ss: c.base_for_ss }));

  const computed = cargo
    ? computeCostingWithSurcharges(
        conceptInputs,
        cargo.base_salary ?? 0,
        cargo.tipo_salario === "integral",
        cargo.jornada_semanal ?? 48,
        {
          baseSalary: cargo.base_salary ?? 0,
          jornadaSemanal: cargo.jornada_semanal ?? 48,
          integralSalary: cargo.tipo_salario === "integral",
          incluye_recargo_nocturno: schedule.incluye_recargo_nocturno,
          horas_nocturnas_mes: Number(schedule.horas_nocturnas_mes) || 0,
          incluye_dominical: schedule.incluye_dominical,
          dias_dominicales_mes: Number(schedule.dias_dominicales_mes) || 0,
          incluye_festivo: schedule.incluye_festivo,
          dias_festivos_mes: Number(schedule.dias_festivos_mes) || 0,
          incluye_horas_extra: schedule.incluye_horas_extra,
          horas_extra_diurna_mes: Number(schedule.horas_extra_diurna_mes) || 0,
          horas_extra_nocturna_mes: Number(schedule.horas_extra_nocturna_mes) || 0,
          incluye_dotacion: schedule.incluye_dotacion,
          dotacion_valor_anual: Number(schedule.dotacion_valor_anual) || 0,
          aiu_pct: Number(schedule.aiu_pct) || 10,
        }
      )
    : null;

  const toggleConcept = (id: string) => {
    setSelectedConceptIds((prev) => prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]);
  };

  useEffect(() => {
    if (!selectedCargo) { setSelectedConceptIds([]); setSchedule({ incluye_recargo_nocturno: false, horas_nocturnas_mes: "0", incluye_dominical: false, dias_dominicales_mes: "0", incluye_festivo: false, dias_festivos_mes: "0", incluye_horas_extra: false, horas_extra_diurna_mes: "0", horas_extra_nocturna_mes: "0", incluye_dotacion: false, dotacion_valor_anual: "0", aiu_pct: "10" }); return; }
    const sheetId = latestSheet?.id;
    if (sheetId) {
      supabase.from("costing_sheet_lines").select("costing_concept_id").eq("costing_sheet_id", sheetId).then(({ data }) => {
        setSelectedConceptIds((data ?? []).map((r) => r.costing_concept_id).filter(Boolean) as string[]);
      });
      // Cargar parámetros de horario de la última hoja guardada
      if (latestSheet) {
        setSchedule({
          incluye_recargo_nocturno: latestSheet.incluye_recargo_nocturno ?? false,
          horas_nocturnas_mes: String(latestSheet.horas_nocturnas_mes ?? 0),
          incluye_dominical: latestSheet.incluye_dominical ?? false,
          dias_dominicales_mes: String(latestSheet.dias_dominicales_mes ?? 0),
          incluye_festivo: latestSheet.incluye_festivo ?? false,
          dias_festivos_mes: String(latestSheet.dias_festivos_mes ?? 0),
          incluye_horas_extra: latestSheet.incluye_horas_extra ?? false,
          horas_extra_diurna_mes: String(latestSheet.horas_extra_diurna_mes ?? 0),
          horas_extra_nocturna_mes: String(latestSheet.horas_extra_nocturna_mes ?? 0),
          incluye_dotacion: latestSheet.incluye_dotacion ?? false,
          dotacion_valor_anual: String(latestSheet.dotacion_valor_anual ?? 0),
          aiu_pct: String(latestSheet.aiu_pct ?? 10),
        });
      }
    } else {
      setSelectedConceptIds([]);
      setSchedule({ incluye_recargo_nocturno: false, horas_nocturnas_mes: "0", incluye_dominical: false, dias_dominicales_mes: "0", incluye_festivo: false, dias_festivos_mes: "0", incluye_horas_extra: false, horas_extra_diurna_mes: "0", horas_extra_nocturna_mes: "0", incluye_dotacion: false, dotacion_valor_anual: "0", aiu_pct: "10" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedCargo]);

  const handleSave = async () => {
    if (!cargo || !computed) return;
    setSaving(true);
    try {
      const { data: sheet, error } = await supabase.from("costing_sheets").insert({
        job_position_id: cargo.id,
        vigencia_year: new Date().getFullYear(),
        version: (cargoSheets[0]?.version ?? 0) + 1,
        costo_mensual: computed.costoBaseMensual,
        costo_diario: computed.costoDiario,
        costo_hora: computed.costoHora,
        incluye_recargo_nocturno: schedule.incluye_recargo_nocturno,
        horas_nocturnas_mes: Number(schedule.horas_nocturnas_mes) || 0,
        incluye_dominical: schedule.incluye_dominical,
        dias_dominicales_mes: Number(schedule.dias_dominicales_mes) || 0,
        incluye_festivo: schedule.incluye_festivo,
        dias_festivos_mes: Number(schedule.dias_festivos_mes) || 0,
        incluye_horas_extra: schedule.incluye_horas_extra,
        horas_extra_diurna_mes: Number(schedule.horas_extra_diurna_mes) || 0,
        horas_extra_nocturna_mes: Number(schedule.horas_extra_nocturna_mes) || 0,
        incluye_dotacion: schedule.incluye_dotacion,
        dotacion_valor_anual: Number(schedule.dotacion_valor_anual) || 0,
        aiu_pct: Number(schedule.aiu_pct) || 10,
        costo_recargos_mensual: computed.costoRecargosMensual + computed.dotacionMensual,
        costo_total_con_recargos: computed.costoTotalConRecargos,
      }).select().single();
      if (error || !sheet) throw error;
      const lines = computed.baseLines.map((l) => ({
        costing_sheet_id: sheet.id,
        costing_concept_id: l.id,
        concept_name: l.name,
        concept_type: l.concept_type,
        amount: l.amount,
      }));
      if (lines.length > 0) await supabase.from("costing_sheet_lines").insert(lines);
      toast.success("Hoja de costeo guardada", { description: `Costo total: ${formatCOP(computed.costoTotalConRecargos)} · Precio sugerido (AIU ${computed.aiuPct}%): ${formatCOP(computed.precioSugeridoMensual)}` });
      onSaved();
    } catch (err) {
      toast.error("No se pudo guardar", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  const upd = (key: keyof typeof schedule, value: string | boolean) => setSchedule((prev) => ({ ...prev, [key]: value }));

  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Hoja de costeo por cargo</CardTitle><CardDescription>Asigna conceptos, recargos de horario y dotación para calcular el costo real y el precio sugerido con AIU.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="space-y-2 max-w-md">
          <Label>Cargo</Label>
          <Select value={selectedCargo || "none"} onValueChange={setSelectedCargo}>
            <SelectTrigger><SelectValue placeholder="Selecciona el cargo" /></SelectTrigger>
            <SelectContent><SelectItem value="none">Sin seleccionar</SelectItem>{cargos.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
          </Select>
        </div>

        {cargo && (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Info label="Salario base" value={formatCOP(cargo.base_salary ?? 0)} />
              <Info label="Tipo" value={cargo.tipo_salario === "integral" ? "Integral" : "Ordinario"} />
              <Info label="Jornada" value={`${cargo.jornada_semanal ?? 48}h/sem`} />
              <Info label="Última versión" value={latestSheet ? `v${latestSheet.version}` : "—"} />
            </div>

            {/* Conceptos de costeo base */}
            <div className="rounded-lg border border-border p-3">
              <Label>Conceptos de costeo base</Label>
              <div className="mt-2 flex flex-wrap gap-3">
                {concepts.map((c) => (
                  <label key={c.id} className="flex items-center gap-1.5 text-sm">
                    <input type="checkbox" checked={selectedConceptIds.includes(c.id)} onChange={() => toggleConcept(c.id)} />
                    {c.name}
                  </label>
                ))}
                {concepts.length === 0 && <p className="text-xs text-muted-foreground">Crea conceptos de costeo primero.</p>}
              </div>
            </div>

            {/* Parámetros de horario y recargos colombianos */}
            <div className="rounded-lg border border-primary/30 bg-primary/5 p-3 space-y-3">
              <Label className="text-primary">Recargos por horario (normativa colombiana CST)</Label>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={schedule.incluye_recargo_nocturno} onChange={(e) => upd("incluye_recargo_nocturno", e.target.checked)} />
                  Recargo nocturno (35% — art. 168 CST)
                </label>
                {schedule.incluye_recargo_nocturno && (
                  <div className="ml-6"><Label className="text-xs text-muted-foreground">Horas nocturnas al mes (21:00–06:00)</Label>
                  <Input type="number" className="h-8 w-40" value={schedule.horas_nocturnas_mes} onChange={(e) => upd("horas_nocturnas_mes", e.target.value)} /></div>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={schedule.incluye_dominical} onChange={(e) => upd("incluye_dominical", e.target.checked)} />
                  Trabajo dominical (75% — art. 179 CST)
                </label>
                {schedule.incluye_dominical && (
                  <div className="ml-6"><Label className="text-xs text-muted-foreground">Días dominicales al mes</Label>
                  <Input type="number" className="h-8 w-40" value={schedule.dias_dominicales_mes} onChange={(e) => upd("dias_dominicales_mes", e.target.value)} /></div>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={schedule.incluye_festivo} onChange={(e) => upd("incluye_festivo", e.target.checked)} />
                  Trabajo festivo (75% — art. 179 CST)
                </label>
                {schedule.incluye_festivo && (
                  <div className="ml-6"><Label className="text-xs text-muted-foreground">Días festivos al mes</Label>
                  <Input type="number" className="h-8 w-40" value={schedule.dias_festivos_mes} onChange={(e) => upd("dias_festivos_mes", e.target.value)} /></div>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={schedule.incluye_horas_extra} onChange={(e) => upd("incluye_horas_extra", e.target.checked)} />
                  Horas extras
                </label>
                {schedule.incluye_horas_extra && (
                  <div className="ml-6 flex gap-4">
                    <div><Label className="text-xs text-muted-foreground">Extras diurnas/mes (25%)</Label>
                    <Input type="number" className="h-8 w-36" value={schedule.horas_extra_diurna_mes} onChange={(e) => upd("horas_extra_diurna_mes", e.target.value)} /></div>
                    <div><Label className="text-xs text-muted-foreground">Extras nocturnas/mes (75%)</Label>
                    <Input type="number" className="h-8 w-36" value={schedule.horas_extra_nocturna_mes} onChange={(e) => upd("horas_extra_nocturna_mes", e.target.value)} /></div>
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <label className="flex items-center gap-2 text-sm">
                  <input type="checkbox" checked={schedule.incluye_dotacion} onChange={(e) => upd("incluye_dotacion", e.target.checked)} />
                  Dotación (Art. 230 CST — 3 entregas/año)
                </label>
                {schedule.incluye_dotacion && (
                  <div className="ml-6"><Label className="text-xs text-muted-foreground">Valor anual de dotación (COP)</Label>
                  <Input type="number" className="h-8 w-48" value={schedule.dotacion_valor_anual} onChange={(e) => upd("dotacion_valor_anual", e.target.value)} /></div>
                )}
              </div>

              <div className="space-y-2 border-t border-primary/20 pt-2">
                <Label className="text-xs text-muted-foreground">AIU — Administración (%)</Label>
                <Input type="number" className="h-8 w-28" value={schedule.aiu_pct} onChange={(e) => upd("aiu_pct", e.target.value)} />
                <p className="text-[10px] text-muted-foreground">Porcentaje de administración sobre el costo total. El precio sugerido = costo + AIU.</p>
              </div>
            </div>

            {computed && (
              <>
                {/* Desglose base */}
                {computed.baseLines.length > 0 && (
                  <div className="overflow-x-auto">
                    <p className="mb-1 text-xs font-medium text-muted-foreground">Costo base (conceptos)</p>
                    <table className="w-full text-sm">
                      <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="pb-2 pr-3 font-medium">Concepto</th><th className="pb-2 pr-3 font-medium">Tipo</th><th className="pb-2 pr-3 text-right font-medium">Monto mensual</th>
                      </tr></thead>
                      <tbody>
                        {computed.baseLines.map((l) => (
                          <tr key={l.id} className="border-b border-border/60">
                            <td className="py-2 pr-3 font-medium">{l.name}</td>
                            <td className="py-2 pr-3"><Badge variant="secondary">{l.concept_type}</Badge></td>
                            <td className="py-2 pr-3 text-right">{formatCOP(l.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Desglose de recargos */}
                {computed.recargoLines.length > 0 && (
                  <div className="overflow-x-auto">
                    <p className="mb-1 text-xs font-medium text-primary">Recargos por horario</p>
                    <table className="w-full text-sm">
                      <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                        <th className="pb-2 pr-3 font-medium">Recargo</th><th className="pb-2 pr-3 text-right font-medium">Horas/Días</th><th className="pb-2 pr-3 text-right font-medium">Tasa</th><th className="pb-2 pr-3 text-right font-medium">Monto mensual</th>
                      </tr></thead>
                      <tbody>
                        {computed.recargoLines.map((l, i) => (
                          <tr key={i} className="border-b border-border/60">
                            <td className="py-2 pr-3 font-medium">{l.label}</td>
                            <td className="py-2 pr-3 text-right">{l.hours}h</td>
                            <td className="py-2 pr-3 text-right">{l.rate_pct}%</td>
                            <td className="py-2 pr-3 text-right">{formatCOP(l.amount)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* Resumen de costos */}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 rounded-md bg-primary/10 p-3">
                  <Info label="Costo base mensual" value={formatCOP(computed.costoBaseMensual)} />
                  <Info label="Recargos + dotación" value={formatCOP(computed.costoRecargosMensual + computed.dotacionMensual)} />
                  <Info label="Costo total" value={formatCOP(computed.costoTotalConRecargos)} primary />
                  <Info label="Costo por hora" value={formatCOP(computed.costoHora)} />
                </div>

                {/* Precio sugerido con AIU */}
                <div className="grid grid-cols-2 gap-3 rounded-md bg-success/10 p-3">
                  <Info label={`AIU (${computed.aiuPct}%)`} value={formatCOP(computed.aiuMensual)} />
                  <Info label="Precio sugerido (costo + AIU)" value={formatCOP(computed.precioSugeridoMensual)} primary />
                </div>

                {canManage && (
                  <Button onClick={handleSave} disabled={saving || computed.baseLines.length === 0}>
                    {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                    Guardar hoja de costeo
                  </Button>
                )}
              </>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Info({ label, value, primary }: { label: string; value: string; primary?: boolean }) {
  return (
    <div className="rounded-md border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-sm font-semibold ${primary ? "text-primary" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default Costeo;
