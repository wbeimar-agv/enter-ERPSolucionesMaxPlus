import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
import type { Employee } from "@/lib/types";

interface InterviewFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

const NONE = "none";

export function InterviewFormDialog({ open, onOpenChange }: InterviewFormDialogProps) {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [isExistingEmployee, setIsExistingEmployee] = useState(false);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [employeeId, setEmployeeId] = useState("");
  const [candidateName, setCandidateName] = useState("");
  const [candidateDocument, setCandidateDocument] = useState("");
  const [candidatePhone, setCandidatePhone] = useState("");
  const [positionApplied, setPositionApplied] = useState("");
  const [interviewDate, setInterviewDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase
      .from("employees")
      .select("*")
      .eq("status", "activo")
      .order("full_name")
      .then(({ data }) => setEmployees(data ?? []));
  }, [open]);

  const selectedEmployee = employees.find((e) => e.id === employeeId);

  useEffect(() => {
    if (selectedEmployee) {
      setCandidateName(selectedEmployee.full_name);
      setCandidateDocument(selectedEmployee.document_id);
      setCandidatePhone(selectedEmployee.phone ?? "");
    }
  }, [selectedEmployee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { data, error } = await supabase
      .from("interviews")
      .insert({
        candidate_name: candidateName,
        candidate_document: candidateDocument || null,
        candidate_phone: candidatePhone || null,
        position_applied: positionApplied || null,
        employee_id: isExistingEmployee && employeeId ? employeeId : null,
        interview_date: interviewDate,
        interviewer_id: profile?.id,
        status: "en_progreso",
      })
      .select()
      .single();

    setSubmitting(false);
    if (error || !data) {
      toast.error("No se pudo crear la entrevista", { description: error?.message });
      return;
    }
    toast.success("Entrevista creada");
    onOpenChange(false);
    navigate(`/entrevistas/${data.id}`);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nueva entrevista</DialogTitle>
          <DialogDescription>
            Registra los datos del aspirante o selecciona un empleado activo para evaluar.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="flex items-center gap-2 text-sm">
            <Checkbox
              checked={isExistingEmployee}
              onCheckedChange={(checked) => {
                setIsExistingEmployee(!!checked);
                if (!checked) setEmployeeId("");
              }}
            />
            Es un empleado activo (no un aspirante externo)
          </label>

          {isExistingEmployee && (
            <div className="space-y-2">
              <Label>Empleado</Label>
              <Select value={employeeId || NONE} onValueChange={(v) => setEmployeeId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un empleado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin seleccionar</SelectItem>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="candidate-name">Nombre completo</Label>
              <Input
                id="candidate-name"
                required
                value={candidateName}
                onChange={(e) => setCandidateName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="candidate-document">Documento</Label>
              <Input
                id="candidate-document"
                value={candidateDocument}
                onChange={(e) => setCandidateDocument(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="candidate-phone">Teléfono</Label>
              <Input id="candidate-phone" value={candidatePhone} onChange={(e) => setCandidatePhone(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="position-applied">Cargo aspirado</Label>
              <Input
                id="position-applied"
                value={positionApplied}
                onChange={(e) => setPositionApplied(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="interview-date">Fecha de entrevista</Label>
              <Input
                id="interview-date"
                type="date"
                required
                value={interviewDate}
                onChange={(e) => setInterviewDate(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear y aplicar entrevista
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
