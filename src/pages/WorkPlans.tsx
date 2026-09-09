import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { WorkPlanEditorDialog } from "@/components/employees/work-plan-editor-dialog";
import { ClientScheduleMatrix } from "@/components/assignments/client-schedule-matrix";
import { generateWorkPlanPdf } from "@/lib/pdf";
import { Loader2, Search, ClipboardList, MoreVertical, Pencil, Printer, Trash2, List, Building2 } from "lucide-react";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_WORK_PLANS,
  type Assignment,
  type Employee,
  type JobPosition,
  type WorkPlan,
  type WorkPlanActivity,
} from "@/lib/types";

const WorkPlans = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [workPlans, setWorkPlans] = useState<WorkPlan[]>([]);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [employeeClientIds, setEmployeeClientIds] = useState<Record<string, string>>({});
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [viewMode, setViewMode] = useState<"lista" | "calendario">("lista");
  const [matrixClientId, setMatrixClientId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editorEmployee, setEditorEmployee] = useState<Employee | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [deletePlan, setDeletePlan] = useState<WorkPlan | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = profile ? CAN_MANAGE_WORK_PLANS.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const positionsMap = useMemo(() => new Map(positions.map((p) => [p.id, p.name])), [positions]);
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const workPlansByEmployee = useMemo(
    () => new Map(workPlans.map((wp) => [wp.employee_id, wp])),
    [workPlans]
  );

  /** Cliente efectivo del empleado: plan de trabajo si existe, si no, asignación activa. */
  const getEffectiveClientId = (empId: string): string | null => {
    const plan = workPlansByEmployee.get(empId);
    if (plan?.client_id) return plan.client_id;
    return employeeClientIds[empId] ?? null;
  };

  const load = async () => {
    setLoading(true);
    const [employeesRes, positionsRes, workPlansRes, clientsRes, assignRes] = await Promise.all([
      supabase.from("employees").select("*").eq("status", "activo").order("full_name"),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("work_plans").select("*"),
      supabase.from("clients").select("id, name").eq("status", "activo").order("name"),
      supabase.from("assignments").select("*").eq("status", "activa").order("created_at", { ascending: false }),
    ]);
    if (employeesRes.error) {
      toast.error("No se pudieron cargar los empleados", { description: employeesRes.error.message });
    }
    setEmployees(employeesRes.data ?? []);
    setPositions(positionsRes.data ?? []);
    setWorkPlans(workPlansRes.data ?? []);
    setClients(clientsRes.data ?? []);
    setAssignments(assignRes.data ?? []);
    // Mapa empId → client_id (toma la asignación más reciente).
    const assignMap: Record<string, string> = {};
    for (const a of assignRes.data ?? []) {
      if (a.client_id && !assignMap[a.employee_id]) assignMap[a.employee_id] = a.client_id;
    }
    setEmployeeClientIds(assignMap);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filteredEmployees = employees
    .filter((e) => e.full_name.toLowerCase().includes(search.toLowerCase()))
    .sort((a, b) => {
      const clientA = (getEffectiveClientId(a.id) ? clientsMap.get(getEffectiveClientId(a.id)!) ?? "zzz" : "zzz").toLowerCase();
      const clientB = (getEffectiveClientId(b.id) ? clientsMap.get(getEffectiveClientId(b.id)!) ?? "zzz" : "zzz").toLowerCase();
      if (clientA !== clientB) return clientA.localeCompare(clientB, "es");
      return a.full_name.localeCompare(b.full_name, "es");
    });

  const clientMatrixAssignments = useMemo(
    () => assignments.filter((a) => a.client_id === matrixClientId && a.status === "activa"),
    [assignments, matrixClientId]
  );

  const openEditor = (employee: Employee) => {
    setEditorEmployee(employee);
    setEditorOpen(true);
  };

  const handlePrint = async (employee: Employee, plan: WorkPlan) => {
    setPrintingId(employee.id);
    try {
      const { data: planActivities, error } = await supabase
        .from("work_plan_activities")
        .select("*")
        .eq("work_plan_id", plan.id);
      if (error) throw error;
      const rows = (planActivities ?? []) as WorkPlanActivity[];

      let nameById = new Map<string, string>();
      if (rows.length > 0) {
        const activityIds = Array.from(new Set(rows.map((r) => r.activity_id)));
        const { data: activitiesData } = await supabase
          .from("activities")
          .select("id, name")
          .in("id", activityIds);
        nameById = new Map((activitiesData ?? []).map((a) => [a.id, a.name]));
      }

      const lines = rows.map((r) => ({
        activityName: nameById.get(r.activity_id) ?? "Actividad",
        daysOfWeek: r.days_of_week ?? [],
        startTime: r.start_time ?? null,
        endTime: r.end_time ?? null,
      }));

      const jobPositionName = employee.job_position_id
        ? positionsMap.get(employee.job_position_id) ?? null
        : null;
      await generateWorkPlanPdf(
        employee,
        jobPositionName,
        plan.recommendations ?? null,
        lines,
        companyProfile
      );
    } catch (err) {
      toast.error("No se pudo generar el PDF", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setPrintingId(null);
    }
  };

  const handleDeletePlan = async () => {
    if (!deletePlan) return;
    setDeleting(true);
    const { error } = await supabase.from("work_plans").delete().eq("id", deletePlan.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar el plan de trabajo", { description: error.message });
      return;
    }
    toast.success("Plan de trabajo eliminado");
    setDeletePlan(null);
    load();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Plan de trabajo</h1>
          <p className="text-sm text-muted-foreground">
            Cronograma de actividades y recomendaciones específicas de cada empleado, autocargado desde el cargo.
          </p>
        </div>
        <div className="flex rounded-md border border-border p-0.5">
          <Button
            size="sm"
            variant={viewMode === "lista" ? "default" : "ghost"}
            onClick={() => setViewMode("lista")}
          >
            <List className="h-4 w-4" />
            Lista
          </Button>
          <Button
            size="sm"
            variant={viewMode === "calendario" ? "default" : "ghost"}
            onClick={() => {
              setViewMode("calendario");
              if (!matrixClientId && clients.length > 0) setMatrixClientId(clients[0].id);
            }}
          >
            <Building2 className="h-4 w-4" />
            Por cliente
          </Button>
        </div>
      </div>

      {viewMode === "calendario" ? (
        <Card>
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-base font-medium">Programación por cliente</p>
                <p className="text-sm text-muted-foreground">Matriz semanal de las asignaciones del cliente seleccionado.</p>
              </div>
              <Select value={matrixClientId} onValueChange={setMatrixClientId}>
                <SelectTrigger className="w-full sm:w-64">
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {matrixClientId ? (
              <ClientScheduleMatrix assignments={clientMatrixAssignments} employees={employees} />
            ) : (
              <p className="py-12 text-center text-sm text-muted-foreground">
                Selecciona un cliente para ver su programación semanal.
              </p>
            )}
          </CardContent>
        </Card>
      ) : (
      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar empleado..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filteredEmployees.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No hay empleados registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Plan de trabajo</TableHead>
                  {canManage && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((employee) => {
                  const plan = workPlansByEmployee.get(employee.id);
                  return (
                    <TableRow key={employee.id}>
                      <TableCell className="font-medium">{employee.full_name}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {(() => {
                          const cid = getEffectiveClientId(employee.id);
                          return cid ? clientsMap.get(cid) ?? "—" : "—";
                        })()}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {employee.job_position_id ? positionsMap.get(employee.job_position_id) ?? "—" : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={plan ? "success" : "secondary"}>
                          {plan ? "Con plan" : "Sin plan"}
                        </Badge>
                      </TableCell>
                      {canManage && (
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                disabled={printingId === employee.id}
                              >
                                {printingId === employee.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <MoreVertical className="h-4 w-4" />
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => openEditor(employee)}>
                                {plan ? <Pencil className="h-4 w-4" /> : <ClipboardList className="h-4 w-4" />}
                                {plan ? "Editar plan" : "Crear plan"}
                              </DropdownMenuItem>
                              {plan && (
                                <DropdownMenuItem
                                  disabled={printingId === employee.id}
                                  onClick={() => handlePrint(employee, plan)}
                                >
                                  <Printer className="h-4 w-4" />
                                  Imprimir PDF
                                </DropdownMenuItem>
                              )}
                              {plan && canDelete && (
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setDeletePlan(plan)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Eliminar plan
                                </DropdownMenuItem>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      )}

      <WorkPlanEditorDialog open={editorOpen} onOpenChange={setEditorOpen} employee={editorEmployee} onSaved={load} />

      <AlertDialog open={!!deletePlan} onOpenChange={(open) => !open && setDeletePlan(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar plan de trabajo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará por completo el plan de trabajo. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeletePlan} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default WorkPlans;
