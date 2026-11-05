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
import { Loader2, Lock } from "lucide-react";
import { ROLE_LABELS, type AccessProfile, type AppRole, type Employee } from "@/lib/types";
import { deriveEmployeeEmail, deriveEmployeePassword } from "@/lib/employee-access";

interface CreateUserDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  accessProfiles: AccessProfile[];
  companyName: string;
  onCreated: () => void;
}

const ASSIGNABLE_ROLES: AppRole[] = [
  "admin",
  "director_operativo",
  "coordinador_rrhh",
  "supervisor",
  "empleado",
];

/** Roles que pueden borrar registros con clave: el admin se la asigna al crear. */
const DELETION_ROLES: AppRole[] = ["coordinador_rrhh", "director_operativo", "supervisor"];

const NO_PROFILE_VALUE = "none";

export function CreateUserDialog({ open, onOpenChange, employees, accessProfiles, companyName, onCreated }: CreateUserDialogProps) {
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AppRole>("supervisor");
  const [employeeId, setEmployeeId] = useState("");
  const [accessProfileId, setAccessProfileId] = useState(NO_PROFILE_VALUE);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);

  // Auto-genera correo y contraseña con el patrón (igual que en Empleados).
  useEffect(() => {
    setEmail(deriveEmployeeEmail(fullName, companyName));
    setPassword(deriveEmployeePassword(fullName));
  }, [fullName, companyName]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("create-employee-user", {
      body: {
        email,
        password,
        full_name: fullName,
        role,
        employee_id: role === "empleado" ? employeeId : undefined,
        access_profile_id: accessProfileId === NO_PROFILE_VALUE ? undefined : accessProfileId,
      },
      headers: {
        Authorization: `Bearer ${sessionData.session?.access_token}`,
      },
    });
    setSubmitting(false);

    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo crear el usuario", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
      return;
    }

    // Asignar la clave de borrado al perfil del nuevo usuario (si aplica).
    const createdUser = (data as { user?: { id?: string } })?.user;
    if (DELETION_ROLES.includes(role) && deletionPassword.trim() && createdUser?.id) {
      const { error: dpErr } = await supabase
        .from("profiles")
        .update({ deletion_password: deletionPassword.trim() })
        .eq("id", createdUser.id);
      if (dpErr) {
        toast.error("No se pudo guardar la clave de borrado", { description: dpErr.message });
      }
    }

    toast.success("Usuario creado correctamente");
    setFullName("");
    setEmail("");
    setPassword("");
    setEmployeeId("");
    setAccessProfileId(NO_PROFILE_VALUE);
    setDeletionPassword("");
    onOpenChange(false);
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Nuevo usuario</DialogTitle>
          <DialogDescription>
            Crea el acceso para un miembro del equipo administrativo o un empleado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="full-name">Nombre completo</Label>
            <Input id="full-name" required value={fullName} onChange={(e) => setFullName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="user-email">Correo electrónico</Label>
            <Input id="user-email" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="user-password">Contraseña temporal</Label>
            <Input
              id="user-password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Rol</Label>
            <Select value={role} onValueChange={(v) => setRole(v as AppRole)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ASSIGNABLE_ROLES.map((r) => (
                  <SelectItem key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {role === "empleado" && (
            <div className="space-y-2">
              <Label>Empleado vinculado</Label>
              <Select value={employeeId} onValueChange={(v) => {
                setEmployeeId(v);
                const emp = employees.find((e) => e.id === v);
                if (emp) setFullName(emp.full_name);
              }}>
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
            <Label>Perfil de acceso (opcional)</Label>
            <Select value={accessProfileId} onValueChange={setAccessProfileId}>
              <SelectTrigger>
                <SelectValue placeholder="Todos los módulos de su rol" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NO_PROFILE_VALUE}>Todos los módulos de su rol</SelectItem>
                {accessProfiles.map((ap) => (
                  <SelectItem key={ap.id} value={ap.id}>
                    {ap.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {DELETION_ROLES.includes(role) && (
            <div className="space-y-2">
              <Label htmlFor="create-deletion-password" className="flex items-center gap-1.5">
                <Lock className="h-3.5 w-3.5" /> Clave de borrado
              </Label>
              <Input
                id="create-deletion-password"
                type="text"
                value={deletionPassword}
                onChange={(e) => setDeletionPassword(e.target.value)}
                placeholder="Asigna la clave para autorizar borrados"
              />
              <p className="text-xs text-muted-foreground">
                Clave que el usuario debe ingresar para borrar documentos y registros. La asigna el
                administrador del sistema.
              </p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Crear usuario
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
