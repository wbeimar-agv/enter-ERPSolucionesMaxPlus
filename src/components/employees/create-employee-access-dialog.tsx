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
import { Copy, Loader2 } from "lucide-react";
import type { AppRole, Employee } from "@/lib/types";
import { ROLE_LABELS } from "@/lib/types";
import { deriveEmployeeEmail, deriveEmployeePassword } from "@/lib/employee-access";

interface CreateEmployeeAccessDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  companyName: string;
}

export function CreateEmployeeAccessDialog({
  open,
  onOpenChange,
  employee,
  companyName,
}: CreateEmployeeAccessDialogProps) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<string>("empleado");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open && employee) {
      setEmail(deriveEmployeeEmail(employee.full_name, companyName));
      setPassword(deriveEmployeePassword(employee.full_name));
      setRole("empleado");
    }
  }, [open, employee, companyName]);

  const copy = (value: string) => {
    navigator.clipboard?.writeText(value).then(() => toast.success("Copiado"));
  };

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
        role,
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
      description: `${employee.full_name} · ${email} · ${password}`,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Crear acceso de usuario</DialogTitle>
          <DialogDescription>
            {employee
              ? `Credenciales sugeridas para ${employee.full_name}. Ajústalas si hay coincidencias con otro usuario.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Rol del usuario</Label>
            <Select value={role} onValueChange={setRole}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(Object.entries(ROLE_LABELS) as [AppRole, string][]).map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="access-email">Correo</Label>
              <button
                type="button"
                onClick={() => copy(email)}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <Copy className="h-3 w-3" /> Copiar
              </button>
            </div>
            <Input
              id="access-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="access-password">Contraseña</Label>
              <button
                type="button"
                onClick={() => copy(password)}
                className="flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <Copy className="h-3 w-3" /> Copiar
              </button>
            </div>
            <Input
              id="access-password"
              type="text"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
 Patrón: inicial en mayúscula + resto del nombre en minúscula + @123.
            </p>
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
