import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_CONTRACT_TYPES,
  type ContractAppliesTo,
  type ContractType,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import { parseBoolean } from "@/lib/excel-import";

const EMPTY_SCOPE = {
  requires_staff_count: true,
  requires_shift_times: true,
  requires_days_of_week: true,
  requires_monthly_rate: true,
  requires_billing_terms: true,
};

interface ContractTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ContractTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "contratos",
}: ContractTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [types, setTypes] = useState<ContractType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ContractType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContractType | null>(null);

  const [name, setName] = useState("");
  const [appliesTo, setAppliesTo] = useState<ContractAppliesTo>("cliente");
  const [scope, setScope] = useState(EMPTY_SCOPE);
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_CONTRACT_TYPES,
    CAN_DELETE_RECORDS
  );

  const fetchTypes = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("contract_types").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar los tipos de contrato", { description: error.message });
    } else {
      setTypes(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchTypes();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setAppliesTo("cliente");
    setScope(EMPTY_SCOPE);
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (type: ContractType) => {
    setEditing(type);
    setName(type.name);
    setAppliesTo(type.applies_to);
    setScope({
      requires_staff_count: type.requires_staff_count,
      requires_shift_times: type.requires_shift_times,
      requires_days_of_week: type.requires_days_of_week,
      requires_monthly_rate: type.requires_monthly_rate,
      requires_billing_terms: type.requires_billing_terms,
    });
    setStatus(type.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, applies_to: appliesTo, status, ...scope };
    const { error } = editing
      ? await supabase.from("contract_types").update(payload).eq("id", editing.id)
      : await supabase.from("contract_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de contrato", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de contrato actualizado" : "Tipo de contrato creado");
    setFormOpen(false);
    fetchTypes();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("contract_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de contrato eliminado");
      fetchTypes();
    }
    setDeleteTarget(null);
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;
      const rowName = row.nombre || row.name;
      if (!rowName) {
        errors.push(`${rowLabel}: falta la columna "nombre"`);
        continue;
      }
      const rawAppliesTo = (row.aplica_a || "cliente").toLowerCase();
      const applies_to: ContractAppliesTo = rawAppliesTo === "empleado" ? "empleado" : "cliente";
      // The 5 scope flags default to true when empty (same as EMPTY_SCOPE in the manual form).
      const scope = {
        requires_staff_count: row.cantidad_personal ? parseBoolean(row.cantidad_personal) : true,
        requires_shift_times: row.horario ? parseBoolean(row.horario) : true,
        requires_days_of_week: row.dias_semana ? parseBoolean(row.dias_semana) : true,
        requires_monthly_rate: row.tarifa_mensual ? parseBoolean(row.tarifa_mensual) : true,
        requires_billing_terms: row.condiciones_facturacion
          ? parseBoolean(row.condiciones_facturacion)
          : true,
      };
      const { error } = await supabase.from("contract_types").insert({
        name: rowName,
        applies_to,
        status: "activo",
        ...scope,
      });
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchTypes();
    return { success, errors };
  };

  const scopeFields: { key: keyof typeof EMPTY_SCOPE; label: string }[] = [
    { key: "requires_staff_count", label: "Cantidad de personal pactado" },
    { key: "requires_shift_times", label: "Horario (hora inicio/fin)" },
    { key: "requires_days_of_week", label: "Días de la semana" },
    { key: "requires_monthly_rate", label: "Tarifa / salario mensual" },
    { key: "requires_billing_terms", label: "Condiciones de facturación" },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define los tipos de contrato disponibles y a quién aplican (cliente o empleado). Cada tipo
          controla qué campos de alcance se piden al crear el contrato.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo tipo
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : types.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de contrato registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Aplica a</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((type) => (
              <TableRow key={type.id}>
                <TableCell className="font-medium">{type.name}</TableCell>
                <TableCell>
                  <Badge variant="secondary">{type.applies_to === "cliente" ? "Cliente" : "Empleado"}</Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={type.status === "activo" ? "success" : "secondary"}>
                    {type.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(type)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(type)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de contrato" : "Nuevo tipo de contrato"}</DialogTitle>
            <DialogDescription>
              Los campos marcados abajo serán obligatorios/visibles al crear un contrato de este tipo.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="contract-type-name">Nombre</Label>
              <Input id="contract-type-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Aplica a</Label>
              <Select value={appliesTo} onValueChange={(v) => setAppliesTo(v as ContractAppliesTo)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cliente">Contrato con clientes</SelectItem>
                  <SelectItem value="empleado">Contrato de empleados</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Campos de alcance requeridos</Label>
              <div className="space-y-2 pt-1">
                {scopeFields.map((field) => (
                  <label key={field.key} className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={scope[field.key]}
                      onCheckedChange={(checked) =>
                        setScope((s) => ({ ...s, [field.key]: !!checked }))
                      }
                    />
                    {field.label}
                  </label>
                ))}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="contract-type-status">Activo</Label>
              <input
                id="contract-type-status"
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
            <AlertDialogTitle>¿Eliminar tipo de contrato?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}".</AlertDialogDescription>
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
        title="Importar tipos de contrato"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, aplica_a (cliente/empleado), cantidad_personal, horario, dias_semana, tarifa_mensual, condiciones_facturacion. Las 5 últimas columnas son si/no; si se dejan vacías se asume 'si'."
        templateHeaders={[
          "nombre",
          "aplica_a",
          "cantidad_personal",
          "horario",
          "dias_semana",
          "tarifa_mensual",
          "condiciones_facturacion",
        ]}
        templateFileName="plantilla-tipos-contrato"
        templateExampleRow={[
          "Contrato civil por servicios",
          "cliente",
          "si",
          "si",
          "si",
          "si",
          "si",
        ]}
        onImport={handleImportRows}
        onImported={fetchTypes}
      />
    </div>
  );
}
