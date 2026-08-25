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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  CAN_MANAGE_INTERVIEWS,
  INTERVIEW_QUESTION_TYPE_LABELS,
  type InterviewQuestion,
  type InterviewQuestionOption,
  type InterviewQuestionType,
  type InterviewType,
  type ModuleKey,
  type ServiceType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, X, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

interface OptionDraft {
  id?: string;
  option_label: string;
  score: string;
}

const EMPTY_OPTIONS: OptionDraft[] = [
  { option_label: "", score: "1" },
  { option_label: "", score: "5" },
];

interface InterviewQuestionsPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function InterviewQuestionsPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "entrevistas",
}: InterviewQuestionsPanelProps = {}) {
  const { profile } = useAuth();
  const [questions, setQuestions] = useState<InterviewQuestion[]>([]);
  const [optionsByQuestion, setOptionsByQuestion] = useState<Record<string, InterviewQuestionOption[]>>({});
  const [interviewTypes, setInterviewTypes] = useState<InterviewType[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<InterviewQuestion | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InterviewQuestion | null>(null);

  const [questionText, setQuestionText] = useState("");
  const [category, setCategory] = useState("");
  const [interviewTypeId, setInterviewTypeId] = useState("");
  const [serviceTypeId, setServiceTypeId] = useState("");
  const [questionType, setQuestionType] = useState<InterviewQuestionType>("opcion_unica");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [options, setOptions] = useState<OptionDraft[]>(EMPTY_OPTIONS);
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_INTERVIEWS,
    CAN_DELETE_RECORDS
  );
  const interviewTypesMap = new Map(interviewTypes.map((t) => [t.id, t.name]));
  const serviceTypesMap = new Map(serviceTypes.map((s) => [s.id, s.name]));

  const fetchAll = async () => {
    setLoading(true);
    const [questionsRes, optionsRes, interviewTypesRes, serviceTypesRes] = await Promise.all([
      supabase.from("interview_questions").select("*").order("sort_order").order("question_text"),
      supabase.from("interview_question_options").select("*").order("sort_order"),
      supabase.from("interview_types").select("*").order("name"),
      supabase.from("service_types").select("*").eq("status", "activo").order("name"),
    ]);
    if (questionsRes.error) {
      toast.error("No se pudieron cargar las preguntas", { description: questionsRes.error.message });
    } else {
      setQuestions(questionsRes.data ?? []);
    }
    const grouped: Record<string, InterviewQuestionOption[]> = {};
    for (const opt of optionsRes.data ?? []) {
      grouped[opt.question_id] = grouped[opt.question_id] || [];
      grouped[opt.question_id].push(opt);
    }
    setOptionsByQuestion(grouped);
    setInterviewTypes(interviewTypesRes.data ?? []);
    setServiceTypes(serviceTypesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setQuestionText("");
    setCategory("");
    setInterviewTypeId("");
    setServiceTypeId("");
    setQuestionType("opcion_unica");
    setStatus("activo");
    setOptions(EMPTY_OPTIONS);
    setFormOpen(true);
  };

  const openEdit = (question: InterviewQuestion) => {
    setEditing(question);
    setQuestionText(question.question_text);
    setCategory(question.category ?? "");
    setInterviewTypeId(question.interview_type_id ?? "");
    setServiceTypeId(question.service_type_id ?? "");
    setQuestionType(question.question_type);
    setStatus(question.status);
    const existing = optionsByQuestion[question.id] ?? [];
    setOptions(
      existing.length > 0
        ? existing.map((o) => ({ id: o.id, option_label: o.option_label, score: String(o.score) }))
        : EMPTY_OPTIONS
    );
    setFormOpen(true);
  };

  const addOption = () => setOptions((prev) => [...prev, { option_label: "", score: "0" }]);
  const removeOption = (index: number) => setOptions((prev) => prev.filter((_, i) => i !== index));
  const updateOption = (index: number, field: keyof OptionDraft, value: string) =>
    setOptions((prev) => prev.map((o, i) => (i === index ? { ...o, [field]: value } : o)));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validOptions = options.filter((o) => o.option_label.trim());
    if (questionType === "opcion_unica" && validOptions.length < 2) {
      toast.error("Agrega al menos 2 opciones de respuesta con su puntaje");
      return;
    }
    setSubmitting(true);

    const questionPayload = {
      question_text: questionText,
      category: category || null,
      interview_type_id: interviewTypeId || null,
      service_type_id: serviceTypeId || null,
      question_type: questionType,
      status,
    };
    const { data: savedQuestion, error: questionError } = editing
      ? await supabase.from("interview_questions").update(questionPayload).eq("id", editing.id).select().single()
      : await supabase.from("interview_questions").insert(questionPayload).select().single();

    if (questionError || !savedQuestion) {
      setSubmitting(false);
      toast.error("No se pudo guardar la pregunta", { description: questionError?.message });
      return;
    }

    // Replace all options for simplicity (keeps the form straightforward for staff users).
    await supabase.from("interview_question_options").delete().eq("question_id", savedQuestion.id);
    const optionsError =
      questionType === "opcion_unica"
        ? (
            await supabase.from("interview_question_options").insert(
              validOptions.map((o, idx) => ({
                question_id: savedQuestion.id,
                option_label: o.option_label,
                score: Number(o.score) || 0,
                sort_order: idx,
              }))
            )
          ).error
        : null;

    setSubmitting(false);
    if (optionsError) {
      toast.error("No se pudieron guardar las opciones", { description: optionsError.message });
      return;
    }
    toast.success(editing ? "Pregunta actualizada" : "Pregunta creada");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("interview_questions").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Pregunta eliminada");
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
      const questionText = (row.pregunta || "").trim();
      if (!questionText) {
        errors.push(`${rowLabel}: falta la columna "pregunta"`);
        continue;
      }
      const typeName = (row.tipo_entrevista || "").trim();
      if (!typeName) {
        errors.push(`${rowLabel}: falta la columna "tipo_entrevista"`);
        continue;
      }
      const interviewType = interviewTypes.find(
        (t) => t.name.toLowerCase() === typeName.toLowerCase()
      );
      if (!interviewType) {
        errors.push(`${rowLabel}: no se encontró el tipo de entrevista "${typeName}"`);
        continue;
      }
      const rawQuestionType = (row.tipo_pregunta || "abierta").toLowerCase();
      const question_type: InterviewQuestionType =
        rawQuestionType === "opcion_unica" ? "opcion_unica" : "abierta";

      const { data: savedQuestion, error: questionError } = await supabase
        .from("interview_questions")
        .insert({
          question_text: questionText,
          category: (row.categoria || "").trim() || null,
          interview_type_id: interviewType.id,
          question_type,
          status: "activo",
        })
        .select()
        .single();

      if (questionError || !savedQuestion) {
        errors.push(`${rowLabel} (${questionText}): ${questionError?.message ?? "error desconocido"}`);
        continue;
      }

      if (question_type === "opcion_unica") {
        // Options format: "Etiqueta:puntaje; Etiqueta:puntaje" — split by ';' then by ':'.
        const parsed = (row.opciones ?? "")
          .split(";")
          .map((part) => {
            const [label, score] = part.split(":");
            return {
              option_label: (label ?? "").trim(),
              score: Number((score ?? "").trim()) || 0,
            };
          })
          .filter((o) => o.option_label);
        if (parsed.length > 0) {
          const { error: optionsError } = await supabase
            .from("interview_question_options")
            .insert(
              parsed.map((o, idx) => ({
                question_id: savedQuestion.id,
                option_label: o.option_label,
                score: o.score,
                sort_order: idx,
              }))
            );
          if (optionsError) {
            errors.push(
              `${rowLabel} (${questionText}): no se guardaron las opciones — ${optionsError.message}`
            );
          }
        }
      }
      success++;
    }
    await fetchAll();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Banco único de preguntas de entrevista/evaluación. Cada opción de respuesta tiene su propio puntaje.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nueva pregunta
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : questions.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay preguntas registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Pregunta</TableHead>
              <TableHead>Tipo de entrevista</TableHead>
              <TableHead>Tipo de servicio</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Tipo de pregunta</TableHead>
              <TableHead>Opciones (puntaje)</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {questions.map((q) => (
              <TableRow key={q.id}>
                <TableCell className="max-w-xs font-medium">{q.question_text}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {q.interview_type_id ? interviewTypesMap.get(q.interview_type_id) ?? "—" : "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {q.service_type_id ? serviceTypesMap.get(q.service_type_id) ?? "—" : "Todos"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{q.category ?? "—"}</TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {INTERVIEW_QUESTION_TYPE_LABELS[q.question_type]}
                </TableCell>
                <TableCell className="text-xs text-muted-foreground">
                  {q.question_type === "opcion_unica"
                    ? (optionsByQuestion[q.id] ?? []).map((o) => `${o.option_label} (${o.score})`).join(", ")
                    : "—"}
                </TableCell>
                <TableCell>
                  <Badge variant={q.status === "activo" ? "success" : "secondary"}>
                    {q.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(q)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(q)}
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
            <DialogTitle>{editing ? "Editar pregunta" : "Nueva pregunta de entrevista"}</DialogTitle>
            <DialogDescription>
              Define el texto de la pregunta, a qué tipo de entrevista pertenece y sus opciones de respuesta.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="question-text">Pregunta</Label>
              <Input id="question-text" required value={questionText} onChange={(e) => setQuestionText(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Tipo de entrevista</Label>
              <Select value={interviewTypeId} onValueChange={setInterviewTypeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo de entrevista" />
                </SelectTrigger>
                <SelectContent>
                  {interviewTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo de servicio (opcional)</Label>
              <Select value={serviceTypeId || "all"} onValueChange={(v) => setServiceTypeId(v === "all" ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Aplica a todos los servicios" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los servicios</SelectItem>
                  {serviceTypes.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Si seleccionas un tipo de servicio, la pregunta solo se cargará en entrevistas cuyo cargo tenga ese tipo de servicio asociado.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Tipo de pregunta</Label>
              <Select value={questionType} onValueChange={(v) => setQuestionType(v as InterviewQuestionType)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="opcion_unica">{INTERVIEW_QUESTION_TYPE_LABELS.opcion_unica}</SelectItem>
                  <SelectItem value="abierta">{INTERVIEW_QUESTION_TYPE_LABELS.abierta}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="question-category">Categoría (opcional)</Label>
              <Input
                id="question-category"
                placeholder="ej. Experiencia, Actitud, Conocimiento técnico"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
              />
            </div>
            {questionType === "opcion_unica" && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <Label>Opciones de respuesta y puntaje</Label>
                <div className="space-y-2">
                  {options.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <Input
                        placeholder="Etiqueta (ej. Excelente)"
                        value={opt.option_label}
                        onChange={(e) => updateOption(idx, "option_label", e.target.value)}
                        className="flex-1"
                      />
                      <Input
                        type="number"
                        placeholder="Puntaje"
                        value={opt.score}
                        onChange={(e) => updateOption(idx, "score", e.target.value)}
                        className="w-24"
                      />
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 shrink-0"
                        onClick={() => removeOption(idx)}
                        disabled={options.length <= 2}
                      >
                        <X className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button type="button" size="sm" variant="outline" onClick={addOption}>
                  <Plus className="h-3.5 w-3.5" />
                  Agregar opción
                </Button>
              </div>
            )}
            <div className="flex items-center gap-2">
              <Label htmlFor="question-status">Activa</Label>
              <input
                id="question-status"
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
            <AlertDialogTitle>¿Eliminar pregunta?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la pregunta y sus opciones. Las respuestas ya registradas en entrevistas también se eliminarán.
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
        title="Importar preguntas de entrevista"
        description="Sube un archivo Excel (.xlsx) con las columnas: pregunta, categoria, tipo_entrevista, tipo_pregunta (opcion_unica/abierta), opciones. El tipo de entrevista debe coincidir exactamente con uno existente. Las opciones solo aplican para 'opcion_unica' con el formato 'Etiqueta:puntaje; Etiqueta:puntaje'."
        templateHeaders={["pregunta", "categoria", "tipo_entrevista", "tipo_pregunta", "opciones"]}
        templateFileName="plantilla-preguntas-entrevista"
        templateExampleRow={[
          "¿Cómo calificaría el trato del personal?",
          "Servicio",
          "Encuesta de Percepción de Servicio",
          "opcion_unica",
          "Excelente:5; Bueno:3; Deficiente:1",
        ]}
        onImport={handleImportRows}
        onImported={fetchAll}
      />
    </div>
  );
}
