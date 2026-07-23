import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { WorkPlanEditorDialog } from "@/components/employees/work-plan-editor-dialog";
import { Loader2, Search, ClipboardList } from "lucide-react";
import { CAN_MANAGE_WORK_PLANS, type Employee, type JobPosition, type WorkPlan } from "@/lib/types";

const WorkPlans = () => {
  const { profile } = useAuth();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [workPlans, setWorkPlans] = useState<WorkPlan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editorEmployee, setEditorEmployee] = useState<Employee | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);

  const canManage = profile ? CAN_MANAGE_WORK_PLANS.includes(profile.role) : false;

  const positionsMap = useMemo(() => new Map(positions.map((p) => [p.id, p.name])), [positions]);
  const workPlansByEmployee = useMemo(
    () => new Map(workPlans.map((wp) => [wp.employee_id, wp])),
    [workPlans]
  );

  const load = async () => {
    setLoading(true);
    const [employeesRes, positionsRes, workPlansRes] = await Promise.all([
      supabase.from("employees").select("*").eq("status", "activo").order("full_name"),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("work_plans").select("*"),
    ]);
    if (employeesRes.error) {
      toast.error("No se pudieron cargar los empleados", { description: employeesRes.error.message });
    }
    setEmployees(employeesRes.data ?? []);
    setPositions(positionsRes.data ?? []);
    setWorkPlans(workPlansRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const filteredEmployees = employees.filter((e) => e.full_name.toLowerCase().includes(search.toLowerCase()));

  const openEditor = (employee: Employee) => {
    setEditorEmployee(employee);
    setEditorOpen(true);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Plan de trabajo</h1>
        <p className="text-sm text-muted-foreground">
          Cronograma de actividades y recomendaciones específicas de cada empleado, autocargado desde el cargo.
        </p>
      </div>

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
                  <TableHead>Cargo</TableHead>
                  <TableHead>Plan de trabajo</TableHead>
                  {canManage && <TableHead className="w-32" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((employee) => {
                  const plan = workPlansByEmployee.get(employee.id);
                  return (
                    <TableRow key={employee.id}>
                      <TableCell className="font-medium">{employee.full_name}</TableCell>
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
                          <Button size="sm" variant="outline" onClick={() => openEditor(employee)}>
                            <ClipboardList className="h-3.5 w-3.5" />
                            {plan ? "Editar" : "Crear plan"}
                          </Button>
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

      <WorkPlanEditorDialog open={editorOpen} onOpenChange={setEditorOpen} employee={editorEmployee} onSaved={load} />
    </div>
  );
};

export default WorkPlans;
