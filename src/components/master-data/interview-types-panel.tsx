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
  CAN_MANAGE_INTERVIEW_TYPES,
  INTERVIEW_TYPE_APPLIES_TO_LABELS,
  type InterviewType,
  type InterviewTypeAppliesTo,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

const VALID_APPLIES_TO: InterviewTypeAppliesTo[] = ["empleado", "cliente", "otro"];

interface InterviewTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function InterviewTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "entrevistas",
}: InterviewTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [types, setTypes] = useState<InterviewType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<InterviewType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InterviewType | null>(null);

  const [name, setName] = useState("");
  const [appliesTo, setAppliesTo] = useState<InterviewTypeAppliesTo>("cliente");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_INTERVIEW_TYPES,
    CAN_DELETE_RECORDS
  );

  const fetchTypes = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("interview_types").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar los tipos de entrevista", { description: error.message });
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
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (type: InterviewType) => {
    setEditing(type);
    setName(type.name);
    setAppliesTo(type.applies_to as InterviewTypeAppliesTo);
    setStatus(type.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, applies_to: appliesTo, status };
    const { error } = editing
      ? await supabase.from("interview_types").update(payload).eq("id", editing.id)
      : await supabase.from("interview_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de entrevista", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de entrevista actualizado" : "Tipo de entrevista creado");
    setFormOpen(false);
    fetchTypes();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("interview_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de entrevista eliminado");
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
      const rawAppliesTo = (row.aplica_a || row.applies_to || "cliente").toLowerCase();
      const applies_to = VALID_APPLIES_TO.includes(rawAppliesTo as InterviewTypeAppliesTo)
        ? rawAppliesTo
        : "cliente";
      const { error } = await supabase
        .from("interview_types")
        .insert({ name: rowName, applies_to, status: "activo" });
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchTypes();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Clasifica el banco de preguntas según a quién va dirigido (entrevistas de personal, encuestas de
          percepción de clientes, etc.).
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
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de entrevista registrados.</p>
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
                  <Badge variant="secondary">
                    {INTERVIEW_TYPE_APPLIES_TO_LABELS[type.applies_to as InterviewTypeAppliesTo]}
                  </Badge>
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
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de entrevista" : "Nuevo tipo de entrevista"}</DialogTitle>
            <DialogDescription>
              Define para quién se usará este banco de preguntas.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="interview-type-name">Nombre</Label>
              <Input id="interview-type-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Aplica a</Label>
              <Select value={appliesTo} onValueChange={(v) => setAppliesTo(v as InterviewTypeAppliesTo)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="empleado">Empleado</SelectItem>
                  <SelectItem value="cliente">Cliente</SelectItem>
                  <SelectItem value="otro">Otro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="interview-type-status">Activo</Label>
              <input
                id="interview-type-status"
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
            <AlertDialogTitle>¿Eliminar tipo de entrevista?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{deleteTarget?.name}". Las preguntas asociadas quedarán sin este tipo.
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
        title="Importar tipos de entrevista"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, aplica_a (empleado/cliente/otro)."
        templateHeaders={["nombre", "aplica_a"]}
        templateFileName="plantilla-tipos-entrevista"
        templateExampleRow={["Entrevista de Selección Operativo", "cliente"]}
        onImport={handleImportRows}
        onImported={fetchTypes}
      />
    </div>
  );
}
