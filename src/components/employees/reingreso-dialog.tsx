import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { Loader2, UserPlus } from "lucide-react";
import { type Employee, type JobPosition } from "@/lib/types";

const NONE = "none";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee;
  jobPositions: JobPosition[];
  onSaved: () => void;
}

/**
 * Registra un reingreso: cierra el periodo anterior, crea un nuevo periodo marcado
 * como reingreso y reactiva al empleado con los datos del nuevo empleo. Conserva
 * los datos personales y el historial de periodos anteriores.
 */
export function ReingresoDialog({ open, onOpenChange, employee, jobPositions, onSaved }: Props) {
  const [hireDate, setHireDate] = useState("");
  const [jobPositionId, setJobPositionId] = useState("");
  const [baseSalary, setBaseSalary] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setHireDate(new Date().toISOString().slice(0, 10));
    setJobPositionId(employee.job_position_id ?? "");
    setBaseSalary(employee.base_salary != null ? String(employee.base_salary) : "");
  }, [open, employee]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!hireDate) {
      toast.error("Ingresa la fecha de reingreso");
      return;
    }
    if (!jobPositionId) {
      toast.error("Selecciona el cargo");
      return;
    }
    setSubmitting(true);
    const position = jobPositions.find((p) => p.id === jobPositionId);

    // Último periodo del empleado (para encadenar el reingreso).
    const { data: lastTenure } = await supabase
      .from("employee_tenures")
      .select("id")
      .eq("employee_id", employee.id)
      .order("hire_date", { ascending: false })
      .limit(1)
      .maybeSingle();

    // Cerrar cualquier periodo aún abierto con la fecha de retiro registrada.
    if (lastTenure) {
      await supabase
        .from("employee_tenures")
        .update({
          status: "cerrado",
          termination_date: employee.termination_date ?? null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", lastTenure.id)
        .eq("status", "activo");
    }

    // Crear el nuevo periodo (reingreso).
    const { data: newTenure, error: tenureErr } = await supabase
      .from("employee_tenures")
      .insert({
        employee_id: employee.id,
        company_id: employee.company_id,
        hire_date: hireDate,
        termination_date: null,
        status: "activo",
        is_reingreso: true,
        previous_tenure_id: lastTenure?.id ?? null,
        job_position_id: jobPositionId,
        base_salary: baseSalary ? Number(baseSalary) : null,
        area_id: position?.area_id ?? null,
        service_type_id: employee.service_type_id ?? null,
      })
      .select("id")
      .single();

    if (tenureErr || !newTenure) {
      setSubmitting(false);
      toast.error("No se pudo registrar el reingreso", { description: tenureErr?.message });
      return;
    }

    // Reactivar al empleado con los datos del nuevo periodo.
    const { error: empErr } = await supabase
      .from("employees")
      .update({
        status: "activo",
        hire_date: hireDate,
        termination_date: null,
        termination_reason: null,
        termination_reason_other: null,
        job_position_id: jobPositionId,
        base_salary: baseSalary ? Number(baseSalary) : null,
        area_id: position?.area_id ?? null,
      })
      .eq("id", employee.id);

    setSubmitting(false);
    if (empErr) {
      toast.error("No se pudo reactivar el empleado", { description: empErr.message });
      return;
    }
    toast.success("Reingreso registrado", {
      description: "El empleado vuelve a estar activo con un nuevo periodo de empleo.",
    });
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" />
            Reingreso de empleado
          </DialogTitle>
          <DialogDescription>
            Registra un nuevo periodo de empleo para {employee.full_name}. Se conservan sus datos
            personales y el historial anterior; cada periodo se mantiene independiente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
            Empleado: <span className="font-medium text-foreground">{employee.full_name}</span> · C.C. {employee.document_id}
          </div>
          <div className="space-y-2">
            <Label htmlFor="reingreso-date">Fecha de reingreso</Label>
            <Input id="reingreso-date" type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Cargo</Label>
            <Select value={jobPositionId || NONE} onValueChange={(v) => setJobPositionId(v === NONE ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Selecciona el cargo" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin definir</SelectItem>
                {jobPositions.map((p) => (
                  <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="reingreso-salary">Salario estimado (COP)</Label>
            <Input id="reingreso-salary" type="number" step="any" min="0" value={baseSalary} onChange={(e) => setBaseSalary(e.target.value)} />
          </div>
          <p className="text-xs text-muted-foreground">
            La seguridad social y los datos bancarios se conservan del último empleo; podrás
            ajustarlos después desde "Editar empleado".
          </p>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar reingreso
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
