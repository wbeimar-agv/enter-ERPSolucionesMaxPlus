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
import { SignaturePad } from "@/components/shared/signature-pad";
import { Loader2 } from "lucide-react";
import type { Employee, PermissionType } from "@/lib/types";

interface PermissionRequestFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  permissionTypes: PermissionType[];
  fixedEmployeeId?: string;
  defaultSignerName?: string;
  onSaved: () => void;
}

export function PermissionRequestFormDialog({
  open,
  onOpenChange,
  employees,
  permissionTypes,
  fixedEmployeeId,
  defaultSignerName,
  onSaved,
}: PermissionRequestFormDialogProps) {
  const { profile } = useAuth();
  const [employeeId, setEmployeeId] = useState(fixedEmployeeId ?? "");
  const [permissionTypeId, setPermissionTypeId] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [hoursRequested, setHoursRequested] = useState("");
  const [reason, setReason] = useState("");
  const [signedByName, setSignedByName] = useState(defaultSignerName ?? "");
  const [signature, setSignature] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedType = permissionTypes.find((t) => t.id === permissionTypeId);

  useEffect(() => {
    if (open) {
      setEmployeeId(fixedEmployeeId ?? "");
      setPermissionTypeId("");
      setStartDate("");
      setEndDate("");
      setHoursRequested("");
      setReason("");
      setSignedByName(defaultSignerName ?? "");
      setSignature(null);
    }
  }, [open, fixedEmployeeId, defaultSignerName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId || !permissionTypeId || !startDate) {
      toast.error("Completa el empleado, tipo de permiso y fecha de inicio");
      return;
    }
    if (!signature) {
      toast.error("Debes dibujar tu firma antes de continuar");
      return;
    }
    if (!signedByName.trim()) {
      toast.error("Ingresa el nombre de quien firma");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase.from("permission_requests").insert({
      employee_id: employeeId,
      permission_type_id: permissionTypeId,
      start_date: startDate,
      end_date: endDate || null,
      hours_requested: hoursRequested ? Number(hoursRequested) : selectedType?.deduction_hours ?? null,
      reason: reason || null,
      status: "pendiente",
      employee_signature_data: signature,
      employee_signed_by_name: signedByName,
      employee_signed_at: new Date().toISOString(),
      created_by: profile?.id,
    });
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo radicar la solicitud", { description: error.message });
      return;
    }
    toast.success("Solicitud de permiso radicada, queda pendiente de aprobación");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nueva solicitud de permiso</DialogTitle>
          <DialogDescription>
            Diligencia los datos del permiso y firma para radicar la solicitud.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {!fixedEmployeeId && (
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
          )}
          <div className="space-y-2">
            <Label>Tipo de permiso</Label>
            <Select value={permissionTypeId} onValueChange={setPermissionTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un tipo de permiso" />
              </SelectTrigger>
              <SelectContent>
                {permissionTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                    {t.is_legal ? " (de ley)" : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {selectedType?.causes_payroll_deduction && (
              <p className="text-xs text-muted-foreground">
                Este permiso descuenta {selectedType.deduction_hours ?? 0} horas de nómina al ser aprobado.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="permission-start-date">Fecha inicio</Label>
              <Input
                id="permission-start-date"
                type="date"
                required
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="permission-end-date">Fecha fin (opcional)</Label>
              <Input
                id="permission-end-date"
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="permission-hours">Horas solicitadas (opcional)</Label>
            <Input
              id="permission-hours"
              type="number"
              step="0.5"
              min={0}
              value={hoursRequested}
              onChange={(e) => setHoursRequested(e.target.value)}
              placeholder={selectedType?.deduction_hours != null ? String(selectedType.deduction_hours) : undefined}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="permission-reason">Motivo / justificación</Label>
            <Textarea id="permission-reason" rows={3} value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="permission-signer-name">Nombre de quien firma</Label>
            <Input
              id="permission-signer-name"
              required
              value={signedByName}
              onChange={(e) => setSignedByName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Firma del empleado</Label>
            <SignaturePad onChange={setSignature} height={120} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Firmar y radicar solicitud
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
