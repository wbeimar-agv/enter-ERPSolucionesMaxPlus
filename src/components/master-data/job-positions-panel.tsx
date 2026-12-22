import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { JobPositionScheduleTemplate } from "@/components/master-data/job-position-schedule-template";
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
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_JOB_POSITIONS,
  type Area,
  type JobPosition,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload, CalendarDays } from "lucide-react";

const NONE = "none";

interface JobPositionsPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function JobPositionsPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "empleados",
}: JobPositionsPanelProps = {}) {
  const { profile } = useAuth();
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<JobPosition | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<JobPosition | null>(null);
  const [scheduleTarget, setScheduleTarget] = useState<JobPosition | null>(null);

  const [name, setName] = useState("");
  const [areaId, setAreaId] = useState("");
  const [canRequestPersonnel, setCanRequestPersonnel] = useState(false);
  const [affectsInventory, setAffectsInventory] = useState(true);
  const [isRuta, setIsRuta] = useState(false);
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_JOB_POSITIONS,
    CAN_DELETE_RECORDS
  );
  const areasMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);

  const fetchAll = async () => {
    setLoading(true);
    const [positionsRes, areasRes] = await Promise.all([
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("areas").select("*").eq("status", "activo").order("name"),
    ]);
    if (positionsRes.error) {
      toast.error("No se pudieron cargar los cargos", { description: positionsRes.error.message });
    } else {
      setPositions(positionsRes.data ?? []);
    }
    setAreas(areasRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setAreaId("");
    setCanRequestPersonnel(false);
    setAffectsInventory(true);
    setIsRuta(false);
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (position: JobPosition) => {
    setEditing(position);
    setName(position.name);
    setAreaId(position.area_id ?? "");
    setCanRequestPersonnel(position.can_request_personnel);
    setAffectsInventory(position.affects_inventory ?? true);
    setIsRuta(position.is_ruta);
    setStatus(position.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, area_id: areaId || null, can_request_personnel: canRequestPersonnel, affects_inventory: affectsInventory, is_ruta: isRuta, status };
    const { error } = editing
      ? await supabase.from("job_positions").update(payload).eq("id", editing.id)
      : await supabase.from("job_positions").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el cargo", { description: error.message });
      return;
    }
    toast.success(editing ? "Cargo actualizado" : "Cargo creado");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("job_positions").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Cargo eliminado");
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
      let area_id: string | null = null;
      const areaName = row.area;
      if (areaName) {
        const areaRow = areas.find((a) => a.name.toLowerCase() === areaName.toLowerCase());
        if (!areaRow) {
          errors.push(`${rowLabel}: no se encontró el área "${areaName}"`);
          continue;
        }
        area_id = areaRow.id;
      }
      const { error } = await supabase.from("job_positions").insert({ name: rowName, area_id, status: "activo" });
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
          Cargos disponibles, seleccionables al crear un empleado o registrar una entrevista, agrupados por área.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo cargo
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : positions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay cargos registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Área</TableHead>
              <TableHead>Solicita personal</TableHead>
              <TableHead>Inventario</TableHead>
              <TableHead>Ruta</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {positions.map((p) => (
              <TableRow key={p.id}>
                <TableCell className="font-medium">{p.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {p.area_id ? areasMap.get(p.area_id) ?? "—" : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={p.can_request_personnel ? "success" : "secondary"}>
                    {p.can_request_personnel ? "Sí" : "No"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={p.affects_inventory === false ? "secondary" : "success"}>
                    {p.affects_inventory === false ? "No" : "Sí"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={p.is_ruta ? "warning" : "secondary"}>
                    {p.is_ruta ? "Sí" : "No"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={p.status === "activo" ? "success" : "secondary"}>
                    {p.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setScheduleTarget(p)} title="Plantilla de horario">
                          <CalendarDays className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(p)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(p)}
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
            <DialogTitle>{editing ? "Editar cargo" : "Nuevo cargo"}</DialogTitle>
            <DialogDescription>Define el nombre del cargo y el área a la que pertenece.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="job-position-name">Nombre</Label>
              <Input id="job-position-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Área</Label>
              <Select value={areaId || NONE} onValueChange={(v) => setAreaId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un área" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {areas.map((a) => (
                    <SelectItem key={a.id} value={a.id}>
                      {a.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="job-position-can-request">Puede solicitar personal</Label>
              <input
                id="job-position-can-request"
                type="checkbox"
                checked={canRequestPersonnel}
                onChange={(e) => setCanRequestPersonnel(e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="job-position-no-inventory">No afecta inventario</Label>
              <input
                id="job-position-no-inventory"
                type="checkbox"
                checked={!affectsInventory}
                onChange={(e) => setAffectsInventory(!e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <input
                  id="job-position-is-ruta"
                  type="checkbox"
                  checked={isRuta}
                  onChange={(e) => setIsRuta(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                <Label htmlFor="job-position-is-ruta">Empleado de ruta</Label>
              </div>
              <p className="text-xs text-muted-foreground">
                Marca los cargos que rotan por varios clientes en el día (p. ej. supervisores).
                No se asignan a un cliente fijo y se monitorean en vivo sobre el mapa.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="job-position-status">Activo</Label>
              <input
                id="job-position-status"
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
            <AlertDialogTitle>¿Eliminar cargo?</AlertDialogTitle>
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
        title="Importar Cargos"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, area."
        templateHeaders={["nombre", "area"]}
        templateFileName="plantilla-cargos"
        templateExampleRow={["Auxiliar de Aseo", "Operaciones"]}
        onImport={handleImportRows}
        onImported={fetchAll}
      />

      <Dialog open={!!scheduleTarget} onOpenChange={(open) => !open && setScheduleTarget(null)}>
        <DialogContent className="max-h-[90vh] max-w-3xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Plantilla de horario — {scheduleTarget?.name}</DialogTitle>
            <DialogDescription>
              Define el horario plantilla para este cargo. Se precarga automáticamente al crear un empleado con este cargo.
            </DialogDescription>
          </DialogHeader>
          {scheduleTarget && (
            <JobPositionScheduleTemplate jobPositionId={scheduleTarget.id} canEdit={canManage} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
