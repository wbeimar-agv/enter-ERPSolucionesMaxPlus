import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useSpecialMode } from "@/contexts/special-mode";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { ImportFromInterviewDialog } from "@/components/employees/import-from-interview-dialog";
import { EmployeeContractFormDialog } from "@/components/employees/employee-contract-form-dialog";
import { CreateEmployeeAccessDialog } from "@/components/employees/create-employee-access-dialog";
import { AssignClientDialog } from "@/components/employees/assign-client-dialog";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import { generateEmployeeRecordsBatchPdf, runPdfAction, type EmployeeFullRecordInput } from "@/lib/pdf";
import { deriveEmployeeEmail, deriveEmployeePassword } from "@/lib/employee-access";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_EMPLOYEES,
  CAN_MANAGE_USERS,
  type Area,
  type ArlProvider,
  type Assignment,
  type Client,
  type Employee,
  type EmployeeContract,
  type EpsProvider,
  type Interview,
  type JobPosition,
  type Memo,
  type PayrollEvent,
  type PensionFund,
  type SeveranceFund,
  type UniformDelivery,
  type WellnessFund,
} from "@/lib/types";
import { useNavigate } from "react-router-dom";
import { Loader2, MoreVertical, Plus, Search, UserPlus, Pencil, Trash2, FileClock, Printer, Upload, ClipboardCheck, UserX, Eye, Building2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const initialsOf = (name: string) =>
  name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

const Employees = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const navigate = useNavigate();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [jobPositionFilter, setJobPositionFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<string>("activo");
  const [hireFrom, setHireFrom] = useState("");
  const [hireTo, setHireTo] = useState("");
  const [termFrom, setTermFrom] = useState("");
  const [termTo, setTermTo] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [epsOptions, setEpsOptions] = useState<EpsProvider[]>([]);
  const [arlOptions, setArlOptions] = useState<ArlProvider[]>([]);
  const [pensionOptions, setPensionOptions] = useState<PensionFund[]>([]);
  const [severanceOptions, setSeveranceOptions] = useState<SeveranceFund[]>([]);
  const [wellnessOptions, setWellnessOptions] = useState<WellnessFund[]>([]);
  const [editingEmployee, setEditingEmployee] = useState<Employee | null>(null);
  const [accessTarget, setAccessTarget] = useState<Employee | null>(null);
  const [assignTarget, setAssignTarget] = useState<Employee | null>(null);
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [employeeClientNames, setEmployeeClientNames] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);
  const [inactivateTarget, setInactivateTarget] = useState<Employee | null>(null);
  const [inactivating, setInactivating] = useState(false);
  const [printingAll, setPrintingAll] = useState(false);
  const [contractPromptEmployee, setContractPromptEmployee] = useState<Employee | null>(null);
  const [importInterviewOpen, setImportInterviewOpen] = useState(false);
  const [selectedInterview, setSelectedInterview] = useState<Interview | null>(null);

  const canCreate = profile ? roleAllows(profile, CAN_MANAGE_EMPLOYEES) && can(profile, "personal", "empleados", "create") : false;
  const canEdit = profile ? roleAllows(profile, CAN_MANAGE_EMPLOYEES) && can(profile, "personal", "empleados", "update") : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "personal", "empleados", "delete") : false;
  const canViewAccess = profile ? roleAllows(profile, CAN_MANAGE_USERS) : false;
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const areasMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const rutaPositionIds = useMemo(() => new Set(jobPositions.filter((p) => p.is_ruta).map((p) => p.id)), [jobPositions]);

  const fetchEmployees = async () => {
    setLoading(true);
    const [employeesRes, jobPositionsRes, areasRes, epsRes, arlRes, pensionRes, severanceRes, wellnessRes, clientsRes, assignmentsRes] =
      await Promise.all([
        supabase.from("employees").select("*").eq("is_special", isSpecial).order("full_name"),
        supabase.from("job_positions").select("*").order("name"),
        supabase.from("areas").select("*").order("name"),
        supabase.from("eps_providers").select("*"),
        supabase.from("arl_providers").select("*"),
        supabase.from("pension_funds").select("*"),
        supabase.from("severance_funds").select("*"),
        supabase.from("wellness_funds").select("*"),
        supabase.from("clients").select("id, name").eq("status", "activo").eq("is_special", isSpecial).order("name"),
        supabase
          .from("assignments")
          .select("employee_id, clients(name)")
          .eq("status", "activa")
          .order("created_at", { ascending: false }),
      ]);
    if (employeesRes.error) {
      toast.error("No se pudieron cargar los empleados", { description: employeesRes.error.message });
    } else {
      setEmployees(employeesRes.data ?? []);
    }
    setJobPositions(jobPositionsRes.data ?? []);
    setAreas(areasRes.data ?? []);
    setEpsOptions(epsRes.data ?? []);
    setArlOptions(arlRes.data ?? []);
    setPensionOptions(pensionRes.data ?? []);
    setSeveranceOptions(severanceRes.data ?? []);
    setWellnessOptions(wellnessRes.data ?? []);
    setClients((clientsRes.data as { id: string; name: string }[]) ?? []);
    // Cliente(s) asignado(s) a cada empleado (misma asignación que Turnos).
    const nameMap: Record<string, Set<string>> = {};
    for (const a of (assignmentsRes.data ?? []) as unknown as { employee_id: string; clients: { name: string } | null }[]) {
      const clientName = a.clients?.name;
      if (!clientName) continue;
      if (!nameMap[a.employee_id]) nameMap[a.employee_id] = new Set();
      nameMap[a.employee_id].add(clientName);
    }
    const flat: Record<string, string> = {};
    for (const [empId, names] of Object.entries(nameMap)) flat[empId] = Array.from(names).join(", ");
    setEmployeeClientNames(flat);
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
      const matchesJobPosition = jobPositionFilter === "all" || emp.job_position_id === jobPositionFilter;
      const matchesStatus = statusFilter === "all" || emp.status === statusFilter;
      const inRange = (value: string | null, from: string, to: string) => {
        if (!from && !to) return true;
        if (!value) return false;
        if (from && value < from) return false;
        if (to && value > to) return false;
        return true;
      };
      const matchesHire = inRange(emp.hire_date ?? null, hireFrom, hireTo);
      const matchesTerm = inRange(emp.termination_date ?? null, termFrom, termTo);
      return matchesSearch && matchesJobPosition && matchesStatus && matchesHire && matchesTerm;
    });
  }, [employees, search, jobPositionFilter, statusFilter, hireFrom, hireTo, termFrom, termTo]);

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

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;
      const fullName = row.nombre || row["nombre completo"];
      const documentId = row.documento || row.cedula;
      if (!fullName) {
        errors.push(`${rowLabel}: falta la columna "nombre"`);
        continue;
      }
      if (!documentId) {
        errors.push(`${rowLabel}: falta la columna "documento"`);
        continue;
      }

      let job_position_id: string | null = null;
      if (row.cargo) {
        const found = jobPositions.find((p) => p.name.toLowerCase() === row.cargo.toLowerCase());
        if (!found) {
          errors.push(`${rowLabel}: no se encontró el cargo "${row.cargo}"`);
          continue;
        }
        job_position_id = found.id;
      } else {
        errors.push(`${rowLabel}: falta la columna "cargo"`);
        continue;
      }
      const area_id = jobPositions.find((p) => p.id === job_position_id)?.area_id ?? null;

      const lookupOrError = (
        value: string | undefined,
        options: { id: string; name: string }[],
        label: string
      ): { id: string | null; error?: string } => {
        if (!value) return { id: null };
        const found = options.find((o) => o.name.toLowerCase() === value.toLowerCase());
        if (!found) return { id: null, error: `no se encontró ${label} "${value}"` };
        return { id: found.id };
      };

      const epsResult = lookupOrError(row.eps, epsOptions, "la EPS");
      const arlResult = lookupOrError(row.arl, arlOptions, "la ARL");
      const pensionResult = lookupOrError(row.pension || row["fondo de pension"], pensionOptions, "el fondo de pensión");
      const severanceResult = lookupOrError(
        row.cesantias || row["fondo de cesantias"],
        severanceOptions,
        "el fondo de cesantías"
      );
      const wellnessResult = lookupOrError(
        row.bienestar || row["fondo de bienestar"],
        wellnessOptions,
        "el fondo de bienestar"
      );
      const lookupError =
        epsResult.error || arlResult.error || pensionResult.error || severanceResult.error || wellnessResult.error;
      if (lookupError) {
        errors.push(`${rowLabel}: ${lookupError}`);
        continue;
      }

      const payload = {
        full_name: fullName,
        document_id: documentId,
        phone: row.telefono || null,
        email: row.correo || null,
        job_position_id,
        area_id,
        hire_date: row["fecha de ingreso"] || row.ingreso || null,
        status: "activo" as const,
        eps_id: epsResult.id,
        arl_id: arlResult.id,
        pension_fund_id: pensionResult.id,
        severance_fund_id: severanceResult.id,
        wellness_fund_id: wellnessResult.id,
        base_salary: row.salario ? Number(row.salario.replace(/[^0-9.]/g, "")) || null : null,
        notes: row.notas || null,
      };

      const { error } = await supabase.from("employees").insert(payload);
      if (error) {
        errors.push(`${rowLabel} (${fullName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchEmployees();
    return { success, errors };
  };

  const handlePrintFilteredRecords = async (preview = false) => {
    if (filtered.length === 0) return;
    setPrintingAll(true);
    try {
      const [clientsRes, epsRes, arlRes, pensionRes, severanceRes, wellnessRes, profilesRes] = await Promise.all([
        supabase.from("clients").select("*").eq("is_special", isSpecial),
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
          jobPositionsMap,
          company: companyProfile,
        });
      }
      await runPdfAction(() => generateEmployeeRecordsBatchPdf(inputs), preview);
      toast.success(`Se generó un PDF combinado con ${filtered.length} hojas de vida`);
    } finally {
      setPrintingAll(false);
    }
  };

  const handleInactivate = async () => {
    if (!inactivateTarget) return;
    setInactivating(true);
    // Al actualizar employees.status a 'inactivo', la base de datos sincroniza
    // automáticamente el acceso al sistema (perfil inactivo y cuenta bloqueada).
    const { error: empErr } = await supabase
      .from("employees")
      .update({ status: "inactivo" })
      .eq("id", inactivateTarget.id);
    if (empErr) {
      setInactivating(false);
      toast.error("No se pudo inactivar el empleado", { description: empErr.message });
      return;
    }
    setInactivating(false);
    toast.success("Empleado inactivado y acceso al sistema desactivado");
    setInactivateTarget(null);
    fetchEmployees();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Empleados</h1>
          <p className="text-sm text-muted-foreground">
            Personal en misión: cargo y datos de seguridad social.
          </p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => handlePrintFilteredRecords()} disabled={printingAll || filtered.length === 0}>
              {printingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
              Imprimir hojas de vida agrupadas ({filtered.length})
            </Button>
            <Button variant="outline" onClick={() => handlePrintFilteredRecords(true)} disabled={printingAll || filtered.length === 0}>
              {printingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
              Ver
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button variant="outline" onClick={() => setImportInterviewOpen(true)}>
              <ClipboardCheck className="h-4 w-4" />
              Importar desde entrevista
            </Button>
            <Button
              onClick={() => {
                setEditingEmployee(null);
                setSelectedInterview(null);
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
              <Select value={jobPositionFilter} onValueChange={setJobPositionFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue placeholder="Cargo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todos los cargos</SelectItem>
                  {jobPositions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="flex flex-col gap-2 border-t border-border/60 pt-3 sm:flex-row sm:items-end sm:flex-wrap">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Fecha de ingreso (desde)</Label>
              <Input type="date" value={hireFrom} onChange={(e) => setHireFrom(e.target.value)} className="h-9 sm:w-44" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Fecha de ingreso (hasta)</Label>
              <Input type="date" value={hireTo} onChange={(e) => setHireTo(e.target.value)} className="h-9 sm:w-44" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Fecha de retiro (desde)</Label>
              <Input type="date" value={termFrom} onChange={(e) => setTermFrom(e.target.value)} className="h-9 sm:w-44" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground">Fecha de retiro (hasta)</Label>
              <Input type="date" value={termTo} onChange={(e) => setTermTo(e.target.value)} className="h-9 sm:w-44" />
            </div>
            {(hireFrom || hireTo || termFrom || termTo) && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-9"
                onClick={() => {
                  setHireFrom("");
                  setHireTo("");
                  setTermFrom("");
                  setTermTo("");
                }}
              >
                Limpiar fechas
              </Button>
            )}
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
                  {(canEdit || canDelete) && <TableHead className="w-10" />}
                  <TableHead className="w-12" />
                  <TableHead>Nombre</TableHead>
                  <TableHead>Documento</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Área</TableHead>
                  <TableHead>Contacto</TableHead>
                  {canViewAccess && <TableHead>Usuario</TableHead>}
                  {canViewAccess && <TableHead>Clave</TableHead>}
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((emp) => (
                  <TableRow key={emp.id}>
                    {canEdit && (
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onClick={() => navigate(`/empleados/${emp.id}`)}>
                              <FileClock className="h-4 w-4" />
                              Ver hoja de vida
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingEmployee(emp);
                                setSelectedInterview(null);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setAssignTarget(emp)}>
                              <Building2 className="h-4 w-4" />
                              Asignar cliente
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setAccessTarget(emp)}>
                              <UserPlus className="h-4 w-4" />
                              Crear acceso de usuario
                            </DropdownMenuItem>
                            {emp.status === "activo" && (
                              <DropdownMenuItem
                                className="text-warning focus:text-warning"
                                onClick={() => setInactivateTarget(emp)}
                              >
                                <UserX className="h-4 w-4" />
                                Inactivar empleado
                              </DropdownMenuItem>
                            )}
                            {canDelete && (
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setDeleteTarget(emp)}
                              >
                                <Trash2 className="h-4 w-4" />
                                Eliminar
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                    <TableCell>
                      <Avatar className="h-8 w-8">
                        {emp.photo_url && <AvatarImage src={emp.photo_url} alt={emp.full_name} />}
                        <AvatarFallback className="bg-muted text-xs text-muted-foreground">
                          {initialsOf(emp.full_name)}
                        </AvatarFallback>
                      </Avatar>
                    </TableCell>
                    <TableCell className="font-medium">{emp.full_name}</TableCell>
                    <TableCell>{emp.document_id}</TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        <span>{emp.job_position_id ? jobPositionsMap.get(emp.job_position_id) ?? "—" : "—"}</span>
                        {emp.job_position_id && rutaPositionIds.has(emp.job_position_id) && (
                          <Badge variant="warning" className="text-[10px]">Ruta</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {emp.job_position_id && rutaPositionIds.has(emp.job_position_id)
                        ? "Sin cliente fijo"
                        : employeeClientNames[emp.id] ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {emp.area_id ? areasMap.get(emp.area_id) ?? "—" : "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {emp.phone || emp.email || "—"}
                    </TableCell>
                    {canViewAccess && (
                      <TableCell className="text-xs text-muted-foreground">
                        {deriveEmployeeEmail(emp.full_name, companyProfile?.legal_name ?? "")}
                      </TableCell>
                    )}
                    {canViewAccess && (
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {deriveEmployeePassword(emp.full_name)}
                      </TableCell>
                    )}
                    <TableCell>
                      <Badge variant={emp.status === "activo" ? "success" : "secondary"}>
                        {emp.status === "activo" ? "Activo" : "Inactivo"}
                      </Badge>
                    </TableCell>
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
        prefillFromInterview={selectedInterview}
        onSaved={fetchEmployees}
        onCreated={async (emp) => {
          const interviewToLink = selectedInterview;
          setSelectedInterview(null);
          if (interviewToLink) {
            const { error: linkError } = await supabase
              .from("interviews")
              .update({ employee_id: emp.id })
              .eq("id", interviewToLink.id);
            if (linkError) {
              toast.error("No se pudo vincular la entrevista", { description: linkError.message });
            } else {
              toast.success("Entrevista vinculada al empleado");
            }
          }
          setContractPromptEmployee(emp);
        }}
      />

      <ImportFromInterviewDialog
        open={importInterviewOpen}
        onOpenChange={setImportInterviewOpen}
        onSelect={(interview) => {
          setSelectedInterview(interview);
          setEditingEmployee(null);
          setFormOpen(true);
          setImportInterviewOpen(false);
        }}
      />

      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Importar Empleados"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, documento, cargo, telefono, correo, fecha de ingreso, salario, eps, arl, pension, cesantias, bienestar, notas. El cargo debe existir previamente en Tablas maestras."
        templateHeaders={[
          "nombre",
          "documento",
          "cargo",
          "telefono",
          "correo",
          "fecha de ingreso",
          "salario",
          "eps",
          "arl",
          "pension",
          "cesantias",
          "bienestar",
          "notas",
        ]}
        templateFileName="plantilla-empleados"
        templateExampleRow={[
          "Juan Sebastián Gómez",
          "1023456789",
          "Auxiliar de Aseo",
          "3159876543",
          "juan.gomez@example.com",
          "2025-01-15",
          "1500000",
          "EPS Sanitas",
          "ARL Colmena",
          "Protección",
          "Porvenir",
          "Comfama",
          "",
        ]}
        onImport={handleImportRows}
        onImported={fetchEmployees}
      />

      <EmployeeContractFormDialog
        open={!!contractPromptEmployee}
        onOpenChange={(open) => !open && setContractPromptEmployee(null)}
        employee={contractPromptEmployee}
        defaultPositionTitle={
          contractPromptEmployee?.job_position_id
            ? jobPositionsMap.get(contractPromptEmployee.job_position_id)
            : undefined
        }
        onSaved={fetchEmployees}
      />

      <CreateEmployeeAccessDialog
        open={!!accessTarget}
        onOpenChange={(open) => !open && setAccessTarget(null)}
        employee={accessTarget}
        companyName={companyProfile?.legal_name ?? ""}
      />

      <AssignClientDialog
        open={!!assignTarget}
        onOpenChange={(open) => !open && setAssignTarget(null)}
        employee={assignTarget}
        clients={clients}
        createdBy={profile?.id ?? null}
        isRouteEmployee={
          !!assignTarget?.job_position_id && rutaPositionIds.has(assignTarget.job_position_id)
        }
        onAssigned={fetchEmployees}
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

      <AlertDialog open={!!inactivateTarget} onOpenChange={(open) => !open && setInactivateTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Inactivar empleado?</AlertDialogTitle>
            <AlertDialogDescription>
              Se inactivará a {inactivateTarget?.full_name}. Si tiene acceso al sistema, también se
              desactivará su usuario. Esta acción se puede revertir editando el empleado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleInactivate}
              disabled={inactivating}
            >
              {inactivating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Inactivar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Employees;
