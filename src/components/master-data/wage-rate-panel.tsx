import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CAN_MANAGE_WAGE_RATES, WAGE_UNIT_LABELS, type WageRateParameter, type WageUnit } from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

export function WageRatePanel() {
  const { profile } = useAuth();
  const [rates, setRates] = useState<WageRateParameter[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<WageRateParameter | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<WageRateParameter | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [value, setValue] = useState("0");
  const [unit, setUnit] = useState<WageUnit>("cop");
  const [description, setDescription] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const canManage = profile ? CAN_MANAGE_WAGE_RATES.includes(profile.role) : false;

  const fetchRates = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("wage_rate_parameters").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar las tarifas", { description: error.message });
    } else {
      setRates(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRates();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setName("");
    setValue("0");
    setUnit("cop");
    setDescription("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (rate: WageRateParameter) => {
    setEditing(rate);
    setCode(rate.code);
    setName(rate.name);
    setValue(String(rate.value));
    setUnit(rate.unit);
    setDescription(rate.description ?? "");
    setStatus(rate.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      code,
      name,
      value: Number(value) || 0,
      unit,
      description: description || null,
      status,
    };
    const { error } = editing
      ? await supabase.from("wage_rate_parameters").update(payload).eq("id", editing.id)
      : await supabase.from("wage_rate_parameters").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la tarifa", { description: error.message });
      return;
    }
    toast.success(editing ? "Tarifa actualizada" : "Tarifa creada");
    setFormOpen(false);
    fetchRates();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("wage_rate_parameters").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tarifa eliminada");
      fetchRates();
    }
    setDeleteTarget(null);
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;
      const rowCode = row.codigo || row.code;
      const rowName = row.nombre || row.name;
      if (!rowCode || !rowName) {
        errors.push(`${rowLabel}: faltan las columnas "codigo" y/o "nombre"`);
        continue;
      }
      const rawUnit = (row.unidad || row.unit || "cop").toLowerCase();
      const unit: WageUnit = rawUnit === "percent" || rawUnit === "porcentaje" ? "percent" : "cop";
      const { error } = await supabase.from("wage_rate_parameters").insert({
        code: rowCode,
        name: rowName,
        value: Number(row.valor || row.value) || 0,
        unit,
        description: row.descripcion || null,
        status: "activo",
      });
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchRates();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Parámetros salariales de referencia (Colombia). Ajusta los valores anualmente según el
          decreto de salario mínimo y transporte vigente.
        </p>
        {canManage && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva tarifa
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rates.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tarifas registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Concepto</TableHead>
              <TableHead>Valor</TableHead>
              <TableHead>Unidad</TableHead>
              <TableHead>Estado</TableHead>
              {canManage && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rates.map((rate) => (
              <TableRow key={rate.id}>
                <TableCell>
                  <div className="font-medium">{rate.name}</div>
                  {rate.description && <div className="text-xs text-muted-foreground">{rate.description}</div>}
                </TableCell>
                <TableCell className="font-medium">
                  {rate.unit === "cop"
                    ? `$ ${rate.value.toLocaleString("es-CO")}`
                    : `${rate.value}%`}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{WAGE_UNIT_LABELS[rate.unit]}</TableCell>
                <TableCell>
                  <Badge variant={rate.status === "activo" ? "success" : "secondary"}>
                    {rate.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(rate)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(rate)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tarifa" : "Nueva tarifa"}</DialogTitle>
            <DialogDescription>
              Define un concepto salarial (valor en pesos o porcentaje de recargo).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="wage-code">Código (identificador único)</Label>
              <Input
                id="wage-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ej. hora_extra_diurna"
                disabled={!!editing}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="wage-name">Nombre</Label>
              <Input id="wage-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="wage-value">Valor</Label>
                <Input
                  id="wage-value"
                  type="number"
                  step="0.01"
                  required
                  value={value}
                  onChange={(e) => setValue(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label>Unidad</Label>
                <Select value={unit} onValueChange={(v) => setUnit(v as WageUnit)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="cop">Pesos (COP)</SelectItem>
                    <SelectItem value="percent">Porcentaje (%)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="wage-description">Descripción / base legal</Label>
              <Textarea
                id="wage-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="wage-status">Activo</Label>
              <input
                id="wage-status"
                type="checkbox"
                checked={status === "activo"}
                onChange={(e) => setStatus(e.target.checked ? "activo" : "inactivo")}
                className="h-4 w-4 accent-primary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar tarifa?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{deleteTarget?.name}". Los empleados que la tengan seleccionada dejarán de sumarla.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Importar tarifas"
        description="Sube un archivo Excel (.xlsx) con las columnas: codigo, nombre, valor, unidad (cop/percent), descripcion."
        templateHeaders={["codigo", "nombre", "valor", "unidad", "descripcion"]}
        templateFileName="plantilla-tarifas"
        templateExampleRow={["auxilio_transporte", "Auxilio de Transporte", "200000", "cop", "Valor legal vigente"]}
        onImport={handleImportRows}
        onImported={fetchRates}
      />
    </div>
  );
}
