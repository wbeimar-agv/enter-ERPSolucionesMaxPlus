import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { CreateUserDialog } from "@/components/users/create-user-dialog";
import { ROLE_LABELS, type AccessProfile, type Employee, type ProfileWithAccess } from "@/lib/types";
import { Loader2, Plus } from "lucide-react";

const NO_PROFILE_VALUE = "none";

const Users = () => {
  const [profiles, setProfiles] = useState<ProfileWithAccess[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [accessProfiles, setAccessProfiles] = useState<AccessProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const employeesMap = new Map(employees.map((e) => [e.id, e]));

  const fetchData = async () => {
    setLoading(true);
    const [profilesRes, employeesRes, accessProfilesRes] = await Promise.all([
      supabase.from("profiles").select("*, access_profile:access_profile_id(*)").order("full_name"),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("access_profiles").select("*").order("name"),
    ]);
    if (profilesRes.error) {
      toast.error("No se pudieron cargar los usuarios", { description: profilesRes.error.message });
    } else {
      setProfiles((profilesRes.data as ProfileWithAccess[]) ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setAccessProfiles(accessProfilesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRoleChange = async (profileId: string, role: ProfileWithAccess["role"]) => {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", profileId);
    if (error) {
      toast.error("No se pudo actualizar el rol", { description: error.message });
    } else {
      toast.success("Rol actualizado");
      fetchData();
    }
  };

  const handleAccessProfileChange = async (profileId: string, value: string) => {
    const access_profile_id = value === NO_PROFILE_VALUE ? null : value;
    const { error } = await supabase.from("profiles").update({ access_profile_id }).eq("id", profileId);
    if (error) {
      toast.error("No se pudo actualizar el perfil de acceso", { description: error.message });
    } else {
      toast.success("Perfil de acceso actualizado");
      fetchData();
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Usuarios y accesos</h1>
          <p className="text-sm text-muted-foreground">
            Gestiona quién puede ingresar al sistema y con qué rol.
          </p>
        </div>
        <Button onClick={() => setFormOpen(true)}>
          <Plus className="h-4 w-4" />
          Nuevo usuario
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Usuarios del sistema</CardTitle>
          <CardDescription>{profiles.length} cuentas registradas</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Empleado vinculado</TableHead>
                  <TableHead>Rol</TableHead>
                  <TableHead>Perfil de acceso</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {profiles.map((p) => (
                  <TableRow key={p.id}>
                    <TableCell className="font-medium">{p.full_name}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {p.employee_id ? employeesMap.get(p.employee_id)?.full_name ?? "—" : "—"}
                    </TableCell>
                    <TableCell>
                      <Select value={p.role} onValueChange={(v) => handleRoleChange(p.id, v as ProfileWithAccess["role"])}>
                        <SelectTrigger className="w-52">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {Object.entries(ROLE_LABELS).map(([value, label]) => (
                            <SelectItem key={value} value={value}>
                              {label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </TableCell>
                    <TableCell>
                      <Select
                        value={p.access_profile_id ?? NO_PROFILE_VALUE}
                        onValueChange={(v) => handleAccessProfileChange(p.id, v)}
                      >
                        <SelectTrigger className="w-52">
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
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <CreateUserDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        employees={employees}
        accessProfiles={accessProfiles}
        onCreated={fetchData}
      />
    </div>
  );
};

export default Users;
