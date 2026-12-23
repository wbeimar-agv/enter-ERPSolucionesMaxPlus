import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { CreateUserDialog } from "@/components/users/create-user-dialog";
import { EditUserDialog } from "@/components/users/edit-user-dialog";
import { AccessProfilesPanel } from "@/components/master-data/access-profiles-panel";
import { RolesPanel } from "@/components/master-data/roles-panel";
import { ROLE_LABELS, type AccessProfile, type AppRole, type Employee, type JobPosition, type ProfileWithAccess } from "@/lib/types";
import { deriveEmployeePassword } from "@/lib/employee-access";
import { Loader2, Plus, Pencil, Trash2, UserPlus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

const NO_PROFILE_VALUE = "none";
const SYSTEM_ROLE_PREFIX = "system:";
const CUSTOM_ROLE_PREFIX = "custom:";

interface CustomRole {
  id: string;
  role: string;
  name: string | null;
  is_system: boolean;
}

const Users = () => {
  const { user: currentUser, refreshProfile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [profiles, setProfiles] = useState<ProfileWithAccess[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [accessProfiles, setAccessProfiles] = useState<AccessProfile[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [emails, setEmails] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [provisioning, setProvisioning] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<ProfileWithAccess | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ProfileWithAccess | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [accessProfileFilter, setAccessProfileFilter] = useState<string>("all");
  const [customRoles, setCustomRoles] = useState<CustomRole[]>([]);

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((j) => [j.id, j.name])), [jobPositions]);

  const fetchData = async () => {
    setLoading(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const [profilesRes, employeesRes, accessProfilesRes, jobPositionsRes, emailsRes, rolesRes] = await Promise.all([
      supabase.from("profiles").select("*, access_profile:access_profile_id(*)").order("full_name"),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("access_profiles").select("*").order("name"),
      supabase.from("job_positions").select("id, name").order("name"),
      supabase.functions.invoke("manage-user", {
        body: { action: "list_emails" },
        headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
      }),
      supabase.from("role_modules").select("id, role, name, is_system").order("is_system", { ascending: false }).order("name"),
    ]);
    if (profilesRes.error) {
      toast.error("No se pudieron cargar los usuarios", { description: profilesRes.error.message });
    } else {
      setProfiles((profilesRes.data as ProfileWithAccess[]) ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setAccessProfiles(accessProfilesRes.data ?? []);
    setJobPositions((jobPositionsRes.data as JobPosition[] | null) ?? []);
    setEmails((emailsRes.data as { emails?: Record<string, string> })?.emails ?? {});
    setCustomRoles((rolesRes.data as CustomRole[] | null) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleRoleChange = async (profileId: string, value: string) => {
    if (value.startsWith(SYSTEM_ROLE_PREFIX)) {
      const role = value.slice(SYSTEM_ROLE_PREFIX.length) as AppRole;
      const { error } = await supabase.from("profiles").update({ role, role_id: null }).eq("id", profileId);
      if (error) {
        toast.error("No se pudo actualizar el rol", { description: error.message });
      } else {
        toast.success("Rol actualizado");
        await fetchData();
        if (profileId === currentUser?.id) await refreshProfile();
      }
    } else if (value.startsWith(CUSTOM_ROLE_PREFIX)) {
      const roleId = value.slice(CUSTOM_ROLE_PREFIX.length);
      const { error } = await supabase.from("profiles").update({ role_id: roleId }).eq("id", profileId);
      if (error) {
        toast.error("No se pudo actualizar el rol", { description: error.message });
      } else {
        toast.success("Rol actualizado");
        await fetchData();
        if (profileId === currentUser?.id) await refreshProfile();
      }
    }
  };

  const handleAccessProfileChange = async (profileId: string, value: string) => {
    const access_profile_id = value === NO_PROFILE_VALUE ? null : value;
    const { error } = await supabase.from("profiles").update({ access_profile_id }).eq("id", profileId);
    if (error) {
      toast.error("No se pudo actualizar el perfil de acceso", { description: error.message });
    } else {
      toast.success("Perfil de acceso actualizado");
      await fetchData();
      // El perfil asignado toma prioridad sobre el rol: si el cambio es sobre la propia
      // cuenta, recargamos el perfil de la sesión para que el acceso se reevalúe al instante.
      if (profileId === currentUser?.id) await refreshProfile();
    }
  };

  const handleStatusToggle = async (target: ProfileWithAccess, checked: boolean) => {
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("manage-user", {
      body: { action: "set_status", user_id: target.id, status: checked ? "activo" : "inactivo" },
      headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
    });
    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo actualizar el estado", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
      return;
    }
    toast.success(checked ? "Usuario activado" : "Usuario inactivado");
    fetchData();
  };

  const handleAlertsToggle = async (target: ProfileWithAccess, checked: boolean) => {
    const { error } = await supabase
      .from("profiles")
      .update({ receives_attendance_alerts: checked })
      .eq("id", target.id);
    if (error) {
      toast.error("No se pudo actualizar", { description: error.message });
      return;
    }
    setProfiles((prev) =>
      prev.map((p) => (p.id === target.id ? { ...p, receives_attendance_alerts: checked } : p))
    );
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("manage-user", {
      body: { action: "delete", user_id: deleteTarget.id },
      headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
    });
    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo eliminar el usuario", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
    } else {
      toast.success("Usuario eliminado");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const handleProvisionCompany = async () => {
    setProvisioning(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("manage-user", {
      body: { action: "provision_company_employees" },
      headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
    });
    setProvisioning(false);
    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo cargar los usuarios", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
      return;
    }
    const r = (data as { created?: number; linked?: number; skipped?: number; errorCount?: number; totalEmployees?: number; specialEmployees?: number }) ?? {};
    toast.success(
      `Carga completada: ${r.created ?? 0} creados, ${r.linked ?? 0} vinculados, ${r.skipped ?? 0} ya tenían acceso${
        (r.errorCount ?? 0) > 0 ? `, ${r.errorCount} con error` : ""
      }`,
      {
        description: `${r.totalEmployees ?? 0} empleados revisados (${r.specialEmployees ?? 0} de empresa especial).`,
      }
    );
    fetchData();
  };

  const filteredProfiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return profiles.filter((p) => {
      const email = emails[p.id] ?? "";
      const emp = p.employee_id ? employeesMap.get(p.employee_id) : null;
      const empName = emp?.full_name ?? "";
      if (q && !p.full_name.toLowerCase().includes(q) && !email.toLowerCase().includes(q) && !empName.toLowerCase().includes(q)) {
        return false;
      }
      if (roleFilter !== "all" && p.role !== roleFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      if (accessProfileFilter !== "all") {
        if (accessProfileFilter === "none") {
          if (p.access_profile_id) return false;
        } else if (p.access_profile_id !== accessProfileFilter) {
          return false;
        }
      }
      return true;
    });
  }, [profiles, searchQuery, roleFilter, statusFilter, accessProfileFilter, emails, employeesMap]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Usuarios y accesos</h1>
        <p className="text-sm text-muted-foreground">
          Gestiona quién puede ingresar al sistema, sus roles y perfiles de acceso.
        </p>
        <p className="mt-1 text-xs text-muted-foreground">
          Al asignar un <strong className="text-foreground">perfil de acceso</strong> este toma prioridad sobre el
          rol: el usuario solo ingresa a los módulos y submódulos del perfil, aun si su rol tiene todos los accesos.
          Configura los perfiles en la pestaña <strong className="text-foreground">Perfiles</strong>.
        </p>
      </div>

      <Tabs defaultValue="usuarios">
        <TabsList>
          <TabsTrigger value="usuarios">Usuarios</TabsTrigger>
          <TabsTrigger value="perfiles">Perfiles</TabsTrigger>
          <TabsTrigger value="roles">Roles</TabsTrigger>
        </TabsList>
        <TabsContent value="usuarios" className="space-y-6 pt-4">
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={handleProvisionCompany} disabled={provisioning}>
              {provisioning ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
              Cargar usuarios desde empleados
            </Button>
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              Nuevo usuario
            </Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Usuarios del sistema</CardTitle>
              <CardDescription>{filteredProfiles.length} de {profiles.length} cuentas</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="mb-4 flex flex-wrap items-center gap-3">
                <div className="relative min-w-[200px] flex-1">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    placeholder="Buscar por nombre, correo o empleado…"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-9"
                  />
                </div>
                <Select value={roleFilter} onValueChange={setRoleFilter}>
                  <SelectTrigger className="w-44">
                    <SelectValue placeholder="Todos los roles" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los roles</SelectItem>
                    {Object.entries(ROLE_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-40">
                    <SelectValue placeholder="Todos los estados" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los estados</SelectItem>
                    <SelectItem value="activo">Activos</SelectItem>
                    <SelectItem value="inactivo">Inactivos</SelectItem>
                  </SelectContent>
                </Select>
                <Select value={accessProfileFilter} onValueChange={setAccessProfileFilter}>
                  <SelectTrigger className="w-52">
                    <SelectValue placeholder="Todos los perfiles" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos los perfiles</SelectItem>
                    <SelectItem value="none">Sin perfil asignado</SelectItem>
                    {accessProfiles.map((ap) => (
                      <SelectItem key={ap.id} value={ap.id}>{ap.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {(searchQuery || roleFilter !== "all" || statusFilter !== "all" || accessProfileFilter !== "all") && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setRoleFilter("all");
                      setStatusFilter("all");
                      setAccessProfileFilter("all");
                    }}
                  >
                    Limpiar filtros
                  </Button>
                )}
              </div>
              {loading ? (
                <div className="flex items-center justify-center py-12">
                  <Loader2 className="h-5 w-5 animate-spin text-primary" />
                </div>
              ) : filteredProfiles.length === 0 ? (
                <p className="py-12 text-center text-sm text-muted-foreground">
                  No se encontraron usuarios con los filtros seleccionados.
                </p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Correo</TableHead>
                      <TableHead>Clave</TableHead>
                      <TableHead>Empleado vinculado</TableHead>
                      <TableHead>Cargo</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Perfil de acceso</TableHead>
                      <TableHead className="text-center">Alertas marc.</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="w-20" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredProfiles.map((p) => {
                      const isSelf = p.id === currentUser?.id;
                      const emp = p.employee_id ? employeesMap.get(p.employee_id) : null;
                      const cargo = emp?.job_position_id ? jobPositionsMap.get(emp.job_position_id) ?? "—" : "—";
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">{p.full_name}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{emails[p.id] ?? "—"}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {deriveEmployeePassword(p.full_name)}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {emp ? emp.full_name : "—"}
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">{cargo}</TableCell>
                          <TableCell>
                            <Select
                              value={p.role_id ? `${CUSTOM_ROLE_PREFIX}${p.role_id}` : `${SYSTEM_ROLE_PREFIX}${p.role}`}
                              onValueChange={(v) => handleRoleChange(p.id, v)}
                            >
                              <SelectTrigger className="w-52">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                                  <SelectItem key={value} value={`${SYSTEM_ROLE_PREFIX}${value}`}>
                                    {label}
                                  </SelectItem>
                                ))}
                                {customRoles.filter((r) => !r.is_system).length > 0 && (
                                  <div className="px-2 py-1 text-xs font-medium text-muted-foreground">
                                    Roles personalizados
                                  </div>
                                )}
                                {customRoles.filter((r) => !r.is_system).map((r) => (
                                  <SelectItem key={r.id} value={`${CUSTOM_ROLE_PREFIX}${r.id}`}>
                                    {r.name ?? r.role}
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
                          <TableCell className="text-center">
                            <Switch
                              checked={!!p.receives_attendance_alerts}
                              onCheckedChange={(checked) => handleAlertsToggle(p, checked)}
                              title="Recibir alertas de marcación"
                            />
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-2">
                              <Switch
                                checked={p.status === "activo"}
                                disabled={isSelf}
                                onCheckedChange={(checked) => handleStatusToggle(p, checked)}
                              />
                              <Badge variant={p.status === "activo" ? "success" : "secondary"}>
                                {p.status === "activo" ? "Activo" : "Inactivo"}
                              </Badge>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setEditTarget(p)}>
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                disabled={isSelf}
                                onClick={() => setDeleteTarget(p)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>
        <TabsContent value="perfiles" className="pt-4">
          <AccessProfilesPanel />
        </TabsContent>
        <TabsContent value="roles" className="pt-4">
          <RolesPanel />
        </TabsContent>
      </Tabs>

      <CreateUserDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        employees={employees}
        accessProfiles={accessProfiles}
        companyName={companyProfile?.legal_name ?? ""}
        onCreated={fetchData}
      />

      <EditUserDialog
        open={!!editTarget}
        onOpenChange={(open) => !open && setEditTarget(null)}
        user={editTarget}
        currentEmail={editTarget ? emails[editTarget.id] ?? "" : ""}
        employees={employees}
        onUpdated={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar usuario?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el acceso de "{deleteTarget?.full_name}" de forma permanente. Esta acción no se
              puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Users;
