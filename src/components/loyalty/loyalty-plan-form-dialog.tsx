import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Loader2 } from "lucide-react";
import type { Client, JobPosition, LoyaltyType } from "@/lib/types";

interface LoyaltyPlanFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  loyaltyTypes: LoyaltyType[];
  jobPositions: JobPosition[];
  onSaved: () => void;
}

export function LoyaltyPlanFormDialog({
  open,
  onOpenChange,
  clients,
  loyaltyTypes,
  jobPositions,
  onSaved,
}: LoyaltyPlanFormDialogProps) {
  const [clientId, setClientId] = useState("");
  const [loyaltyTypeId, setLoyaltyTypeId] = useState("");
  const [responsibleJobPositionId, setResponsibleJobPositionId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setClientId("");
      setLoyaltyTypeId("");
      setResponsibleJobPositionId("");
      setStartDate(new Date().toISOString().slice(0, 10));
      setNotes("");
    }
  }, [open]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId || !loyaltyTypeId) {
      toast.error("Selecciona el cliente y el tipo de fidelización");
      return;
    }
    const loyaltyType = loyaltyTypes.find((t) => t.id === loyaltyTypeId);
    if (!loyaltyType) return;

    setSubmitting(true);
    const dueDate = new Date(startDate);
    dueDate.setDate(dueDate.getDate() + loyaltyType.execution_days);

    const { data: userData } = await supabase.auth.getUser();
    const { error } = await supabase.from("client_loyalty_plans").insert({
      client_id: clientId,
      loyalty_type_id: loyaltyTypeId,
      responsible_job_position_id: responsibleJobPositionId || null,
      start_date: startDate,
      due_date: dueDate.toISOString().slice(0, 10),
      notes: notes || null,
      created_by: userData.user?.id ?? null,
    });
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo crear el plan de fidelización", { description: error.message });
      return;
    }
    toast.success("Plan de fidelización creado");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Nuevo plan de seguimiento</DialogTitle>
          <DialogDescription>
            Registra una acción de cuidado del cliente. El vencimiento se calcula automáticamente según el tipo de
            fidelización.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un cliente" />
              </SelectTrigger>
              <SelectContent>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Tipo de fidelización</Label>
            <Select value={loyaltyTypeId} onValueChange={setLoyaltyTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un concepto" />
              </SelectTrigger>
              <SelectContent>
                {loyaltyTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name} ({t.execution_days} días)
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Cargo responsable (opcional)</Label>
            <Select value={responsibleJobPositionId} onValueChange={setResponsibleJobPositionId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un cargo" />
              </SelectTrigger>
              <SelectContent>
                {jobPositions.map((jp) => (
                  <SelectItem key={jp.id} value={jp.id}>
                    {jp.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="loyalty-plan-start-date">Fecha de inicio</Label>
            <input
              id="loyalty-plan-start-date"
              type="date"
              required
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="flex h-9 w-full rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors file:border-0 file:bg-transparent file:text-sm file:font-medium placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="loyalty-plan-notes">Notas (opcional)</Label>
            <Textarea id="loyalty-plan-notes" rows={2} value={notes} onChange={(e) => setNotes(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear plan
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
