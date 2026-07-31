import { useEffect, useMemo, useState } from "react";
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
import { Loader2, Plus } from "lucide-react";
import {
  type Employee,
  type UniformIssueType,
} from "@/lib/types";

interface ManualDeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  issueTypes: UniformIssueType[];
  onSaved: () => void;
}

const NONE = "none";

export function ManualDeliveryDialog({
  open,
  onOpenChange,
  employees,
  issueTypes,
  onSaved,
}: ManualDeliveryDialogProps) {
  const { profile } = useAuth();
  const [employeeId, setEmployeeId] = useState("");
  const [issueTypeId, setIssueTypeId] = useState("");
  const [itemsDescription, setItemsDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "activo"),
    [employees]
  );

  useEffect(() => {
    if (!open) return;
    setEmployeeId("");
    setIssueTypeId("");
    setItemsDescription("");
  }, [open]);

  const selectedIssueType = issueTypes.find((t) => t.id === issueTypeId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      toast.error("Selecciona el empleado");
      return;
    }
    if (!issueTypeId) {
      toast.error("Selecciona la novedad");
      return;
    }
    setSubmitting(true);
    const description =
      itemsDescription.trim() ||
      (selectedIssueType ? `Entrega manual por ${selectedIssueType.name}` : "Entrega manual");
    const { error } = await supabase.from("uniform_deliveries").insert({
      employee_id: employeeId,
      period_label: "Entrega manual",
      scheduled_date: new Date().toISOString().slice(0, 10),
      issue_type_id: issueTypeId,
      items_description: description,
      status: "pendiente",
      created_by: profile?.id ?? null,
    });
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la entrega manual", { description: error.message });
      return;
    }
    toast.success("Entrega manual registrada", {
      description: "Quedó pendiente; fírmala desde la lista para confirmar el recibido.",
    });
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-module" />
            Nueva entrega manual de dotación
          </DialogTitle>
          <DialogDescription>
            Registra una entrega adicional por novedad (daño, pérdida, cambio de talla). Quedará
            pendiente para firmar el recibido.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Empleado</Label>
            <Select value={employeeId || NONE} onValueChange={(v) => setEmployeeId(v === NONE ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona el empleado" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin empleado</SelectItem>
                {activeEmployees.map((emp) => (
                  <SelectItem key={emp.id} value={emp.id}>
                    {emp.full_name}{emp.document_id ? ` — ${emp.document_id}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Novedad</Label>
            <Select value={issueTypeId || NONE} onValueChange={(v) => setIssueTypeId(v === NONE ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona la novedad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin novedad</SelectItem>
                {issueTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {issueTypes.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay novedades configuradas. Créalas en Tablas maestras › Inventario › Novedades de
                dotación.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="manual-items">Descripción de los elementos (opcional)</Label>
            <Textarea
              id="manual-items"
              rows={3}
              placeholder={
                selectedIssueType
                  ? `Entrega manual por ${selectedIssueType.name}`
                  : "Describe los elementos entregados"
              }
              value={itemsDescription}
              onChange={(e) => setItemsDescription(e.target.value)}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar entrega
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
