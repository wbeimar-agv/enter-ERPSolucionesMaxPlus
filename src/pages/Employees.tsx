import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { EmployeeFormDialog } from "@/components/employees/employee-form-dialog";
import { CreateEmployeeAccessDialog } from "@/components/employees/create-employee-access-dialog";
import { generateEmployeeRecordsBatchPdf, type EmployeeFullRecordInput } from "@/lib/pdf";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import {
  CAN_MANAGE_EMPLOYEES,
  SPECIALTY_LABELS,
  type ArlProvider,
  type Assignment,
  type Client,
  type Employee,
  type EmployeeContract,
  type EmployeeSpecialty,
  type EpsProvider,
  type Interview,
  type Memo,
  type PayrollEvent,
  type PensionFund,
  type SeveranceFund,
  type UniformDelivery,
  type WellnessFund,
} from "@/lib/types";
import { useNavigate } from "react-router-dom";
import { Loader2, MoreVertical, Plus, Search, UserPlus, Pencil, Trash2, FileClock, Printer } from "lucide-react";

const Employees = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [specialtyFilter, setSpecialtyFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [accessTarget, setAccessTarget] = useState<Employee | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [printingAll, setPrintingAll] = useState(false);

  const canManage = profile ? CAN_MANAGE_EMPLOYEES.includes(profile.role) : false;

  const fetchEmployees = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("employees")
      .select("*")
      .order("full_name");
    if (error) {
      toast.error("No se pudieron cargar los empleados", { description: error.message });
    } else {
      setEmployees(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchEmployees();
  }, []);

  const filtered = useMemo(() => {
    return employees.filter((emp) => {
      const matchesSearch =
        !search ||
        emp.full_name.toLowerCase().includes(search.toLowerCase()) ||
        emp.document_id.toLowerCase().includes(search.toLowerCase());
      const matchesSpecialty = specialtyFilter === "all" || emp.specialty === specialtyFilter;
      const matchesStatus = statusFilter === "all" || emp.status === statusFilter;
      return matchesSearch && matchesSpecialty && matchesStatus;
    });
  }, [employees, search, specialtyFilter, statusFilter]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("employees").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Empleado eliminado");
      fetchEmployees();
    }
    setDeleteTarget(null);
  };

  const handlePrintFilteredRecords = async () => {
    if (filtered.length === 0) return;
    setPrintingAll(true);
    try {
      const [clientsRes, epsRes, arlRes, pensionRes, severanceRes, wellnessRes, profilesRes] = await Promise.all([
        supabase.from("clients").select("*"),
        supabase.from("eps_providers").select("*"),
        supabase.from("arl_providers").select("*"),
        supabase.from("pension_funds").select("*"),
        supabase.from("severance_funds").select("*"),
        supabase.from("wellness_funds").select("*"),
        supabase.from("profiles").select("*"),
      ]);
      const clientsMap = new Map((clientsRes.data ?? []).map((c: Client) => [c.id, c]));
      const epsMap = new Map((epsRes.data ?? []).map((o: EpsProvider) => [o.id, o.name]));
      const arlMap = new Map((arlRes.data ?? []).map((o: ArlProvider) => [o.id, o.name]));
      const pensionMap = new Map((pensionRes.data ?? []).map((o: PensionFund) => [o.id, o.name]));
      const severanceMap = new Map((severanceRes.data ?? []).map((o: SeveranceFund) => [o.id, o.name]));
      const wellnessMap = new Map((wellnessRes.data ?? []).map((o: WellnessFund) => [o.id, o.name]));
      const approvedByMap = new Map(
        (profilesRes.data ?? []).map((p: { id: string; full_name: string }) => [p.id, p.full_name])
      );

      const inputs: EmployeeFullRecordInput[] = [];
      for (const emp of filtered) {
        const [assignmentsRes, payrollRes, deliveriesRes, memosRes, contractsRes, interviewsRes] = await Promise.all([
          supabase.from("assignments").select("*").eq("employee_id", emp.id),
          supabase.from("payroll_events").select("*").eq("employee_id", emp.id),
          supabase.from("uniform_deliveries").select("*").eq("employee_id", emp.id),
          supabase.from("memos").select("*").eq("employee_id", emp.id),
          supabase.from("employee_contracts").select("*").eq("employee_id", emp.id),
          supabase.from("interviews").select("*").eq("employee_id", emp.id),
        ]);
        inputs.push({
          employee: emp,
          assignments: (assignmentsRes.data ?? []) as Assignment[],
          payrollEvents: (payrollRes.data ?? []) as PayrollEvent[],
          deliveries: (deliveriesRes.data ?? []) as UniformDelivery[],
          memos: (memosRes.data ?? []) as Memo[],
          contracts: (contractsRes.data ?? []) as EmployeeContract[],
          interviews: (interviewsRes.data ?? []) as Interview[],
          clientsMap,
          epsMap,
          arlMap,
          pensionMap,
          severanceMap,
          wellnessMap,
          approvedByMap,
          company: companyProfile,
        });
      }
      await generateEmployeeRecordsBatchPdf(inputs);
      toast.success(`Se generó un PDF combinado con ${filtered.length} hojas de vida`);
    } finally {
      setPrintingAll(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Empleados</h1>
          <p className="text-sm text-muted-foreground">
            Personal en misión: funciones, especialidad y datos de seguridad social.
          </p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={handlePrintFilteredRecords} disabled={printingAll || filtered.length === 0}>
              {printingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Imprimir hojas de vida agrupadas ({filtered.length})
            </Button>
            <Button
              onClick={() => {
                setEditingEmployee(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Nuevo empleado
            </Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Listado de empleados</CardTitle>
              <CardDescription>{filtered.length} de {employees.length} registrados</CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Buscar por nombre o documento"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="w-full pl-8 sm:w-64"
                />
              </div>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-40">
                  <SelectValue placeholder="Estado" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Activos y retirados</SelectItem>
                  <SelectItem value="activo">Solo activos</SelectItem>
                  <SelectItem value="inactivo">Solo retirados</SelectItem>
                </SelectContent>
              </Select>
              <Select value={specialtyFilter} onValueChange={setSpecialtyFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Especialidad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas las especialidades</SelectItem>
                  {Object.entries(SPECIALTY_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No hay empleados que coincidan con los filtros.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Especialidad</TableHead>
                  <TableHead>Contacto</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((emp) => (
                  <TableRow key={emp.id}>
                    <TableCell className="font-medium">{emp.full_name}</TableCell>
                    <TableCell>{emp.document_id}</TableCell>
                    <TableCell>{SPECIALTY_LABELS[emp.specialty as EmployeeSpecialty]}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {emp.phone || emp.email || "—"}
                    </TableCell>
                    <TableCell>
                      <Badge variant={emp.status === "activo" ? "success" : "secondary"}>
                        {emp.status === "activo" ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
                    {canManage && (
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => navigate(`/empleados/${emp.id}`)}>
                              <FileClock className="h-4 w-4" />
                              Ver hoja de vida
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingEmployee(emp);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setAccessTarget(emp)}>
                              <UserPlus className="h-4 w-4" />
                              Crear acceso de usuario
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTarget(emp)}
                            >
                              <Trash2 className="h-4 w-4" />
                              Eliminar
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <EmployeeFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        employee={editingEmployee}
        onSaved={fetchEmployees}
      />

      <CreateEmployeeAccessDialog
        open={!!accessTarget}
        onOpenChange={(open) => !open && setAccessTarget(null)}
        employee={accessTarget}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar empleado?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará a {deleteTarget?.full_name} y no se puede deshacer. Las asignaciones y
              novedades asociadas también se eliminarán.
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

export default Employees;
