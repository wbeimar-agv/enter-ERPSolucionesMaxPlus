import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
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
import { Loader2 } from "lucide-react";
import { assignEmployeeToClient } from "@/lib/employee-assignment";
import type { Employee } from "@/lib/types";

const NO_CLIENT = "none";

interface AssignClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  clients: { id: string; name: string }[];
  createdBy?: string | null;
  /** Cargo de ruta: no se asigna a un cliente fijo (igual que en Turnos). */
  isRouteEmployee?: boolean;
  onAssigned: () => void;
}

/**
 * Diálogo para asignar un empleado a un cliente desde el módulo de Empleados.
 * Usa la misma lógica (tabla `assignments`) que la asignación desde Turnos.
 */
export function AssignClientDialog({
  open,
  onOpenChange,
  employee,
  clients,
  createdBy,
  isRouteEmployee = false,
  onAssigned,
}: AssignClientDialogProps) {
  const [clientId, setClientId] = useState(NO_CLIENT);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !employee) return;
    let cancelled = false;
    setLoading(true);
    setClientId(NO_CLIENT);
    supabase
      .from("assignments")
      .select("client_id")
      .eq("employee_id", employee.id)
      .eq("status", "activa")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data }) => {
        if (cancelled) return;
        setClientId(data?.client_id ?? NO_CLIENT);
        setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, employee]);

  const handleSave = async () => {
    if (!employee) return;
    setSaving(true);
    const { error } = await assignEmployeeToClient({
      employeeId: employee.id,
      clientId: clientId === NO_CLIENT ? null : clientId,
      createdBy: createdBy ?? null,
    });
    setSaving(false);
    if (error) {
      toast.error("No se pudo asignar el cliente", { description: error });
      return;
    }
    toast.success(
      clientId === NO_CLIENT
        ? "Empleado sin cliente asignado"
        : "Cliente asignado al empleado"
    );
    onOpenChange(false);
    onAssigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Asignar cliente</DialogTitle>
          <DialogDescription>
            {employee
              ? `Cliente al que se asigna ${employee.full_name}. Es la misma asignación que se muestra y edita en Turnos.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        {isRouteEmployee ? (
          <p className="rounded-lg border border-warning/30 bg-warning/5 p-3 text-sm text-muted-foreground">
            Este empleado tiene un cargo de ruta, por lo que no se asigna a un cliente fijo.
          </p>
        ) : loading ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : (
          <div className="space-y-2">
            <Label>Cliente</Label>
            <Select value={clientId} onValueChange={setClientId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un cliente" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_CLIENT}>Sin cliente</SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          {!isRouteEmployee && (
            <Button type="button" onClick={handleSave} disabled={saving || loading}>
              {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Guardar
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
