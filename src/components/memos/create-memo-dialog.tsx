import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Loader2 } from "lucide-react";
import type { Employee, JobPosition, MemoType } from "@/lib/types";

interface CreateMemoDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  memoTypes: MemoType[];
  jobPositions: JobPosition[];
  onSaved: () => void;
}

export function CreateMemoDialog({ open, onOpenChange, employees, memoTypes, jobPositions, onSaved }: CreateMemoDialogProps) {
  const { profile } = useAuth();
  const [employeeId, setEmployeeId] = useState("");
  const [memoTypeId, setMemoTypeId] = useState("");
  const [subject, setSubject] = useState("");
  const [hechos, setHechos] = useState("");
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const selectedType = memoTypes.find((t) => t.id === memoTypeId);
  const selectedEmployee = employees.find((e) => e.id === employeeId);
  const jobPositionsMap = new Map(jobPositions.map((p) => [p.id, p.name]));

  useEffect(() => {
    if (!selectedType) return;
    setSubject(selectedType.name);
    const today = new Date().toLocaleDateString("es-CO");
    const filled = (selectedType.body_template ?? "")
      .replaceAll("{{empleado}}", selectedEmployee?.full_name ?? "____________")
      .replaceAll("{{documento}}", selectedEmployee?.document_id ?? "____________")
      .replaceAll(
        "{{especialidad}}",
        selectedEmployee?.job_position_id
          ? jobPositionsMap.get(selectedEmployee.job_position_id) ?? "____________"
          : "____________"
      )
      .replaceAll("{{cliente}}", "____________")
      .replaceAll("{{fecha}}", today)
      .replaceAll("{{hechos}}", hechos || "____________");
    setBody(filled);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [memoTypeId, employeeId, hechos]);

  const resetForm = () => {
    setEmployeeId("");
    setMemoTypeId("");
    setSubject("");
    setHechos("");
    setBody("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { error } = await supabase.from("memos").insert({
      employee_id: employeeId,
      memo_type_id: memoTypeId || null,
      subject,
      body,
      requires_descargos: selectedType?.requires_descargos ?? false,
      status: "enviado",
      issued_by: profile?.id,
    });
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo crear el memorando", { description: error.message });
      return;
    }
    toast.success("Memorando creado y enviado al empleado");
    resetForm();
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle>Nuevo memorando</DialogTitle>
          <DialogDescription>
            Elige el empleado y el tipo para autocompletar la redacción basada en la normatividad colombiana. Puedes
            editar el contenido antes de enviarlo.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Empleado</Label>
              <Select value={employeeId} onValueChange={setEmployeeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un empleado" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo de memorando</Label>
              <Select value={memoTypeId} onValueChange={setMemoTypeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  {memoTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="memo-hechos">Hechos / detalle de la situación</Label>
            <Textarea
              id="memo-hechos"
              rows={3}
              value={hechos}
              onChange={(e) => setHechos(e.target.value)}
              placeholder="Describe el hecho concreto (fecha, lugar, situación observada)..."
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="memo-subject">Asunto</Label>
            <Input id="memo-subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="memo-body">Contenido del memorando</Label>
            <Textarea id="memo-body" rows={10} required value={body} onChange={(e) => setBody(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting || !employeeId} className="bg-module text-module-foreground hover:bg-module/90">
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear y enviar memorando
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
