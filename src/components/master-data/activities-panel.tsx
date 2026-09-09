import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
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
  CAN_MANAGE_ACTIVITIES,
  type Activity,
  type JobPosition,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, FileText, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

function sanitizeStorageKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}

interface ActivitiesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ActivitiesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "empleados",
}: ActivitiesPanelProps = {}) {
  const { profile } = useAuth();
  const [activities, setActivities] = useState<Activity[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [jobPositionId, setJobPositionId] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [existingPdfUrl, setExistingPdfUrl] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_ACTIVITIES,
    CAN_DELETE_RECORDS
  );
  const positionsMap = new Map(positions.map((p) => [p.id, p.name]));

  const fetchAll = async () => {
    setLoading(true);
    const [activitiesRes, positionsRes] = await Promise.all([
      supabase.from("activities").select("*").is("client_id", null).order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
    ]);
    if (activitiesRes.error) {
      toast.error("No se pudieron cargar las actividades", { description: activitiesRes.error.message });
    } else {
      setActivities(activitiesRes.data ?? []);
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
    setDescription("");
    setJobPositionId("");
    setStatus("activo");
    setPdfFile(null);
    setExistingPdfUrl(null);
    setFormOpen(true);
  };

  const openEdit = (activity: Activity) => {
    setEditing(activity);
    setName(activity.name);
    setDescription(activity.description ?? "");
    setJobPositionId(activity.job_position_id);
    setStatus(activity.status);
    setPdfFile(null);
    setExistingPdfUrl(activity.instructions_pdf_url);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!jobPositionId) {
      toast.error("Selecciona el cargo asociado");
      return;
    }
    setSubmitting(true);

    let instructionsPdfUrl = existingPdfUrl;
    if (pdfFile) {
      const key = `${sanitizeStorageKey(name)}-${Date.now()}.pdf`;
      const { error: uploadError } = await supabase.storage
        .from("activity-instructions")
        .upload(key, pdfFile, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir el PDF", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("activity-instructions").getPublicUrl(key);
      instructionsPdfUrl = publicUrlData.publicUrl;
    }

    const payload = {
      name,
      description: description || null,
      job_position_id: jobPositionId,
      instructions_pdf_url: instructionsPdfUrl,
      status,
    };
    const { error } = editing
      ? await supabase.from("activities").update(payload).eq("id", editing.id)
      : await supabase.from("activities").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la actividad", { description: error.message });
      return;
    }
    toast.success(editing ? "Actividad actualizada" : "Actividad creada");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("activities").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Actividad eliminada");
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
      const cargoName = (row.cargo || "").trim();
      if (!cargoName) {
        errors.push(`${rowLabel} (${rowName}): falta la columna "cargo"`);
        continue;
      }
      const position = positions.find(
        (p) => p.name.toLowerCase() === cargoName.toLowerCase()
      );
      if (!position) {
        errors.push(`${rowLabel} (${rowName}): no se encontró el cargo "${cargoName}"`);
        continue;
      }
      const description = (row.descripcion || "").trim();
      const { error } = await supabase.from("activities").insert({
        name: rowName,
        description: description || null,
        job_position_id: position.id,
        instructions_pdf_url: null,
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
          Actividades asociadas a un cargo específico, cada una con su PDF de instrucciones. Se usan para armar el
          cronograma del cargo y los planes de trabajo de los empleados.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva actividad
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : activities.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay actividades registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Cargo</TableHead>
              <TableHead>Instrucciones</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {activities.map((a) => (
              <TableRow key={a.id}>
                <TableCell className="font-medium">{a.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {positionsMap.get(a.job_position_id) ?? "—"}
                </TableCell>
                <TableCell>
                  {a.instructions_pdf_url ? (
                    <a
                      href={a.instructions_pdf_url}
                      target="_blank"
                      rel="noreferrer"
                      className="flex items-center gap-1 text-sm text-primary hover:underline"
                    >
                      <FileText className="h-3.5 w-3.5" />
                      Ver PDF
                    </a>
                  ) : (
                    <span className="text-xs text-muted-foreground">Sin PDF</span>
                  )}
                </TableCell>
                <TableCell>
                  <Badge variant={a.status === "activo" ? "success" : "secondary"}>
                    {a.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(a)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(a)}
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
            <DialogTitle>{editing ? "Editar actividad" : "Nueva actividad"}</DialogTitle>
            <DialogDescription>
              Cada actividad pertenece a un único cargo y puede tener un PDF de instrucciones específico.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="activity-name">Nombre</Label>
              <Input id="activity-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Cargo</Label>
              <Select value={jobPositionId} onValueChange={setJobPositionId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cargo" />
                </SelectTrigger>
                <SelectContent>
                  {positions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-description">Descripción</Label>
              <Textarea
                id="activity-description"
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="activity-pdf">PDF de instrucciones</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="activity-pdf"
                  type="file"
                  accept="application/pdf"
                  onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
                />
                <Upload className="h-4 w-4 shrink-0 text-muted-foreground" />
              </div>
              {existingPdfUrl && !pdfFile && (
                <a
                  href={existingPdfUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center gap-1 text-xs text-primary hover:underline"
                >
                  <FileText className="h-3 w-3" />
                  Ver PDF actual
                </a>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="activity-status">Activo</Label>
              <input
                id="activity-status"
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
            <AlertDialogTitle>¿Eliminar actividad?</AlertDialogTitle>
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
        title="Importar actividades"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, cargo, descripcion. El cargo debe coincidir exactamente con un cargo activo. El PDF de instrucciones no se importa; puedes agregarlo luego editando la actividad."
        templateHeaders={["nombre", "cargo", "descripcion"]}
        templateFileName="plantilla-actividades"
        templateExampleRow={[
          "Barrido de zonas comunes",
          "Auxiliar de Aseo",
          "Barrido y trapeado de pasillos y áreas comunes",
        ]}
        onImport={handleImportRows}
        onImported={fetchAll}
      />
    </div>
  );
}
