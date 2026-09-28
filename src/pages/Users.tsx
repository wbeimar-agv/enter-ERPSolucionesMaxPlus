import { useEffect, useState } from "react";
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
import {
  ROLE_LABELS,
  type AccessProfile,
  type AppRole,
  type Employee,
  type JobPosition,
  type Profile,
  type ProfileWithAccess,
} from "@/lib/types";
import { deriveEmployeePassword } from "@/lib/employee-access";
import { Loader2, Plus, Pencil, Trash2, UserPlus } from "lucide-react";

const NO_PROFILE_VALUE = "none";

/** Fila normalizada para la tabla de usuarios, válida para vista por empresa o multi-empresa. */
interface UserRow {
  id: string;
  full_name: string;
  role: AppRole;
  employee_id: string | null;
  company_id: string;
  status: Profile["status"];
  access_profile_id: string | null;
  is_platform_admin: boolean;
  email: string;
  employeeName: string;
  jobPositionName: string;
  companyName: string;
}

const Users = () => {
  const { user: currentUser, profile, refreshProfile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [rows, setRows] = useState<UserRow[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [accessProfiles, setAccessProfiles] = useState<AccessProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [provisioning, setProvisioning] = useState(false);
  const [formOpen, setFormOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserRow | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<UserRow | null>(null);

  const isPlatformAdmin = !!profile?.is_platform_admin;

  const fetchData = async () => {
    setLoading(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const token = sessionData.session?.access_token;

    const [profilesRes, employeesRes, accessProfilesRes, jobPositionsRes, usersRes] = await Promise.all([
      supabase.from("profiles").select("*, access_profile:access_profile_id(*)").order("full_name"),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("access_profiles").select("*").order("name"),
      supabase.from("job_positions").select("id, name").order("name"),
      supabase.functions.invoke("manage-user", {
        body: { action: isPlatformAdmin ? "list_all_profiles" : "list_emails" },
        headers: { Authorization: `Bearer ${token}` },
      }),
    ]);

    setEmployees(employeesRes.data ?? []);
    setAccessProfiles(accessProfilesRes.data ?? []);

    if (profilesRes.error) {
      toast.error("No se pudieron cargar los usuarios", { description: profilesRes.error.message });
    }

    const empMap = new Map<string, Employee>(
      ((employeesRes.data as Employee[] | null) ?? []).map((e) => [e.id, e])
    );
    const jpMap = new Map<string, string>(
      ((jobPositionsRes.data as JobPosition[] | null) ?? []).map((j) => [j.id, j.name])
    );

    if (isPlatformAdmin) {
      // El super-admin ve los usuarios de TODAS las empresas (vía service-role).
      const payload = usersRes.data as { rows?: Partial<UserRow>[]; error?: string } | null;
      if (usersRes.error || payload?.error) {
        toast.error("No se pudieron cargar todos los usuarios", {
          description: payload?.error ?? usersRes.error?.message,
        });
      }
      setRows(
        (payload?.rows ?? []).map((r) => ({
          id: r.id ?? "",
          full_name: r.full_name ?? "",
          role: r.role ?? "empleado",
          employee_id: r.employee_id ?? null,
          company_id: r.company_id ?? "",
          status: r.status ?? "activo",
          access_profile_id: r.access_profile_id ?? null,
          is_platform_admin: !!r.is_platform_admin,
          email: r.email ?? "",
          employeeName: r.employeeName ?? "",
          jobPositionName: r.jobPositionName ?? "",
          companyName: r.companyName ?? "",
        }))
      );
    } else {
      // Admin de empresa: solo los usuarios de su empresa (RLS).
      const emailMap = (usersRes.data as { emails?: Record<string, string> } | null)?.emails ?? {};
      const ownCompany = companyProfile?.legal_name ?? "";
      setRows(
        ((profilesRes.data as ProfileWithAccess[] | null) ?? []).map((p) => {
          const emp = p.employee_id ? empMap.get(p.employee_id) : null;
          return {
            id: p.id,
            full_name: p.full_name,
            role: p.role,
            employee_id: p.employee_id,
            company_id: p.company_id,
            status: p.status,
            access_profile_id: p.access_profile_id,
            is_platform_admin: p.is_platform_admin,
            email: emailMap[p.id] ?? "",
            employeeName: emp?.full_name ?? "",
            jobPositionName: emp?.job_position_id ? (jpMap.get(emp.job_position_id) ?? "") : "",
            companyName: ownCompany,
          };
        })
      );
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.is_platform_admin]);

  const handleRoleChange = async (profileId: string, role: AppRole) => {
    const { error } = await supabase.from("profiles").update({ role }).eq("id", profileId);
    if (error) {
      toast.error("No se pudo actualizar el rol", { description: error.message });
    } else {
      toast.success("Rol actualizado");
      await fetchData();
      if (profileId === currentUser?.id) await refreshProfile();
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

  const handleStatusToggle = async (target: UserRow, checked: boolean) => {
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

  const handleProvisionAll = async () => {
    setProvisioning(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("manage-user", {
      body: { action: "provision_all_employees" },
      headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
    });
    setProvisioning(false);
    if (error || (data as { error?: string })?.error) {
      toast.error("No se pudo cargar los usuarios", {
        description: (data as { error?: string })?.error ?? error?.message,
      });
      return;
    }
    const r = (data as { created?: number; skipped?: number; errorCount?: number }) ?? {};
    toast.success(
      `Carga completada: ${r.created ?? 0} creados, ${r.skipped ?? 0} ya tenían acceso${
        (r.errorCount ?? 0) > 0 ? `, ${r.errorCount} con error` : ""
      }`
    );
    fetchData();
  };

  const toProfileWithAccess = (r: UserRow): ProfileWithAccess =>
    ({
      id: r.id,
      full_name: r.full_name,
      role: r.role,
      employee_id: r.employee_id,
      company_id: r.company_id,
      status: r.status,
      access_profile_id: r.access_profile_id,
      is_platform_admin: r.is_platform_admin,
      created_at: "",
      access_profile: null,
    }) as ProfileWithAccess;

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
            {isPlatformAdmin && (
              <Button variant="outline" onClick={handleProvisionAll} disabled={provisioning}>
                {provisioning ? <Loader2 className="h-4 w-4 animate-spin" /> : <UserPlus className="h-4 w-4" />}
                Cargar usuarios (todas las empresas)
              </Button>
            )}
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              Nuevo usuario
            </Button>
          </div>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Usuarios del sistema</CardTitle>
              <CardDescription>{rows.length} cuentas registradas</CardDescription>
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
                      <TableHead>Correo</TableHead>
                      <TableHead>Clave</TableHead>
                      {isPlatformAdmin && <TableHead>Empresa</TableHead>}
                      <TableHead>Empleado vinculado</TableHead>
                      <TableHead>Cargo</TableHead>
                      <TableHead>Rol</TableHead>
                      <TableHead>Perfil de acceso</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="w-20" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {rows.map((p) => {
                      const isSelf = p.id === currentUser?.id;
                      return (
                        <TableRow key={p.id}>
                          <TableCell className="font-medium">{p.full_name}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{p.email || "—"}</TableCell>
                          <TableCell className="font-mono text-xs text-muted-foreground">
                            {deriveEmployeePassword(p.full_name)}
                          </TableCell>
                          {isPlatformAdmin && (
                            <TableCell className="text-sm text-muted-foreground">{p.companyName || "—"}</TableCell>
                          )}
                          <TableCell className="text-sm text-muted-foreground">{p.employeeName || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{p.jobPositionName || "—"}</TableCell>
                          <TableCell>
                            <Select value={p.role} onValueChange={(v) => handleRoleChange(p.id, v as AppRole)}>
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
        user={editTarget ? toProfileWithAccess(editTarget) : null}
        currentEmail={editTarget?.email ?? ""}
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
