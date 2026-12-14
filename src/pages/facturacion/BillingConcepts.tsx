import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, Pencil, Trash2, Tags, Download, Info } from "lucide-react";
import {
  type BillingConcept,
  type DianUnit,
  type TaxRate,
  type InterestRate,
  type DianResolution,
  type JobPosition,
  type ServiceType,
  IVA_MODE_LABELS,
} from "@/lib/types";
import { formatCOP } from "@/lib/billing";

type Tab = "conceptos" | "impuestos" | "tasas" | "resoluciones";

const BillingConcepts = () => {
  const [tab, setTab] = useState<Tab>("conceptos");
  const [concepts, setConcepts] = useState<BillingConcept[]>([]);
  const [units, setUnits] = useState<DianUnit[]>([]);
  const [taxRates, setTaxRates] = useState<TaxRate[]>([]);
  const [interestRates, setInterestRates] = useState<InterestRate[]>([]);
  const [resolutions, setResolutions] = useState<DianResolution[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<BillingConcept | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [c, u, t, i, r, jp, st] = await Promise.all([
      supabase.from("billing_concepts").select("*").order("name"),
      supabase.from("dian_units").select("*").order("name"),
      supabase.from("tax_rates").select("*").order("vigencia_year", { ascending: false }),
      supabase.from("interest_rates").select("*").order("vigencia_year", { ascending: false }),
      supabase.from("dian_resolutions").select("*").order("created_at", { ascending: false }),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("service_types").select("*").order("name"),
    ]);
    setConcepts((c.data ?? []) as BillingConcept[]);
    setUnits((u.data ?? []) as DianUnit[]);
    setTaxRates((t.data ?? []) as TaxRate[]);
    setInterestRates((i.data ?? []) as InterestRate[]);
    setResolutions((r.data ?? []) as DianResolution[]);
    setJobPositions((jp.data ?? []) as JobPosition[]);
    setServiceTypes((st.data ?? []) as ServiceType[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const openNew = () => {
    setEditing(null);
    setDialogOpen(true);
  };
  const openEdit = (c: BillingConcept) => {
    setEditing(c);
    setDialogOpen(true);
  };

  const handleDelete = async (c: BillingConcept) => {
    const { error } = await supabase.from("billing_concepts").delete().eq("id", c.id);
    if (error) toast.error("No se pudo eliminar", { description: error.message });
    else {
      toast.success("Concepto eliminado");
      fetchData();
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "conceptos", label: "Conceptos de facturación" },
    { key: "impuestos", label: "Impuestos y retenciones" },
    { key: "tasas", label: "Tasas de interés de mora" },
    { key: "resoluciones", label: "Resoluciones DIAN" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <Tags className="h-6 w-6" />
          Conceptos e impuestos
        </h1>
        <p className="text-sm text-muted-foreground">
          Maestras de facturación: conceptos, impuestos/retenciones, tasas de interés y resoluciones de numeración DIAN.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {tabs.map((t) => (
          <Button
            key={t.key}
            variant={tab === t.key ? "default" : "outline"}
            size="sm"
            onClick={() => setTab(t.key)}
          >
            {t.label}
          </Button>
        ))}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : tab === "conceptos" ? (
        <ConceptosTab
          concepts={concepts}
          units={units}
          serviceTypes={serviceTypes}
          onNew={openNew}
          onEdit={openEdit}
          onDelete={handleDelete}
        />
      ) : tab === "impuestos" ? (
        <ImpuestosTab rates={taxRates} onSaved={fetchData} />
      ) : tab === "tasas" ? (
        <TasasTab rates={interestRates} onSaved={fetchData} />
      ) : (
        <ResolucionesTab resolutions={resolutions} onSaved={fetchData} />
      )}

      <ConceptFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        concept={editing}
        units={units}
        jobPositions={jobPositions}
        serviceTypes={serviceTypes}
        onSaved={fetchData}
      />
    </div>
  );
};

// ---------------- Conceptos ----------------
function ConceptosTab({
  concepts,
  units,
  serviceTypes,
  onNew,
  onEdit,
  onDelete,
}: {
  concepts: BillingConcept[];
  units: DianUnit[];
  serviceTypes: ServiceType[];
  onNew: () => void;
  onEdit: (c: BillingConcept) => void;
  onDelete: (c: BillingConcept) => void;
}) {
  const unitsMap = new Map(units.map((u) => [u.id, u.name]));
  const serviceTypesMap = new Map(serviceTypes.map((s) => [s.id, s.name]));
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between space-y-0">
        <div>
          <CardTitle className="text-base">Conceptos de facturación</CardTitle>
          <CardDescription>{concepts.length} registrados</CardDescription>
        </div>
        <Button size="sm" onClick={onNew}>
          <Plus className="h-4 w-4" />
          Nuevo concepto
        </Button>
      </CardHeader>
      <CardContent>
        {concepts.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No hay conceptos. Crea el primero para poder facturar.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Código</th>
                  <th className="pb-2 pr-3 font-medium">Nombre</th>
                  <th className="pb-2 pr-3 font-medium">Tipo de servicio</th>
                  <th className="pb-2 pr-3 font-medium">Unidad</th>
                  <th className="pb-2 pr-3 text-right font-medium">IVA %</th>
                  <th className="pb-2 pr-3 font-medium">Modo IVA</th>
                  <th className="pb-2 pr-3 text-right font-medium">Costo</th>
                  <th className="pb-2 pr-3 text-right font-medium">Margen mín. %</th>
                  <th className="pb-2 pr-3 text-right font-medium">Precio sugerido</th>
                  <th className="pb-2 font-medium">Estado</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {concepts.map((c) => (
                  <tr key={c.id} className="border-b border-border/60">
                    <td className="py-2 pr-3 font-mono text-xs">{c.code}</td>
                    <td className="py-2 pr-3 font-medium">{c.name}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{serviceTypesMap.get(c.service_type_id ?? "") ?? "—"}</td>
                    <td className="py-2 pr-3 text-muted-foreground">{unitsMap.get(c.unit_id ?? "") ?? "—"}</td>
                    <td className="py-2 pr-3 text-right">{c.iva_rate}</td>
                    <td className="py-2 pr-3">
                      <Badge variant={(c.iva_mode ?? "general") === "aiu" ? "secondary" : "outline"} className="text-[10px]">
                        {IVA_MODE_LABELS[c.iva_mode ?? "general"] ?? "IVA general"}
                      </Badge>
                    </td>
                    <td className="py-2 pr-3 text-right">{formatCOP(c.cost_value)}</td>
                    <td className="py-2 pr-3 text-right">{c.min_margin_pct}</td>
                    <td className="py-2 pr-3 text-right">{c.suggested_price ? formatCOP(c.suggested_price) : "—"}</td>
                    <td className="py-2 pr-3">
                      <Badge variant={c.status === "activo" ? "success" : "secondary"}>
                        {c.status === "activo" ? "Activo" : "Inactivo"}
                      </Badge>
                    </td>
                    <td className="py-2">
                      <div className="flex gap-1">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => onEdit(c)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7 text-destructive hover:text-destructive"
                          onClick={() => onDelete(c)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ConceptFormDialog({
  open, onOpenChange, concept, units, jobPositions, serviceTypes, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  concept: BillingConcept | null;
  units: DianUnit[];
  jobPositions: JobPosition[];
  serviceTypes: ServiceType[];
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [importingCost, setImportingCost] = useState(false);
  const [form, setForm] = useState({
    code: "",
    name: "",
    description: "",
    group_name: "",
    unit_id: "",
    service_type_id: "",
    standard_item_code: "",
    ledger_account: "",
    iva_mode: "general",
    aiu_pct: "0",
    iva_rate: "19",
    inc_rate: "0",
    retefuente_rate: "0",
    reteiva_rate: "0",
    reteica_rate: "0",
    charge_interest: false,
    is_recurrent: true,
    cost_value: "0",
    min_margin_pct: "0",
    cargo_id: "",
    status: "activo",
    valid_from: new Date().toISOString().slice(0, 10),
  });

  useEffect(() => {
    if (concept) {
      setForm({
        code: concept.code,
        name: concept.name,
        description: concept.description ?? "",
        group_name: concept.group_name ?? "",
        unit_id: concept.unit_id ?? "",
        service_type_id: concept.service_type_id ?? "",
        standard_item_code: concept.standard_item_code ?? "",
        ledger_account: concept.ledger_account ?? "",
        iva_mode: concept.iva_mode ?? "general",
        aiu_pct: String(concept.aiu_pct ?? 0),
        iva_rate: String(concept.iva_rate),
        inc_rate: String(concept.inc_rate),
        retefuente_rate: String(concept.retefuente_rate),
        reteiva_rate: String(concept.reteiva_rate),
        reteica_rate: String(concept.reteica_rate),
        charge_interest: concept.charge_interest,
        is_recurrent: concept.is_recurrent,
        cost_value: String(concept.cost_value),
        min_margin_pct: String(concept.min_margin_pct),
        cargo_id: concept.cargo_id ?? "",
        status: concept.status,
        valid_from: concept.valid_from,
      });
    } else {
      setForm({
        code: "",
        name: "",
        description: "",
        group_name: "",
        unit_id: "",
        service_type_id: "",
        standard_item_code: "",
        ledger_account: "",
        iva_mode: "general",
        aiu_pct: "0",
        iva_rate: "19",
        inc_rate: "0",
        retefuente_rate: "0",
        reteiva_rate: "0",
        reteica_rate: "0",
        charge_interest: false,
        is_recurrent: true,
        cost_value: "0",
        min_margin_pct: "0",
        cargo_id: "",
        status: "activo",
        valid_from: new Date().toISOString().slice(0, 10),
      });
    }
  }, [concept, open]);

  const cost = Number(form.cost_value) || 0;
  const margin = Number(form.min_margin_pct) || 0;
  const suggested = cost * (1 + margin / 100);

  const handleImportCost = async () => {
    if (!form.cargo_id) { toast.error("Selecciona un cargo asociado"); return; }
    setImportingCost(true);
    const { data } = await supabase
      .from("costing_sheets")
      .select("*")
      .eq("job_position_id", form.cargo_id)
      .eq("status", "activo")
      .order("version", { ascending: false })
      .limit(1)
      .maybeSingle();
    setImportingCost(false);
    if (!data) { toast.error("El cargo no tiene hoja de costeo", { description: "Crea la hoja de costeo del cargo primero." }); return; }
    const sheet = data as { costo_mensual: number };
    setForm((f) => ({ ...f, cost_value: String(Math.round(sheet.costo_mensual)) }));
    toast.success("Costo importado del costeo", { description: `Costo mensual: ${formatCOP(sheet.costo_mensual)}` });
  };

  const handleSave = async () => {
    if (!form.code.trim() || !form.name.trim()) {
      toast.error("Código y nombre son obligatorios");
      return;
    }
    setSaving(true);
    const payload = {
      code: form.code.trim(),
      name: form.name.trim(),
      description: form.description || null,
      group_name: form.group_name || null,
      unit_id: form.unit_id || null,
      service_type_id: form.service_type_id || null,
      standard_item_code: form.standard_item_code || null,
      ledger_account: form.ledger_account || null,
      iva_mode: form.iva_mode,
      aiu_pct: Number(form.aiu_pct) || 0,
      iva_rate: Number(form.iva_rate) || 0,
      inc_rate: Number(form.inc_rate) || 0,
      retefuente_rate: Number(form.retefuente_rate) || 0,
      reteiva_rate: Number(form.reteiva_rate) || 0,
      reteica_rate: Number(form.reteica_rate) || 0,
      charge_interest: form.charge_interest,
      is_recurrent: form.is_recurrent,
      cost_value: Number(form.cost_value) || 0,
      min_margin_pct: Number(form.min_margin_pct) || 0,
      suggested_price: suggested,
      cargo_id: form.cargo_id || null,
      status: form.status as "activo" | "inactivo",
      valid_from: form.valid_from,
    };
    const { error } = concept
      ? await supabase.from("billing_concepts").update(payload).eq("id", concept.id)
      : await supabase.from("billing_concepts").insert(payload);
    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success(concept ? "Concepto actualizado" : "Concepto creado");
    onSaved();
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{concept ? "Editar concepto" : "Nuevo concepto de facturación"}</DialogTitle>
          <DialogDescription>
            El costo se digita manualmente en esta fase. Cuando exista cargo asociado (módulo de costeo), se importará automáticamente.
          </DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Código *</Label>
            <Input value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Nombre *</Label>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Unidad de medida</Label>
            <Select value={form.unit_id || "none"} onValueChange={(v) => setForm({ ...form, unit_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {units.map((u) => <SelectItem key={u.id} value={u.id}>{u.name} ({u.code})</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Tipo de servicio</Label>
            <Select value={form.service_type_id || "none"} onValueChange={(v) => setForm({ ...form, service_type_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Sin asociar" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin asociar</SelectItem>
                {serviceTypes.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
              </SelectContent>
            </Select>
            <p className="text-[10px] text-muted-foreground">
              Vincula el concepto a un tipo de servicio maestro. Al cargar un contrato en la factura
              se traerá automáticamente el concepto correlacionado por tipo de servicio.
            </p>
          </div>
          <div className="space-y-2">
            <Label>Grupo</Label>
            <Input value={form.group_name} onChange={(e) => setForm({ ...form, group_name: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>IVA %</Label>
            <Input type="number" value={form.iva_rate} onChange={(e) => setForm({ ...form, iva_rate: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Modo de cálculo de IVA</Label>
            <Select value={form.iva_mode} onValueChange={(v) => setForm({ ...form, iva_mode: v })}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="general">IVA general</SelectItem>
                <SelectItem value="aiu">IVA por AIU</SelectItem>
              </SelectContent>
            </Select>
            {form.iva_mode === "aiu" && (
              <div className="space-y-2 rounded-md bg-muted/50 p-2">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">% AIU (sobre el total)</Label>
                  <Input
                    type="number"
                    className="h-8"
                    value={form.aiu_pct}
                    onChange={(e) => setForm({ ...form, aiu_pct: e.target.value })}
                  />
                  <p className="text-[10px] text-muted-foreground">
                    Si es 0, la base del IVA es el margen (precio − costo). Si es mayor a 0, la base
                    es el % indicado del valor de la línea.
                  </p>
                </div>
                <p className="flex items-start gap-1.5 text-[10px] text-muted-foreground">
                  <Info className="mt-0.5 h-3 w-3 shrink-0" />
                  En sistema AIU (DIAN Concepto 0286/02), el IVA se causa únicamente sobre el valor
                  del AIU (administración, imprevistos y utilidad), no sobre los costos reembolsables.
                </p>
              </div>
            )}
          </div>
          <div className="space-y-2">
            <Label>INC %</Label>
            <Input type="number" value={form.inc_rate} onChange={(e) => setForm({ ...form, inc_rate: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>ReteFuente %</Label>
            <Input type="number" value={form.retefuente_rate} onChange={(e) => setForm({ ...form, retefuente_rate: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>ReteIVA %</Label>
            <Input type="number" value={form.reteiva_rate} onChange={(e) => setForm({ ...form, reteiva_rate: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>ReteICA %</Label>
            <Input type="number" value={form.reteica_rate} onChange={(e) => setForm({ ...form, reteica_rate: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Valor costo (COP)</Label>
            <div className="flex gap-2">
              <Input type="number" value={form.cost_value} onChange={(e) => setForm({ ...form, cost_value: e.target.value })} />
              <Button type="button" variant="outline" size="sm" disabled={importingCost || !form.cargo_id} onClick={handleImportCost}>
                {importingCost ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />}
                Importar
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">Precio sugerido: {formatCOP(suggested)}</p>
          </div>
          <div className="space-y-2">
            <Label>Cargo asociado (costeo)</Label>
            <Select value={form.cargo_id || "none"} onValueChange={(v) => setForm({ ...form, cargo_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Sin cargo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin cargo</SelectItem>
                {jobPositions.map((j) => <SelectItem key={j.id} value={j.id}>{j.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Margen mínimo %</Label>
            <Input type="number" value={form.min_margin_pct} onChange={(e) => setForm({ ...form, min_margin_pct: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Cuenta contable</Label>
            <Input value={form.ledger_account} onChange={(e) => setForm({ ...form, ledger_account: e.target.value })} />
          </div>
          <div className="space-y-2">
            <Label>Vigencia desde</Label>
            <Input type="date" value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} />
          </div>
          <div className="flex items-center gap-6 sm:col-span-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.is_recurrent} onChange={(e) => setForm({ ...form, is_recurrent: e.target.checked })} />
              Recurrente
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={form.charge_interest} onChange={(e) => setForm({ ...form, charge_interest: e.target.checked })} />
              Base para intereses
            </label>
            <label className="flex items-center gap-2 text-sm">
              Estado:
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger className="h-8 w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="activo">Activo</SelectItem>
                  <SelectItem value="inactivo">Inactivo</SelectItem>
                </SelectContent>
              </Select>
            </label>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {concept ? "Guardar" : "Crear"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ---------------- Impuestos ----------------
const TAX_TYPE_PRESETS = ["IVA", "INC", "ICA", "ReteFuente", "ReteIVA", "ReteICA"];

const MUNICIPIOS_PRESETS = [
  "11001 - Bogotá D.C.",
  "05001 - Medellín",
  "76001 - Cali",
  "08001 - Barranquilla",
  "19001 - Bucaramanga",
  "50001 - Villavicencio",
  "41001 - Ibagué",
  "20001 - Valledupar",
  "68001 - Bucaramanga",
  "54001 - Cúcuta",
  "52001 - Pasto",
  "23001 - Montería",
];

function ImpuestosTab({ rates, onSaved }: { rates: TaxRate[]; onSaved: () => void }) {
  const [form, setForm] = useState({
    tax_type: "IVA",
    rate: "19",
    base_min_uvt: "0",
    vigencia_year: String(new Date().getFullYear()),
    municipality: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);

  const isIcaType = ["ICA", "ReteICA"].includes(form.tax_type);

  const add = async () => {
    if (!form.tax_type.trim()) {
      toast.error("El tipo de impuesto es obligatorio");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("tax_rates").insert({
      tax_type: form.tax_type.trim(),
      rate: Number(form.rate) || 0,
      base_min_uvt: Number(form.base_min_uvt) || 0,
      vigencia_year: Number(form.vigencia_year) || new Date().getFullYear(),
      municipality: form.municipality || null,
      description: form.description || null,
    });
    setSaving(false);
    if (error) { toast.error("No se pudo guardar", { description: error.message }); return; }
    toast.success("Impuesto guardado");
    setForm((f) => ({ ...f, rate: "", municipality: "", description: "" }));
    onSaved();
  };

  const remove = async (id: string) => {
    setDeleting(id);
    const { error } = await supabase.from("tax_rates").delete().eq("id", id);
    setDeleting(null);
    if (error) { toast.error("No se pudo eliminar", { description: error.message }); return; }
    toast.success("Impuesto eliminado");
    onSaved();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Impuestos y retenciones</CardTitle>
        <CardDescription>
          Por vigencia (año). Parametriza el tipo de impuesto y, para ICA/ReteICA, el municipio al que aplica
          (la tarifa varía según la jurisdicción).
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Tipo de impuesto</Label>
            <Input
              list="tax-types"
              className="h-8"
              value={form.tax_type}
              onChange={(e) => setForm({ ...form, tax_type: e.target.value })}
              placeholder="IVA, ICA, ReteICA…"
            />
            <datalist id="tax-types">
              {TAX_TYPE_PRESETS.map((t) => <option key={t} value={t} />)}
            </datalist>
          </div>
          <div className="space-y-1"><Label className="text-xs">Tarifa %</Label><Input type="number" className="h-8" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Base mín. UVT</Label><Input type="number" className="h-8" value={form.base_min_uvt} onChange={(e) => setForm({ ...form, base_min_uvt: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Año</Label><Input type="number" className="h-8" value={form.vigencia_year} onChange={(e) => setForm({ ...form, vigencia_year: e.target.value })} /></div>
          <div className="space-y-1">
            <Label className="text-xs">Municipio {isIcaType ? "*" : "(opcional)"}</Label>
            <Input
              list="municipios"
              className="h-8"
              value={form.municipality}
              onChange={(e) => setForm({ ...form, municipality: e.target.value })}
              placeholder={isIcaType ? "Ej. 11001 - Bogotá D.C." : "Solo ICA/ReteICA"}
            />
            <datalist id="municipios">
              {MUNICIPIOS_PRESETS.map((m) => <option key={m} value={m} />)}
            </datalist>
          </div>
          <div className="space-y-1 sm:col-span-3">
            <Label className="text-xs">Descripción (opcional)</Label>
            <Input className="h-8" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ej. ICA actividad 7121 - Bogotá" />
          </div>
        </div>
        <Button size="sm" onClick={add} disabled={saving}><Plus className="h-4 w-4" />Agregar</Button>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="pb-2 pr-3 font-medium">Tipo</th>
                <th className="pb-2 pr-3 font-medium">Municipio</th>
                <th className="pb-2 pr-3 text-right font-medium">Tarifa %</th>
                <th className="pb-2 pr-3 text-right font-medium">Base mín. UVT</th>
                <th className="pb-2 pr-3 font-medium">Año</th>
                <th className="pb-2 font-medium">Descripción</th>
                <th className="pb-2"></th>
              </tr>
            </thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id} className="border-b border-border/60">
                  <td className="py-2 pr-3 font-medium">{r.tax_type}</td>
                  <td className="py-2 pr-3 text-muted-foreground">{r.municipality ?? "—"}</td>
                  <td className="py-2 pr-3 text-right">{r.rate}</td>
                  <td className="py-2 pr-3 text-right">{r.base_min_uvt}</td>
                  <td className="py-2 pr-3">{r.vigencia_year}</td>
                  <td className="py-2 pr-3 text-xs text-muted-foreground">{r.description ?? "—"}</td>
                  <td className="py-2">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-7 w-7 text-destructive hover:text-destructive"
                      disabled={deleting === r.id}
                      onClick={() => remove(r.id)}
                    >
                      {deleting === r.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                    </Button>
                  </td>
                </tr>
              ))}
              {rates.length === 0 && <tr><td colSpan={7} className="py-6 text-center text-muted-foreground">Sin registros</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------- Tasas de interés ----------------
function TasasTab({ rates, onSaved }: { rates: InterestRate[]; onSaved: () => void }) {
  const now = new Date();
  const [form, setForm] = useState({ vigencia_year: String(now.getFullYear()), vigencia_month: String(now.getMonth() + 1), bank_rate: "", usury_rate: "" });
  const [saving, setSaving] = useState(false);
  const add = async () => {
    const bank = Number(form.bank_rate) || 0;
    const usury = Number(form.usury_rate) || bank * 1.5;
    setSaving(true);
    const { error } = await supabase.from("interest_rates").insert({
      vigencia_year: Number(form.vigencia_year),
      vigencia_month: Number(form.vigencia_month),
      bank_rate: bank,
      usury_rate: usury,
    });
    setSaving(false);
    if (error) { toast.error("No se pudo guardar", { description: error.message }); return; }
    toast.success("Tasa guardada");
    onSaved();
  };
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Tasas de interés de mora</CardTitle><CardDescription>Tasa bancaria corriente y de usura (1,5×). La moratoria aplicada nunca supera la usura.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1"><Label className="text-xs">Año</Label><Input type="number" className="h-8" value={form.vigencia_year} onChange={(e) => setForm({ ...form, vigencia_year: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Mes</Label><Input type="number" className="h-8" value={form.vigencia_month} onChange={(e) => setForm({ ...form, vigencia_month: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Tasa bancaria %</Label><Input type="number" className="h-8" value={form.bank_rate} onChange={(e) => setForm({ ...form, bank_rate: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Tasa usura %</Label><Input type="number" className="h-8" value={form.usury_rate} onChange={(e) => setForm({ ...form, usury_rate: e.target.value })} /></div>
        </div>
        <Button size="sm" onClick={add} disabled={saving}><Plus className="h-4 w-4" />Agregar</Button>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="pb-2 pr-3 font-medium">Año</th><th className="pb-2 pr-3 font-medium">Mes</th><th className="pb-2 pr-3 text-right font-medium">Bancaria %</th><th className="pb-2 text-right font-medium">Usura %</th></tr></thead>
            <tbody>
              {rates.map((r) => (
                <tr key={r.id} className="border-b border-border/60">
                  <td className="py-2 pr-3">{r.vigencia_year}</td>
                  <td className="py-2 pr-3">{r.vigencia_month}</td>
                  <td className="py-2 pr-3 text-right">{r.bank_rate}</td>
                  <td className="py-2 text-right">{r.usury_rate}</td>
                </tr>
              ))}
              {rates.length === 0 && <tr><td colSpan={4} className="py-6 text-center text-muted-foreground">Sin registros</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// ---------------- Resoluciones ----------------
function ResolucionesTab({ resolutions, onSaved }: { resolutions: DianResolution[]; onSaved: () => void }) {
  const [form, setForm] = useState({ resolution_number: "", resolution_date: "", prefix: "", range_from: "1", range_to: "1000", valid_from: "", valid_to: "", clave_tecnica: "", ambiente: "2" });
  const [saving, setSaving] = useState(false);
  const add = async () => {
    if (!form.resolution_number.trim() || !form.prefix.trim()) { toast.error("Número de resolución y prefijo son obligatorios"); return; }
    setSaving(true);
    const { error } = await supabase.from("dian_resolutions").insert({
      resolution_number: form.resolution_number,
      resolution_date: form.resolution_date || null,
      prefix: form.prefix,
      range_from: Number(form.range_from) || 0,
      range_to: Number(form.range_to) || 0,
      valid_from: form.valid_from || null,
      valid_to: form.valid_to || null,
      clave_tecnica: form.clave_tecnica || null,
      ambiente: Number(form.ambiente) || 2,
    });
    setSaving(false);
    if (error) { toast.error("No se pudo guardar", { description: error.message }); return; }
    toast.success("Resolución guardada");
    onSaved();
  };
  return (
    <Card>
      <CardHeader><CardTitle className="text-base">Resoluciones de numeración DIAN</CardTitle><CardDescription>Rangos por ambiente (pruebas/producción/contingencia).</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1"><Label className="text-xs">N° resolución</Label><Input className="h-8" value={form.resolution_number} onChange={(e) => setForm({ ...form, resolution_number: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Fecha</Label><Input type="date" className="h-8" value={form.resolution_date} onChange={(e) => setForm({ ...form, resolution_date: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Prefijo</Label><Input className="h-8" value={form.prefix} onChange={(e) => setForm({ ...form, prefix: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Ambiente</Label>
            <Select value={form.ambiente} onValueChange={(v) => setForm({ ...form, ambiente: v })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="2">Pruebas</SelectItem><SelectItem value="1">Producción</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="space-y-1"><Label className="text-xs">Desde</Label><Input type="number" className="h-8" value={form.range_from} onChange={(e) => setForm({ ...form, range_from: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Hasta</Label><Input type="number" className="h-8" value={form.range_to} onChange={(e) => setForm({ ...form, range_to: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Vigencia desde</Label><Input type="date" className="h-8" value={form.valid_from} onChange={(e) => setForm({ ...form, valid_from: e.target.value })} /></div>
          <div className="space-y-1"><Label className="text-xs">Vigencia hasta</Label><Input type="date" className="h-8" value={form.valid_to} onChange={(e) => setForm({ ...form, valid_to: e.target.value })} /></div>
          <div className="space-y-1 sm:col-span-2"><Label className="text-xs">Clave técnica</Label><Input className="h-8" value={form.clave_tecnica} onChange={(e) => setForm({ ...form, clave_tecnica: e.target.value })} /></div>
        </div>
        <Button size="sm" onClick={add} disabled={saving}><Plus className="h-4 w-4" />Agregar</Button>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border text-left text-xs text-muted-foreground"><th className="pb-2 pr-3 font-medium">Resolución</th><th className="pb-2 pr-3 font-medium">Prefijo</th><th className="pb-2 pr-3 text-right font-medium">Rango</th><th className="pb-2 pr-3 text-right font-medium">Usado</th><th className="pb-2 font-medium">Ambiente</th><th className="pb-2 font-medium">Vigencia</th></tr></thead>
            <tbody>
              {resolutions.map((r) => (
                <tr key={r.id} className="border-b border-border/60">
                  <td className="py-2 pr-3 font-medium">{r.resolution_number}</td>
                  <td className="py-2 pr-3">{r.prefix}</td>
                  <td className="py-2 pr-3 text-right">{r.range_from}–{r.range_to}</td>
                  <td className="py-2 pr-3 text-right">{r.last_number}</td>
                  <td className="py-2 pr-3">{r.ambiente === 1 ? "Producción" : "Pruebas"}</td>
                  <td className="py-2 text-xs text-muted-foreground">{r.valid_from ?? "—"} → {r.valid_to ?? "—"}</td>
                </tr>
              ))}
              {resolutions.length === 0 && <tr><td colSpan={6} className="py-6 text-center text-muted-foreground">Sin resoluciones</td></tr>}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export default BillingConcepts;
