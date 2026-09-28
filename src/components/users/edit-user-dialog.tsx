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
import { Loader2 } from "lucide-react";
import type { Employee, ProfileWithAccess } from "@/lib/types";
import { deriveEmployeePassword } from "@/lib/employee-access";

interface EditUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  user: ProfileWithAccess | null;
  currentEmail: string;
  employees: Employee[];
  onUpdated: () => void;
}

export function EditUserDialog({ open, onOpenChange, user, currentEmail, employees, onUpdated }: EditUserDialogProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [employeeId, setEmployeeId] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (user) {
      setFullName(user.full_name);
      setEmail(currentEmail);
      setEmployeeId(user.employee_id ?? "");
      setPassword("");
    }
  }, [user, currentEmail]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (password.trim() && password.trim().length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    setSubmitting(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("manage-user", {
      body: {
        action: "update",
        user_id: user.id,
        full_name: fullName,
        email,
        password: password.trim() || undefined,
        employee_id: user.role === "empleado" ? employeeId : undefined,
      },
      headers: {
        Authorization: `Bearer ${sessionData.session?.access_token}`,
      },
    });
    setSubmitting(false);

    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo actualizar el usuario", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
      return;
    }

    toast.success("Usuario actualizado correctamente");
    onOpenChange(false);
    onUpdated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Editar usuario</DialogTitle>
          <DialogDescription>Actualiza los datos de la cuenta.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-full-name">Nombre completo</Label>
            <Input id="edit-full-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="edit-email">Correo electrónico</Label>
            <Input
              id="edit-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="edit-password">Nueva contraseña</Label>
              {user && (
                <button
                  type="button"
                  onClick={() => setPassword(deriveEmployeePassword(user.full_name))}
                  className="text-xs text-muted-foreground hover:text-foreground"
                >
                  Restablecer al patrón
                </button>
              )}
            </div>
            <Input
              id="edit-password"
              type="text"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Dejar en blanco para mantener la actual"
            />
            <p className="text-xs text-muted-foreground">
              Se actualiza en la cuenta de acceso del empleado al guardar.
            </p>
          </div>
          {user?.role === "empleado" && (
            <div className="space-y-2">
              <Label>Empleado vinculado</Label>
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
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
