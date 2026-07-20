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
import { ROLE_LABELS, type Employee, type Profile } from "@/lib/types";
import { Loader2, Plus } from "lucide-react";

const Users = () => {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const employeesMap = new Map(employees.map((e) => [e.id, e]));

  const fetchData = async () => {
    setLoading(true);
    const [profilesRes, employeesRes] = await Promise.all([
      supabase.from("profiles").select("*").order("full_name"),
      supabase.from("employees").select("*").order("full_name"),
    ]);
    if (profilesRes.error) {
      toast.error("No se pudieron cargar los usuarios", { description: profilesRes.error.message });
    } else {
      setProfiles(profilesRes.data ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRoleChange = async (profileId: string, role: Profile["role"]) => {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", profileId);
    if (error) {
      toast.error("No se pudo actualizar el rol", { description: error.message });
    } else {
      toast.success("Rol actualizado");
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
                      <Select value={p.role} onValueChange={(v) => handleRoleChange(p.id, v as Profile["role"])}>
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
        onCreated={fetchData}
      />
    </div>
  );
};

export default Users;
