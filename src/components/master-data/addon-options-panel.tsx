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
  CAN_MANAGE_CONTRACTS,
  type AddonDuration,
  type ContractAddonOption,
  type InventoryCategory,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload, ImageIcon } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

/** Sube la foto de un valor agregado al bucket "addon-assets" y devuelve su URL pública. */
async function uploadAddonPhoto(file: File): Promise<string | null> {
  const ext = (file.name.split(".").pop() || "png").toLowerCase().replace(/[^a-z0-9]/g, "");
  const path = `addon-${Date.now()}.${ext || "png"}`;
  const { error } = await supabase.storage.from("addon-assets").upload(path, file, { upsert: true });
  if (error) {
    toast.error("No se pudo subir la imagen", { description: error.message });
    return null;
  }
  const { data } = supabase.storage.from("addon-assets").getPublicUrl(path);
  return data.publicUrl;
}

const NONE = "none";

interface AddonOptionsPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function AddonOptionsPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "contratos",
}: AddonOptionsPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<ContractAddonOption[]>([]);
  const [durations, setDurations] = useState<AddonDuration[]>([]);
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ContractAddonOption | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ContractAddonOption | null>(null);

  const [name, setName] = useState("");
  const [durationId, setDurationId] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_CONTRACTS,
    CAN_DELETE_RECORDS
  );
  const durationsMap = new Map(durations.map((d) => [d.id, d.name]));
  const categoriesMap = new Map(categories.map((c) => [c.id, c.name]));

  const fetchData = async () => {
    setLoading(true);
    const [rowsRes, durationsRes, categoriesRes] = await Promise.all([
      supabase.from("contract_addon_options").select("*").order("name"),
      supabase.from("addon_durations").select("*").eq("status", "activo").order("name"),
      supabase
        .from("inventory_categories")
        .select("*")
        .eq("applies_to_client_contracts", true)
        .eq("status", "activo")
        .order("name"),
    ]);
    if (rowsRes.error) {
      toast.error("No se pudieron cargar los valores agregados", { description: rowsRes.error.message });
    } else {
      setRows(rowsRes.data ?? []);
    }
    setDurations(durationsRes.data ?? []);
    setCategories(categoriesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDurationId("");
    setCategoryId("");
    setStatus("activo");
    setPhotoUrl(null);
    setFormOpen(true);
  };

  const openEdit = (row: ContractAddonOption) => {
    setEditing(row);
    setName(row.name);
    setDurationId(row.duration_id ?? "");
    setCategoryId(row.inventory_category_id ?? "");
    setStatus(row.status);
    setPhotoUrl(row.photo_url ?? null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, duration_id: durationId || null, inventory_category_id: categoryId || null, photo_url: photoUrl || null, status };
    const { error } = editing
      ? await supabase.from("contract_addon_options").update(payload).eq("id", editing.id)
      : await supabase.from("contract_addon_options").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el valor agregado", { description: error.message });
      return;
    }
    toast.success(editing ? "Valor agregado actualizado" : "Valor agregado creado");
    setFormOpen(false);
    fetchData();
  };

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    const url = await uploadAddonPhoto(file);
    setUploading(false);
    if (url) setPhotoUrl(url);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("contract_addon_options").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Valor agregado eliminado");
      fetchData();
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
      let duration_id: string | null = null;
      const durationName = (row.tiempo_asignacion || "").trim();
      if (durationName) {
        const duration = durations.find(
          (d) => d.name.toLowerCase() === durationName.toLowerCase()
        );
        if (!duration) {
          errors.push(`${rowLabel} (${rowName}): no se encontró el tiempo de asignación "${durationName}"`);
          continue;
        }
        duration_id = duration.id;
      }
      const { error } = await supabase.from("contract_addon_options").insert({
        name: rowName,
        duration_id,
        status: "activo",
      });
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchData();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Servicios o beneficios adicionales seleccionables al crear un contrato o cotización de
          cliente, con su tiempo de asignación parametrizado.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo valor agregado
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay valores agregados registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Tiempo de asignación</TableHead>
              <TableHead>Categoría vinculada</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">
                  <div className="flex items-center gap-2">
                    {row.photo_url ? (
                      <img
                        src={row.photo_url}
                        alt=""
                        className="h-9 w-9 shrink-0 rounded-md border border-border object-cover"
                      />
                    ) : (
                      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
                        <ImageIcon className="h-4 w-4" />
                      </div>
                    )}
                    {row.name}
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.duration_id ? durationsMap.get(row.duration_id) ?? "—" : "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.inventory_category_id ? categoriesMap.get(row.inventory_category_id) ?? "—" : "—"}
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
            <DialogTitle>{editing ? "Editar valor agregado" : "Nuevo valor agregado"}</DialogTitle>
            <DialogDescription>
              Define el nombre y, opcionalmente, el tiempo de asignación de este valor agregado.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="addon-name">Nombre</Label>
              <Input id="addon-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Imagen (opcional)</Label>
              <div className="flex items-center gap-3">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt="Imagen del valor agregado"
                    className="h-16 w-16 rounded-md border border-border object-contain bg-white"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-md border border-dashed border-border text-muted-foreground">
                    <ImageIcon className="h-5 w-5" />
                  </div>
                )}
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm hover:bg-accent">
                  {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
                  Subir imagen
                  <input type="file" accept="image/*" className="hidden" onChange={handlePhotoChange} />
                </label>
              </div>
            </div>
            <div className="space-y-2">
              <Label>Tiempo de asignación (opcional)</Label>
              <Select value={durationId || NONE} onValueChange={(v) => setDurationId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el tiempo de asignación" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {durations.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Categoría de inventario (entregable al cliente)</Label>
              <Select value={categoryId || NONE} onValueChange={(v) => setCategoryId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Sin categoría vinculada" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin categoría vinculada</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Solo se ofrecen categorías marcadas como "aplica contratos de clientes". Al asociar este
                valor agregado a un contrato, los ítems de esta categoría se entregan al cliente.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="addon-status">Activo</Label>
              <input
                id="addon-status"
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
            <AlertDialogTitle>¿Eliminar valor agregado?</AlertDialogTitle>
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
        title="Importar valores agregados"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, tiempo_asignacion. El tiempo de asignación es opcional y debe coincidir exactamente con uno activo existente."
        templateHeaders={["nombre", "tiempo_asignacion"]}
        templateFileName="plantilla-valores-agregados"
        templateExampleRow={["Turno adicional nocturno", "1 mes"]}
        onImport={handleImportRows}
        onImported={fetchData}
      />
    </div>
  );
}
