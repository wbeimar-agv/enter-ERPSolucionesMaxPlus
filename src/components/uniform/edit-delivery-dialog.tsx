import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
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
import { Loader2, Pencil } from "lucide-react";
import { type UniformDelivery, type UniformIssueType } from "@/lib/types";

const NONE = "none";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  delivery: UniformDelivery | null;
  issueTypes: UniformIssueType[];
  onSaved: () => void;
}

export function EditDeliveryDialog({ open, onOpenChange, delivery, issueTypes, onSaved }: Props) {
  const [periodLabel, setPeriodLabel] = useState("");
  const [scheduledDate, setScheduledDate] = useState("");
  const [deliveredDate, setDeliveredDate] = useState("");
  const [status, setStatus] = useState<"pendiente" | "entregada">("pendiente");
  const [itemsDescription, setItemsDescription] = useState("");
  const [quantity, setQuantity] = useState("");
  const [issueTypeId, setIssueTypeId] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !delivery) return;
    setPeriodLabel(delivery.period_label ?? "");
    setScheduledDate(delivery.scheduled_date ?? "");
    setDeliveredDate(delivery.delivered_date ?? "");
    setStatus(delivery.status === "entregada" ? "entregada" : "pendiente");
    setItemsDescription(delivery.items_description ?? "");
    setQuantity(delivery.quantity != null ? String(delivery.quantity) : "");
    setIssueTypeId(delivery.issue_type_id ?? "");
  }, [open, delivery]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery) return;
    setSubmitting(true);
    const { error } = await supabase
      .from("uniform_deliveries")
      .update({
        period_label: periodLabel.trim() || null,
        scheduled_date: scheduledDate || null,
        delivered_date: status === "entregada" ? (deliveredDate || scheduledDate || null) : null,
        status,
        items_description: itemsDescription.trim() || null,
        quantity: quantity ? Number(quantity) : null,
        issue_type_id: issueTypeId || null,
      })
      .eq("id", delivery.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo actualizar la entrega", { description: error.message });
      return;
    }
    toast.success("Entrega actualizada");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Pencil className="h-4 w-4 text-module" />
            Editar entrega de dotación
          </DialogTitle>
          <DialogDescription>
            Modifica los datos de la entrega. Aplica para entregas pendientes y entregadas.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-period">Periodo</Label>
            <Input id="edit-period" value={periodLabel} onChange={(e) => setPeriodLabel(e.target.value)} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="edit-scheduled">Fecha programada</Label>
              <Input id="edit-scheduled" type="date" value={scheduledDate} onChange={(e) => setScheduledDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-delivered">Fecha entregada</Label>
              <Input id="edit-delivered" type="date" value={deliveredDate} onChange={(e) => setDeliveredDate(e.target.value)} disabled={status !== "entregada"} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label>Estado</Label>
              <Select value={status} onValueChange={(v) => setStatus(v as "pendiente" | "entregada")}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="pendiente">Pendiente</SelectItem>
                  <SelectItem value="entregada">Entregada</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-qty">Cantidad</Label>
              <Input id="edit-qty" type="number" min="0" value={quantity} onChange={(e) => setQuantity(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Novedad</Label>
            <Select value={issueTypeId || NONE} onValueChange={(v) => setIssueTypeId(v === NONE ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Sin novedad" /></SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin novedad</SelectItem>
                {issueTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-items">Descripción de los elementos</Label>
            <Textarea id="edit-items" rows={3} value={itemsDescription} onChange={(e) => setItemsDescription(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar cambios
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
