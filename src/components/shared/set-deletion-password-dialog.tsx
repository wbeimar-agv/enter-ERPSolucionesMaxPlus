import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, Lock, KeyRound } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

interface SetDeletionPasswordDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/**
 * Permite a cada usuario configurar o actualizar su clave de borrado personal
 * en su perfil. Obligatoria para coordinador_rrhh, director_operativo y supervisor.
 */
export function SetDeletionPasswordDialog({ open, onOpenChange }: SetDeletionPasswordDialogProps) {
  const { profile } = useAuth();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      setPassword("");
      setConfirm("");
      setSubmitting(false);
    }
  }, [open]);

  const handleSave = async () => {
    if (!profile) return;
    if (!password || password.length < 4) {
      toast.error("La clave debe tener al menos 4 caracteres");
      return;
    }
    if (password !== confirm) {
      toast.error("Las claves no coinciden");
      return;
    }
    setSubmitting(true);
    const { error } = await supabase
      .from("profiles")
      .update({ deletion_password: password })
      .eq("id", profile.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la clave", { description: error.message });
      return;
    }
    toast.success("Clave de borrado configurada");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-primary" />
            Clave de borrado
          </DialogTitle>
          <DialogDescription>
            Define tu clave personal para autorizar el borrado de documentos y registros.
            Se te pedirá cada vez que elimines un dato.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> Nueva clave
            </Label>
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 4 caracteres"
              autoFocus
            />
          </div>
          <div className="space-y-1.5">
            <Label className="flex items-center gap-1.5">
              <Lock className="h-3.5 w-3.5" /> Confirmar clave
            </Label>
            <Input
              type="password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              placeholder="Repite la clave"
            />
          </div>
        </div>
        <DialogFooter>
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Cancelar
          </Button>
          <Button type="button" onClick={handleSave} disabled={submitting}>
            {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
            Guardar clave
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
