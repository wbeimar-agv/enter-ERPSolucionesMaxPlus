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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, Trash2, MapPin } from "lucide-react";
import { type TaxRate } from "@/lib/types";

interface CityRow {
  id: string;
  name: string;
  ica_pct: number;
}

export function IcaRatesPanel() {
  const [rates, setRates] = useState<TaxRate[]>([]);
  const [cities, setCities] = useState<CityRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState<string | null>(null);
  const [form, setForm] = useState({
    tax_type: "ReteICA",
    rate: "",
    municipality: "",
    description: "",
    vigencia_year: String(new Date().getFullYear()),
    base_min_uvt: "0",
  });

  const fetchRates = useCallback(async () => {
    setLoading(true);
    const [taxRes, cityRes] = await Promise.all([
      supabase
        .from("tax_rates")
        .select("*")
        .in("tax_type", ["ICA", "ReteICA"])
        .order("municipality"),
      supabase.from("cities").select("id, name, ica_pct").eq("status", "activo").order("name"),
    ]);
    setRates((taxRes.data ?? []) as TaxRate[]);
    setCities((cityRes.data ?? []) as CityRow[]);
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchRates();
  }, [fetchRates]);

  const onCitySelect = (cityId: string) => {
    const city = cities.find((c) => c.id === cityId);
    if (city) {
      setForm((f) => ({
        ...f,
        municipality: city.name,
        rate: city.ica_pct > 0 ? String(city.ica_pct) : f.rate,
      }));
    }
  };

  const add = async () => {
    if (!form.rate.trim()) {
      toast.error("La tarifa de ICA es obligatoria");
      return;
    }
    setSaving(true);
    const { error } = await supabase.from("tax_rates").insert({
      tax_type: form.tax_type,
      rate: Number(form.rate) || 0,
      base_min_uvt: Number(form.base_min_uvt) || 0,
      vigencia_year: Number(form.vigencia_year) || new Date().getFullYear(),
      municipality: form.municipality || null,
      description: form.description || null,
    });
    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success("Tarifa ICA guardada");
    setForm((f) => ({ ...f, rate: "", municipality: "", description: "" }));
    fetchRates();
  };

  const remove = async (id: string) => {
    setDeleting(id);
    const { error } = await supabase.from("tax_rates").delete().eq("id", id);
    setDeleting(null);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
      return;
    }
    toast.success("Tarifa eliminada");
    fetchRates();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <MapPin className="h-4 w-4" />
          ICA por municipio
        </CardTitle>
        <CardDescription>
          Parametriza las tarifas de ICA y ReteICA por municipio. El municipio se selecciona desde las
          ciudades parametrizadas en Ubicación (Tablas Maestras), y trae el porcentaje de ICA configurado
          allí. Estas tarifas aparecen como opciones al crear facturas.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {/* Formulario de alta */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="space-y-1">
            <Label className="text-xs">Tipo</Label>
            <Select value={form.tax_type} onValueChange={(v) => setForm({ ...form, tax_type: v })}>
              <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="ReteICA">ReteICA</SelectItem>
                <SelectItem value="ICA">ICA</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Municipio (ciudad) *</Label>
            <Select value={form.municipality || "none"} onValueChange={(v) => v !== "none" && onCitySelect(v)}>
              <SelectTrigger className="h-8"><SelectValue placeholder="Selecciona ciudad" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin seleccionar</SelectItem>
                {cities.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}{c.ica_pct > 0 ? ` — ICA ${c.ica_pct}%` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Tarifa % *</Label>
            <Input type="number" className="h-8" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value })} placeholder="Ej. 0.8" />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Año</Label>
            <Input type="number" className="h-8" value={form.vigencia_year} onChange={(e) => setForm({ ...form, vigencia_year: e.target.value })} />
          </div>
          <div className="space-y-1 sm:col-span-4">
            <Label className="text-xs">Descripción (opcional)</Label>
            <Input className="h-8" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ej. ICA actividad 7121 - Bogotá" />
          </div>
        </div>
        {cities.length === 0 && (
          <p className="text-xs text-muted-foreground">
            No hay ciudades parametrizadas. Crea ciudades con su porcentaje de ICA en Tablas Maestras →
            Ubicación → Ciudades.
          </p>
        )}
        <Button size="sm" onClick={add} disabled={saving}>
          {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
          Agregar tarifa
        </Button>

        {/* Listado */}
        {loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Tipo</th>
                  <th className="pb-2 pr-3 font-medium">Municipio</th>
                  <th className="pb-2 pr-3 text-right font-medium">Tarifa %</th>
                  <th className="pb-2 pr-3 font-medium">Año</th>
                  <th className="pb-2 pr-3 font-medium">Descripción</th>
                  <th className="pb-2"></th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => (
                  <tr key={r.id} className="border-b border-border/60">
                    <td className="py-2 pr-3">
                      <Badge variant="outline" className="text-[10px]">{r.tax_type}</Badge>
                    </td>
                    <td className="py-2 pr-3 font-medium">{r.municipality ?? "—"}</td>
                    <td className="py-2 pr-3 text-right font-medium">{r.rate}%</td>
                    <td className="py-2 pr-3 text-muted-foreground">{r.vigencia_year}</td>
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
                {rates.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">
                      No hay tarifas de ICA parametrizadas. Agrega la primera con el formulario de arriba.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}

        {rates.length > 0 && (
          <p className="text-xs text-muted-foreground">
            Total: {rates.length} tarifa(s). Estas tarifas aparecen en el selector de ICA al crear o editar facturas.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
