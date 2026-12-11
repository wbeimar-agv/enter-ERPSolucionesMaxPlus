import { useEffect, useState, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, Tags, Save, AlertTriangle } from "lucide-react";
import { type PayrollEventTypeRow, type NominaConceptCatalog } from "@/lib/types";

const HomologacionConceptos = () => {
  const [loading, setLoading] = useState(true);
  const [eventTypes, setEventTypes] = useState<PayrollEventTypeRow[]>([]);
  const [catalog, setCatalog] = useState<NominaConceptCatalog[]>([]);
  const [saving, setSaving] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [et, cat] = await Promise.all([
      supabase.from("payroll_event_types").select("*").order("name"),
      supabase.from("nomina_concepts_catalog").select("*").eq("status", "activo").order("kind").order("name"),
    ]);
    setEventTypes((et.data ?? []) as PayrollEventTypeRow[]);
    setCatalog((cat.data ?? []) as NominaConceptCatalog[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Sugerencia automática de homologación por nombre
  const suggest = (name: string): string | null => {
    const n = name.toLowerCase();
    const map: Record<string, string> = {
      "salario": "Basico", "basico": "Basico", "transporte": "Transporte", "auxilio": "Auxilios",
      "incapacidad": "Incapacidades", "vacacion": "Vacaciones", "prima": "Primas", "cesantia": "Cesantias",
      "interes": "InteresesCesantias", "bono": "Bonificaciones", "bonificacion": "Bonificaciones",
      "comision": "Comisiones", "dotacion": "Dotacion", "salud": "Salud", "pension": "FondoPension",
      "libranza": "Libranzas", "embargo": "OtrasDeducciones", "sancion": "Sanciones", "sindicato": "Sindicatos",
      "anticipo": "Anticipos", "retencion": "RetencionFuente", "hora extra": "HED",
    };
    for (const [k, v] of Object.entries(map)) {
      if (n.includes(k)) return v;
    }
    return null;
  };

  const handleSave = async (et: PayrollEventTypeRow, dianElement: string, reporta: boolean) => {
    setSaving(et.id);
    const { error } = await supabase
      .from("payroll_event_types")
      .update({ dian_element: dianElement || null, reporta_nomina_electronica: reporta })
      .eq("id", et.id);
    setSaving(null);
    if (error) toast.error("No se pudo guardar", { description: error.message });
    else { toast.success(`Homologado: ${et.name}`); fetchData(); }
  };

  const applyAllSuggestions = async () => {
    let count = 0;
    for (const et of eventTypes) {
      if (et.dian_element) continue;
      const s = suggest(et.name);
      if (s) {
        await supabase.from("payroll_event_types").update({ dian_element: s }).eq("id", et.id);
        count++;
      }
    }
    toast.success(`${count} conceptos homologados automáticamente`);
    fetchData();
  };

  const totalPendientes = eventTypes.filter((e) => !e.dian_element && e.reporta_nomina_electronica).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <Tags className="h-6 w-6" /> Homologación de conceptos con la DIAN
          </h1>
          <p className="text-sm text-muted-foreground">
            Vincula cada tipo de novedad con su elemento del Anexo Técnico de nómina electrónica.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={applyAllSuggestions}>Sugerir automáticamente</Button>
      </div>

      {totalPendientes > 0 && (
        <div className="flex items-start gap-2 rounded-md bg-warning/10 p-3 text-sm text-warning">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span>{totalPendientes} concepto(s) sin homologar. La transmisión de nómina electrónica se bloquea si hay conceptos sin homologar.</span>
        </div>
      )}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Tipos de novedad</CardTitle>
          <CardDescription>{eventTypes.length} conceptos · {totalPendientes} pendientes</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Código</th>
                    <th className="pb-2 pr-3 font-medium">Nombre</th>
                    <th className="pb-2 pr-3 font-medium">Reporta</th>
                    <th className="pb-2 pr-3 font-medium">Elemento DIAN</th>
                    <th className="pb-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {eventTypes.map((et) => {
                    const pending = !et.dian_element && et.reporta_nomina_electronica;
                    return (
                      <HomologRow key={et.id} et={et} catalog={catalog} pending={!!pending} saving={saving === et.id} onSave={handleSave} />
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

function HomologRow({ et, catalog, pending, saving, onSave }: {
  et: PayrollEventTypeRow; catalog: NominaConceptCatalog[]; pending: boolean; saving: boolean;
  onSave: (et: PayrollEventTypeRow, dianElement: string, reporta: boolean) => void;
}) {
  const [dianElement, setDianElement] = useState(et.dian_element ?? "");
  const [reporta, setReporta] = useState(et.reporta_nomina_electronica ?? true);
  useEffect(() => { setDianElement(et.dian_element ?? ""); setReporta(et.reporta_nomina_electronica ?? true); }, [et]);

  return (
    <tr className={`border-b border-border/60 ${pending ? "bg-destructive/5" : ""}`}>
      <td className="py-2 pr-3 font-mono text-xs">{et.code}</td>
      <td className="py-2 pr-3 font-medium">{et.name}</td>
      <td className="py-2 pr-3">
        <label className="flex items-center gap-1 text-xs">
          <input type="checkbox" checked={reporta} onChange={(e) => setReporta(e.target.checked)} /> Sí
        </label>
      </td>
      <td className="py-2 pr-3">
        <Select value={dianElement || "none"} onValueChange={setDianElement}>
          <SelectTrigger className="h-8 w-48"><SelectValue placeholder="Sin homologar" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="none">Sin homologar</SelectItem>
            {catalog.map((c) => <SelectItem key={c.id} value={c.code}>{c.code} — {c.name}</SelectItem>)}
          </SelectContent>
        </Select>
      </td>
      <td className="py-2">
        <div className="flex items-center gap-2">
          {pending ? <Badge variant="destructive">Pendiente</Badge> : <Badge variant="success">OK</Badge>}
          <Button variant="ghost" size="icon" className="h-7 w-7" disabled={saving} onClick={() => onSave(et, dianElement, reporta)}>
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          </Button>
        </div>
      </td>
    </tr>
  );
}

export default HomologacionConceptos;
