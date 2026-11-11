import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Loader2, FileUser, Eye } from "lucide-react";
import { generateEmployeePresentationLetterPdf, runPdfAction } from "@/lib/pdf";
import {
  DAYS_OF_WEEK,
  SPECIALTY_LABELS,
  type Area,
  type Assignment,
  type Client,
  type CompanyProfile,
  type Employee,
  type JobPosition,
} from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee;
  assignments: Assignment[];
  clients: Client[];
  jobPositions: JobPosition[];
  areas: Area[];
  company: CompanyProfile | null;
}

const NONE = "none";

export function EmployeePresentationLetterDialog({
  open,
  onOpenChange,
  employee,
  assignments,
  clients,
  jobPositions,
  areas,
  company,
}: Props) {
  const { profile } = useAuth();
  const [selectedAssignmentId, setSelectedAssignmentId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [scope, setScope] = useState<"reemplazo_temporal" | "personal_permanente">("personal_permanente");
  const [generating, setGenerating] = useState(false);

  const clientsMap = clients.length > 0
    ? new Map(clients.map((c) => [c.id, c]))
    : new Map<string, Client>();
  const jobPositionsMap = jobPositions.length > 0
    ? new Map(jobPositions.map((p) => [p.id, p.name]))
    : new Map<string, string>();
  const areasMap = areas.length > 0
    ? new Map(areas.map((a) => [a.id, a.name]))
    : new Map<string, string>();

  // Only assignments that have a client — sorted with active first.
  const eligibleAssignments = assignments
    .filter((a) => clientsMap.has(a.client_id))
    .sort((a, b) => (a.status === "activa" ? -1 : 1) - (b.status === "activa" ? -1 : 1));

  useEffect(() => {
    if (!open) return;
    const first = eligibleAssignments[0];
    if (first) {
      setSelectedAssignmentId(first.id);
      setStartDate(first.start_date ?? employee.hire_date ?? "");
      setScope(first.end_date ? "reemplazo_temporal" : "personal_permanente");
    } else {
      setSelectedAssignmentId("");
      setStartDate(employee.hire_date ?? "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee.id]);

  const handleAssignmentChange = (assignmentId: string) => {
    setSelectedAssignmentId(assignmentId);
    const a = eligibleAssignments.find((x) => x.id === assignmentId);
    if (a) {
      setStartDate(a.start_date ?? employee.hire_date ?? "");
      setScope(a.end_date ? "reemplazo_temporal" : "personal_permanente");
    }
  };

  const handleGenerate = async (preview = false) => {
    if (!employee) return;
    const assignment = eligibleAssignments.find((a) => a.id === selectedAssignmentId);
    if (!assignment) {
      toast.error("Selecciona una asignación", {
        description: "El empleado debe tener una asignación activa a un cliente.",
      });
      return;
    }
    if (!startDate) {
      toast.error("Ingresa la fecha de inicio de labores");
      return;
    }

    const client = clientsMap.get(assignment.client_id);
    if (!client) {
      toast.error("No se encontró el cliente de la asignación");
      return;
    }

    setGenerating(true);
    try {
      await runPdfAction(() => generateEmployeePresentationLetterPdf({
        employee,
        client,
        jobPositionName: employee.job_position_id ? (jobPositionsMap.get(employee.job_position_id) ?? null) : null,
        areaName: employee.area_id ? (areasMap.get(employee.area_id) ?? null) : null,
        serviceTypeLabel: SPECIALTY_LABELS[assignment.service_type] ?? assignment.service_type,
        assignment,
        startDate,
        scope,
        company,
      }), preview);

      if (!preview) {
        // Register the generated document in the employee's hoja de vida.
        await supabase.from("employee_documents").insert({
          employee_id: employee.id,
          name: `Carta de presentación — ${client.name}`,
          file_url: "carta-presentacion-generada",
          content_type: "application/pdf",
          uploaded_by: profile?.id ?? null,
        });

        toast.success("Carta de presentación generada");
      }
      onOpenChange(false);
    } catch (err) {
      toast.error("No se pudo generar la carta", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileUser className="h-5 w-5" />
            Carta de presentación
          </DialogTitle>
          <DialogDescription>
            Genera una carta de presentación del empleado dirigida al cliente donde fue asignado.
          </DialogDescription>
        </DialogHeader>

        {eligibleAssignments.length === 0 ? (
          <p className="py-4 text-center text-sm text-muted-foreground">
            Este empleado no tiene asignaciones a clientes. Crea una asignación primero.
          </p>
        ) : (
          <div className="space-y-4">
            <div className="space-y-2">
              <Label>Asignación / Cliente</Label>
              <Select value={selectedAssignmentId} onValueChange={handleAssignmentChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona la asignación" />
                </SelectTrigger>
                <SelectContent>
                  {eligibleAssignments.map((a) => {
                    const c = clientsMap.get(a.client_id);
                    return (
                      <SelectItem key={a.id} value={a.id}>
                        {c?.name ?? "—"} · {SPECIALTY_LABELS[a.service_type] ?? a.service_type}
                        {a.status === "activa" ? "" : " (finalizada)"}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="start-date">Fecha de inicio de labores</Label>
              <Input
                id="start-date"
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label>Alcance</Label>
              <Select
                value={scope}
                onValueChange={(v) => setScope(v as "reemplazo_temporal" | "personal_permanente")}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="personal_permanente">Personal asignado permanente</SelectItem>
                  <SelectItem value="reemplazo_temporal">Reemplazo temporal</SelectItem>
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                {scope === "reemplazo_temporal"
                  ? "Indica que el empleado cubre un reemplazo temporal con fecha de finalización."
                  : "Indica que el empleado es personal permanente asignado según horario de trabajo."}
              </p>
            </div>
          </div>
        )}

        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            type="button"
            variant="outline"
            disabled={generating || !selectedAssignmentId || !startDate || eligibleAssignments.length === 0}
            onClick={() => handleGenerate(true)}
          >
            {generating && <Loader2 className="h-4 w-4 animate-spin" />}
            <Eye className="h-4 w-4" />
            Ver
          </Button>
          <Button
            type="button"
            disabled={generating || !selectedAssignmentId || !startDate || eligibleAssignments.length === 0}
            onClick={() => handleGenerate()}
          >
            {generating && <Loader2 className="h-4 w-4 animate-spin" />}
            Generar carta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
