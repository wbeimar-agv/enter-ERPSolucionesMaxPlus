import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Lock, Trash2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface DeleteWithPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Descripción del elemento que se va a borrar (ej. "la aceptación de renuncia"). */
  itemDescription: string;
  /** Tabla afectada para el log de auditoría (ej. "resignation_acceptances"). */
  auditTable: string;
  /** ID del registro afectado para el log. */
  recordId: string;
  /** Datos del registro antes de borrar (para el log old_data). */
  recordData?: Record<string, unknown> | null;
  /** Acción de borrado real a ejecutar tras validar la clave. Debe devolver true si tuvo éxito. */
  onDelete: () => Promise<boolean>;
  /** Callback opcional tras un borrado exitoso (ej. recargar la lista). */
  onDeleted?: () => void;
}

/**
 * Diálogo que pide la clave de borrado del usuario actual, la valida contra
 * `profiles.deletion_password`, ejecuta el borrado y registra la transacción
 * en `audit_logs`. Solo usuarios con rol coordinador_rrhh, director_operativo
 * o supervisor pueden borrar (deben tener su clave configurada).
 */
const ALLOWED_ROLES = ["coordinador_rrhh", "director_operativo", "supervisor"];

export function DeleteWithPasswordDialog({
  open,
  onOpenChange,
  itemDescription,
  auditTable,
  recordId,
  recordData,
  onDelete,
  onDeleted,
}: DeleteWithPasswordDialogProps) {
  const { profile } = useAuth();
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setSubmitting(false);
    }
  }, [open]);

  const canDelete = !!profile && ALLOWED_ROLES.includes(profile.role);

  const handleConfirm = async () => {
    if (!profile) return;
    if (!canDelete) {
      toast.error("Tu rol no tiene permiso para borrar registros");
      return;
    }
    if (!password) {
      toast.error("Ingresa tu clave de borrado");
      return;
    }
    setSubmitting(true);
    try {
      // Validar la clave contra la del perfil del usuario actual.
      const { data: prof, error: profErr } = await supabase
        .from("profiles")
        .select("deletion_password")
        .eq("id", profile.id)
        .maybeSingle();
      if (profErr || !prof) {
        toast.error("No se pudo validar la clave", { description: profErr?.message });
        setSubmitting(false);
        return;
      }
      if (!prof.deletion_password) {
        toast.error("No tienes una clave de borrado configurada", {
          description: "Configúrala desde tu perfil en el menú lateral.",
        });
        setSubmitting(false);
        return;
      }
      if (prof.deletion_password !== password) {
        toast.error("Clave de borrado incorrecta");
        setSubmitting(false);
        return;
      }

      // Ejecutar el borrado real.
      const ok = await onDelete();
      if (!ok) {
        setSubmitting(false);
        return;
      }

      // Registrar el borrado en audit_logs.
      await supabase.from("audit_logs").insert({
        action: "delete",
        table_name: auditTable,
        record_id: recordId,
        performed_by: profile.id,
        performed_by_name: profile.full_name,
        performed_by_role: profile.role,
        old_data: recordData ?? null,
      });

      toast.success("Registro eliminado");
      onOpenChange(false);
      onDeleted?.();
    } catch (err) {
      toast.error("No se pudo eliminar", { description: String(err) });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-destructive" />
            Confirmar borrado
          </DialogTitle>
          <DialogDescription>
            Vas a eliminar {itemDescription}. Ingresa tu clave de borrado para autorizar la operación.
            Se dejará constancia en el log de auditoría.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-2">
          <Label className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5" /> Clave de borrado
          </Label>
          <Input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Tu clave de borrado"
            autoFocus
            disabled={submitting}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleConfirm();
            }}
          />
          {!canDelete && (
            <p className="text-xs text-destructive">
              Tu rol no tiene permiso para borrar registros. Solo Coordinador RRHH, Director Operativo y Supervisor.
            </p>
          )}
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="button" variant="destructive" onClick={handleConfirm} disabled={submitting || !canDelete}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Eliminar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
