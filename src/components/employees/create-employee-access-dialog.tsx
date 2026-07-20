import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import type { Employee } from "@/lib/types";

interface CreateEmployeeAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
}

export function CreateEmployeeAccessDialog({
  open,
  onOpenChange,
  employee,
}: CreateEmployeeAccessDialogProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    setSubmitting(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("create-employee-user", {
      body: {
        email,
        password,
        full_name: employee.full_name,
        employee_id: employee.id,
        role: "empleado",
      },
      headers: {
        Authorization: `Bearer ${sessionData.session?.access_token}`,
      },
    });
    setSubmitting(false);

    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo crear el acceso", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
      return;
    }

    toast.success("Acceso creado", {
      description: `${employee.full_name} ya puede iniciar sesión con ${email}.`,
    });
    setEmail("");
    setPassword("");
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Crear acceso de usuario</DialogTitle>
          <DialogDescription>
            {employee
              ? `Crea las credenciales para que ${employee.full_name} pueda iniciar sesión y ver su programación y novedades.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="access-email">Correo electrónico</Label>
            <Input
              id="access-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="empleado@empresa.com"
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="access-password">Contraseña temporal</Label>
            <Input
              id="access-password"
              type="text"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Mínimo 6 caracteres"
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear acceso
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
