import { useEffect, useMemo, useState } from "react";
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
  CAN_MANAGE_PERMISSION_TYPES,
  type JobPosition,
  type ModuleKey,
  type PermissionType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import { parseBoolean } from "@/lib/excel-import";

const NONE = "none";

interface PermissionTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function PermissionTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "empleados",
}: PermissionTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [types, setTypes] = useState<PermissionType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<PermissionType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PermissionType | null>(null);

  const [name, setName] = useState("");
  const [isLegal, setIsLegal] = useState(false);
  const [causesDeduction, setCausesDeduction] = useState(false);
  const [deductionHours, setDeductionHours] = useState("");
  const [approvingJobPositionId, setApprovingJobPositionId] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_PERMISSION_TYPES
  );
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);

  const fetchAll = async () => {
    setLoading(true);
    const [typesRes, jobPositionsRes] = await Promise.all([
      supabase.from("permission_types").select("*").order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
    ]);
    if (typesRes.error) {
      toast.error("No se pudieron cargar los tipos de permiso", { description: typesRes.error.message });
    } else {
      setTypes(typesRes.data ?? []);
    }
    setJobPositions(jobPositionsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setIsLegal(false);
    setCausesDeduction(false);
    setDeductionHours("");
    setApprovingJobPositionId("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (type: PermissionType) => {
    setEditing(type);
    setName(type.name);
    setIsLegal(type.is_legal);
    setCausesDeduction(type.causes_payroll_deduction);
    setDeductionHours(type.deduction_hours != null ? String(type.deduction_hours) : "");
    setApprovingJobPositionId(type.approving_job_position_id ?? "");
    setStatus(type.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      name,
      is_legal: isLegal,
      causes_payroll_deduction: causesDeduction,
      deduction_hours: causesDeduction && deductionHours ? Number(deductionHours) : null,
      approving_job_position_id: approvingJobPositionId || null,
      status,
    };
    const { error } = editing
      ? await supabase.from("permission_types").update(payload).eq("id", editing.id)
      : await supabase.from("permission_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de permiso", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de permiso actualizado" : "Tipo de permiso creado");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("permission_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de permiso eliminado");
      fetchAll();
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
      const causesDeductionRow = parseBoolean(row.hace_deduccion);
      let approving_job_position_id: string | null = null;
      const jobPositionName = row.cargo_autoriza;
      if (jobPositionName) {
        const found = jobPositions.find((jp) => jp.name.toLowerCase() === jobPositionName.toLowerCase());
        if (!found) {
          errors.push(`${rowLabel}: no se encontró el cargo "${jobPositionName}"`);
          continue;
        }
        approving_job_position_id = found.id;
      }
      const { error } = await supabase.from("permission_types").insert({
        name: rowName,
        is_legal: parseBoolean(row.es_ley),
        causes_payroll_deduction: causesDeductionRow,
        deduction_hours: causesDeductionRow && row.horas_deduccion ? Number(row.horas_deduccion) : null,
        approving_job_position_id,
        status: "activo",
      });
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchAll();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Parametriza los conceptos de permiso, si son de ley, si deducen horas de nómina y el cargo que autoriza.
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
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de permiso registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>De ley</TableHead>
              <TableHead>Deducción de nómina</TableHead>
              <TableHead>Cargo que autoriza</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((t) => (
              <TableRow key={t.id}>
                <TableCell className="font-medium">{t.name}</TableCell>
                <TableCell>
                  <Badge variant={t.is_legal ? "success" : "secondary"}>{t.is_legal ? "Sí" : "No"}</Badge>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {t.causes_payroll_deduction ? `Sí (${t.deduction_hours ?? 0} h)` : "No"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {t.approving_job_position_id ? jobPositionsMap.get(t.approving_job_position_id) ?? "—" : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={t.status === "activo" ? "success" : "secondary"}>
                    {t.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(t)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(t)}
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
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de permiso" : "Nuevo tipo de permiso"}</DialogTitle>
            <DialogDescription>
              Define el concepto de permiso, su naturaleza legal y el efecto sobre la nómina.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="permission-type-name">Nombre</Label>
              <Input
                id="permission-type-name"
                required
                placeholder="ej. Licencia de luto, Calamidad doméstica, Permiso personal"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={isLegal} onCheckedChange={(v) => setIsLegal(!!v)} />
              Es un permiso de ley
            </label>
            <div className="space-y-3 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox checked={causesDeduction} onCheckedChange={(v) => setCausesDeduction(!!v)} />
                Hace deducción de nómina
              </label>
              {causesDeduction && (
                <div className="space-y-2">
                  <Label htmlFor="permission-type-hours">Cantidad de horas a deducir</Label>
                  <Input
                    id="permission-type-hours"
                    type="number"
                    step="0.5"
                    min={0}
                    value={deductionHours}
                    onChange={(e) => setDeductionHours(e.target.value)}
                  />
                </div>
              )}
            </div>
            <div className="space-y-2">
              <Label>Cargo que autoriza</Label>
              <Select
                value={approvingJobPositionId || NONE}
                onValueChange={(v) => setApprovingJobPositionId(v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cargo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {jobPositions.map((jp) => (
                    <SelectItem key={jp.id} value={jp.id}>
                      {jp.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="permission-type-status">Activo</Label>
              <input
                id="permission-type-status"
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
            <AlertDialogTitle>¿Eliminar tipo de permiso?</AlertDialogTitle>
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
        title="Importar tipos de permiso"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, es_ley (si/no), hace_deduccion (si/no), horas_deduccion, cargo_autoriza."
        templateHeaders={["nombre", "es_ley", "hace_deduccion", "horas_deduccion", "cargo_autoriza"]}
        templateFileName="plantilla-tipos-permiso"
        templateExampleRow={["Licencia por Luto", "si", "no", "", "Director de Gestión Humana"]}
        onImport={handleImportRows}
        onImported={fetchAll}
      />
    </div>
  );
}
