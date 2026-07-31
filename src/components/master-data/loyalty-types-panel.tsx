import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  CAN_MANAGE_LOYALTY_TYPES,
  type InterviewType,
  type LoyaltyType,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import { parseBoolean } from "@/lib/excel-import";

interface LoyaltyTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function LoyaltyTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "clientes",
}: LoyaltyTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [types, setTypes] = useState<LoyaltyType[]>([]);
  const [interviewTypes, setInterviewTypes] = useState<InterviewType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<LoyaltyType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<LoyaltyType | null>(null);

  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [executionDays, setExecutionDays] = useState("0");
  const [sendSurvey, setSendSurvey] = useState(true);
  const [surveyDaysAfter, setSurveyDaysAfter] = useState("0");
  const [interviewTypeId, setInterviewTypeId] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_LOYALTY_TYPES,
    CAN_DELETE_RECORDS
  );
  const clientInterviewTypes = useMemo(
    () => interviewTypes.filter((t) => t.applies_to === "cliente" && t.status === "activo"),
    [interviewTypes]
  );
  const interviewTypesMap = useMemo(() => new Map(interviewTypes.map((t) => [t.id, t.name])), [interviewTypes]);

  const fetchAll = async () => {
    setLoading(true);
    const [typesRes, interviewTypesRes] = await Promise.all([
      supabase.from("loyalty_types").select("*").order("name"),
      supabase.from("interview_types").select("*").order("name"),
    ]);
    if (typesRes.error) {
      toast.error("No se pudieron cargar los tipos de fidelización", { description: typesRes.error.message });
    } else {
      setTypes(typesRes.data ?? []);
    }
    setInterviewTypes(interviewTypesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setDescription("");
    setExecutionDays("0");
    setSendSurvey(true);
    setSurveyDaysAfter("0");
    setInterviewTypeId("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (type: LoyaltyType) => {
    setEditing(type);
    setName(type.name);
    setDescription(type.description ?? "");
    setExecutionDays(String(type.execution_days));
    setSendSurvey(type.send_survey);
    setSurveyDaysAfter(type.survey_days_after != null ? String(type.survey_days_after) : "0");
    setInterviewTypeId(type.interview_type_id ?? "");
    setStatus(type.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (sendSurvey && !interviewTypeId) {
      toast.error("Selecciona el tipo de entrevista (banco de preguntas) para la encuesta");
      return;
    }
    setSubmitting(true);
    const payload = {
      name,
      description: description || null,
      execution_days: Number(executionDays) || 0,
      send_survey: sendSurvey,
      survey_days_after: sendSurvey ? Number(surveyDaysAfter) || 0 : null,
      interview_type_id: sendSurvey ? interviewTypeId : null,
      status,
    };
    const { error } = editing
      ? await supabase.from("loyalty_types").update(payload).eq("id", editing.id)
      : await supabase.from("loyalty_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de fidelización", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de fidelización actualizado" : "Tipo de fidelización creado");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("loyalty_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de fidelización eliminado");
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
      const send_survey = parseBoolean(row.enviar_encuesta);
      let interview_type_id: string | null = null;
      if (send_survey) {
        const typeName = row.tipo_entrevista || row.banco_preguntas;
        const found = clientInterviewTypes.find((t) => t.name.toLowerCase() === (typeName ?? "").toLowerCase());
        if (!found) {
          errors.push(`${rowLabel}: no se encontró el tipo de entrevista "${typeName ?? ""}"`);
          continue;
        }
        interview_type_id = found.id;
      }
      const { error } = await supabase.from("loyalty_types").insert({
        name: rowName,
        description: row.descripcion || null,
        execution_days: Number(row.dias_ejecucion) || 0,
        send_survey,
        survey_days_after: send_survey ? Number(row.dias_encuesta) || 0 : null,
        interview_type_id,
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
          Parametriza los conceptos de cuidado del cliente, sus días de ejecución y el envío de la encuesta de
          percepción del servicio.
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
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de fidelización registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Días de ejecución</TableHead>
              <TableHead>Encuesta</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {types.map((type) => (
              <TableRow key={type.id}>
                <TableCell className="font-medium">{type.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{type.execution_days} días</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {type.send_survey
                    ? `A los ${type.survey_days_after ?? 0} días (${
                        type.interview_type_id ? interviewTypesMap.get(type.interview_type_id) ?? "—" : "—"
                      })`
                    : "No envía"}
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
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de fidelización" : "Nuevo tipo de fidelización"}</DialogTitle>
            <DialogDescription>
              Define el concepto de cuidado del cliente y sus plazos de ejecución y encuesta.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="loyalty-type-name">Concepto</Label>
              <Input
                id="loyalty-type-name"
                required
                placeholder="ej. Llamada de bienvenida, Visita de cortesía trimestral"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loyalty-type-description">Descripción (opcional)</Label>
              <Textarea
                id="loyalty-type-description"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="loyalty-type-execution-days">Tiempo de ejecución (días)</Label>
              <Input
                id="loyalty-type-execution-days"
                type="number"
                min={0}
                required
                value={executionDays}
                onChange={(e) => setExecutionDays(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Plazo, en días desde que se crea el plan, para ejecutar esta acción de cuidado del cliente.
              </p>
            </div>
            <div className="space-y-3 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-sm font-medium">
                <Checkbox checked={sendSurvey} onCheckedChange={(checked) => setSendSurvey(!!checked)} />
                Enviar encuesta de percepción del servicio
              </label>
              {sendSurvey && (
                <>
                  <div className="space-y-2">
                    <Label htmlFor="loyalty-type-survey-days">Enviar encuesta a los (días)</Label>
                    <Input
                      id="loyalty-type-survey-days"
                      type="number"
                      min={0}
                      value={surveyDaysAfter}
                      onChange={(e) => setSurveyDaysAfter(e.target.value)}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>Banco de preguntas (tipo de entrevista)</Label>
                    <Select value={interviewTypeId} onValueChange={setInterviewTypeId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona un tipo de entrevista" />
                      </SelectTrigger>
                      <SelectContent>
                        {clientInterviewTypes.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    {clientInterviewTypes.length === 0 && (
                      <p className="text-xs text-muted-foreground">
                        Crea primero un tipo de entrevista con "Aplica a: Cliente" en la pestaña Tipo de entrevista.
                      </p>
                    )}
                  </div>
                </>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="loyalty-type-status">Activo</Label>
              <input
                id="loyalty-type-status"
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
            <AlertDialogTitle>¿Eliminar tipo de fidelización?</AlertDialogTitle>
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
        title="Importar tipos de fidelización"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, descripcion, dias_ejecucion, enviar_encuesta (si/no), dias_encuesta, tipo_entrevista."
        templateHeaders={["nombre", "descripcion", "dias_ejecucion", "enviar_encuesta", "dias_encuesta", "tipo_entrevista"]}
        templateFileName="plantilla-tipos-fidelizacion"
        templateExampleRow={[
          "Visita de Cortesía Trimestral",
          "Seguimiento de satisfacción del cliente",
          "90",
          "si",
          "93",
          "Encuesta de Percepción de Servicio",
        ]}
        onImport={handleImportRows}
        onImported={fetchAll}
      />
    </div>
  );
}
