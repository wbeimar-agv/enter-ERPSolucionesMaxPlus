import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_SERVICE_TYPES,
  type JobPosition,
  type ModuleKey,
  type ServiceType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

const NONE = "none";

interface ServiceTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ServiceTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "contratos",
}: ServiceTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<ServiceType[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceType | null>(null);

  const [name, setName] = useState("");
  const [jobPositionId, setJobPositionId] = useState<string>("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_SERVICE_TYPES,
    CAN_DELETE_RECORDS
  );
  const positionsMap = new Map(positions.map((p) => [p.id, p.name]));

  const fetchAll = async () => {
    setLoading(true);
    const [typesRes, positionsRes] = await Promise.all([
      supabase.from("service_types").select("*").order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
    ]);
    if (typesRes.error) {
      toast.error("No se pudieron cargar los tipos de servicio", { description: typesRes.error.message });
    } else {
      setRows(typesRes.data ?? []);
    }
    setPositions(positionsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setJobPositionId("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: ServiceType) => {
    setEditing(row);
    setName(row.name);
    setJobPositionId(row.job_position_id ?? "");
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      toast.error("El nombre es obligatorio");
      return;
    }
    setSubmitting(true);
    const payload = {
      name: name.trim(),
      job_position_id: jobPositionId || null,
      status,
    };
    const { error } = editing
      ? await supabase.from("service_types").update(payload).eq("id", editing.id)
      : await supabase.from("service_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de servicio", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de servicio actualizado" : "Tipo de servicio creado");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("service_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de servicio eliminado");
      fetchAll();
    }
    setDeleteTarget(null);
  };

  const handleImportRows = async (importedRows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < importedRows.length; i++) {
      const row = importedRows[i];
      const rowLabel = `Fila ${i + 2}`;
      const rowName = (row.nombre || row.name || "").trim();
      if (!rowName) {
        errors.push(`${rowLabel}: falta la columna "nombre"`);
        continue;
      }
      const cargoName = (row.cargo || "").trim();
      let jobPositionId: string | null = null;
      if (cargoName) {
        const position = positions.find((p) => p.name.toLowerCase() === cargoName.toLowerCase());
        if (!position) {
          errors.push(`${rowLabel} (${rowName}): no se encontró el cargo "${cargoName}"`);
          continue;
        }
        jobPositionId = position.id;
      }
      const { error } = await supabase.from("service_types").insert({
        name: rowName,
        job_position_id: jobPositionId,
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
          Tipos de servicio contratables. Al asociar un cargo, el contrato de cliente propone
          automáticamente los días y horarios del cronograma maestro de ese cargo.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo registro
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de servicio registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Cargo asociado</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.job_position_id ? positionsMap.get(row.job_position_id) ?? "—" : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={row.status === "activo" ? "success" : "secondary"}>
                    {row.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(row)}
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
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de servicio" : "Nuevo tipo de servicio"}</DialogTitle>
            <DialogDescription>
              Asocia un cargo para proponer su cronograma al contratar este servicio.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="service-type-name">Nombre</Label>
              <Input id="service-type-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cargo asociado (opcional)</Label>
              <Select value={jobPositionId || NONE} onValueChange={(v) => setJobPositionId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sin cargo asociado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin cargo asociado</SelectItem>
                  {positions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="service-type-status">Activo</Label>
              <input
                id="service-type-status"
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
            <AlertDialogTitle>¿Eliminar tipo de servicio?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{deleteTarget?.name}". Los contratos que usen este servicio no se verán afectados,
              pero ya no podrá seleccionarse en nuevos contratos.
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
        title="Importar tipos de servicio"
        description='Sube un archivo Excel (.xlsx) con las columnas: nombre, cargo. Solo "nombre" es obligatorio; "cargo" debe coincidir exactamente con un cargo activo.'
        templateHeaders={["nombre", "cargo"]}
        templateFileName="plantilla-tipos-servicio"
        templateExampleRow={["Aseo", "Auxiliar de Aseo"]}
        onImport={handleImportRows}
        onImported={fetchAll}
      />
    </div>
  );
}
