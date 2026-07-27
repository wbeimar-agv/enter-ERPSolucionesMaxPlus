import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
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
import { AssignmentFormDialog } from "@/components/assignments/assignment-form-dialog";
import { MonthCalendar } from "@/components/assignments/month-calendar";
import { ClientScheduleMatrix } from "@/components/assignments/client-schedule-matrix";
import { generateAssignmentsPdf } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_ASSIGNMENTS,
  DAYS_OF_WEEK,
  SPECIALTY_LABELS,
  type Assignment,
  type Client,
  type ClientSite,
  type Employee,
  type PayrollEvent,
} from "@/lib/types";
import { Loader2, MoreVertical, Plus, Pencil, List, CalendarDays, Download, Trash2, Building2 } from "lucide-react";

const dayLabel = (value: string) => DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;

const Assignments = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [sites, setSites] = useState<ClientSite[]>([]);
  const [payrollEvents, setPayrollEvents] = useState<PayrollEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("activa");
  const [formOpen, setFormOpen] = useState(false);
  const [editingAssignment, setEditingAssignment] = useState<Assignment | null>(null);
  const [view, setView] = useState<"list" | "calendar" | "client">("list");
  const [deleteTarget, setDeleteTarget] = useState<Assignment | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [matrixClientId, setMatrixClientId] = useState<string>("");

  const canManage = profile ? CAN_MANAGE_ASSIGNMENTS.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const isEmployee = profile?.role === "empleado";

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const sitesMap = useMemo(() => new Map(sites.map((s) => [s.id, s])), [sites]);
  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const fetchData = async () => {
    setLoading(true);
    const [assignmentsRes, employeesRes, clientsRes, sitesRes, payrollRes] = await Promise.all([
      supabase.from("assignments").select("*").order("start_date", { ascending: false }),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("clients").select("*").order("name"),
      supabase.from("client_sites").select("*").order("name"),
      supabase.from("payroll_events").select("*").eq("status", "aprobada"),
    ]);
    if (assignmentsRes.error) {
      toast.error("No se pudo cargar la programación", { description: assignmentsRes.error.message });
    } else {
      setAssignments(assignmentsRes.data ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setClients(clientsRes.data ?? []);
    setSites(sitesRes.data ?? []);
    setPayrollEvents(payrollRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();

    // El calendario debe reflejar de inmediato cualquier novedad aprobada o cambio de
    // asignación, sin que el usuario tenga que recargar la página.
    const channel = supabase
      .channel("assignments-calendar-sync")
      .on("postgres_changes", { event: "*", schema: "public", table: "payroll_events" }, fetchData)
      .on("postgres_changes", { event: "*", schema: "public", table: "assignments" }, fetchData)
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const filtered = useMemo(
    () => assignments.filter((a) => statusFilter === "all" || a.status === statusFilter),
    [assignments, statusFilter]
  );

  const clientMatrixAssignments = useMemo(
    () => assignments.filter((a) => a.client_id === matrixClientId && a.status === "activa"),
    [assignments, matrixClientId]
  );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("assignments").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la asignación", { description: error.message });
    } else {
      toast.success("Asignación eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">
            {isEmployee ? "Mi programación" : "Programación y asignación"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEmployee
              ? "Consulta el cliente, sede y horario donde estás asignado."
              : "Asigna empleados a clientes y sedes, con su horario de servicio."}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="flex rounded-md border border-module-border p-0.5">
            <Button
              size="sm"
              variant={view === "list" ? "default" : "ghost"}
              className={view === "list" ? "bg-module text-module-foreground hover:bg-module/90" : ""}
              onClick={() => setView("list")}
            >
              <List className="h-4 w-4" />
              Lista
            </Button>
            <Button
              size="sm"
              variant={view === "calendar" ? "default" : "ghost"}
              className={view === "calendar" ? "bg-module text-module-foreground hover:bg-module/90" : ""}
              onClick={() => setView("calendar")}
            >
              <CalendarDays className="h-4 w-4" />
              Calendario
            </Button>
            {!isEmployee && (
              <Button
                size="sm"
                variant={view === "client" ? "default" : "ghost"}
                className={view === "client" ? "bg-module text-module-foreground hover:bg-module/90" : ""}
                onClick={() => {
                  setView("client");
                  if (!matrixClientId && clients.length > 0) setMatrixClientId(clients[0].id);
                }}
              >
                <Building2 className="h-4 w-4" />
                Por cliente
              </Button>
            )}
          </div>
          {canManage && (
            <Button
              onClick={() => {
                setEditingAssignment(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Nueva asignación
            </Button>
          )}
        </div>
      </div>

      {view === "calendar" ? (
        <Card className="border-module-border">
          <CardContent className="p-6">
            <MonthCalendar
              assignments={assignments}
              payrollEvents={payrollEvents}
              employees={employees}
              clients={clients}
            />
          </CardContent>
        </Card>
      ) : view === "client" ? (
        <Card className="border-module-border">
          <CardContent className="space-y-4 p-6">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle className="text-base">Programación por cliente</CardTitle>
                <CardDescription>Matriz semanal de las asignaciones del cliente seleccionado.</CardDescription>
              </div>
              <Select value={matrixClientId} onValueChange={setMatrixClientId}>
                <SelectTrigger className="w-full sm:w-64">
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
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
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Asignaciones</CardTitle>
              <CardDescription>{filtered.length} de {assignments.length} registradas</CardDescription>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => generateAssignmentsPdf(filtered, employeesMap, clientsMap, companyProfile)}
              >
                <Download className="h-4 w-4" />
                Descargar PDF
              </Button>
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full sm:w-48">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Todas</SelectItem>
                  <SelectItem value="activa">Activas</SelectItem>
                  <SelectItem value="finalizada">Finalizadas</SelectItem>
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
              No hay asignaciones para mostrar.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {!isEmployee && <TableHead>Empleado</TableHead>}
                  <TableHead>Cliente / Sede</TableHead>
                  <TableHead>Servicio</TableHead>
                  <TableHead>Horario</TableHead>
                  <TableHead>Días</TableHead>
                  <TableHead>Vigencia</TableHead>
                  <TableHead>Estado</TableHead>
                  {canManage && <TableHead className="w-10" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((a) => {
                  const client = clientsMap.get(a.client_id);
                  const site = a.site_id ? sitesMap.get(a.site_id) : null;
                  const employee = employeesMap.get(a.employee_id);
                  return (
                    <TableRow key={a.id}>
                      {!isEmployee && (
                        <TableCell className="font-medium">{employee?.full_name ?? "—"}</TableCell>
                      )}
                      <TableCell>
                        <div className="font-medium">{client?.name ?? "—"}</div>
                        {site && <div className="text-xs text-muted-foreground">{site.name}</div>}
                      </TableCell>
                      <TableCell>{SPECIALTY_LABELS[a.service_type]}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {a.shift_start_time && a.shift_end_time
                          ? `${a.shift_start_time.slice(0, 5)} - ${a.shift_end_time.slice(0, 5)}`
                          : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {a.days_of_week.length ? a.days_of_week.map(dayLabel).join(", ") : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {a.start_date} {a.end_date ? `→ ${a.end_date}` : "→ indefinido"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.status === "activa" ? "success" : "secondary"}>
                          {a.status === "activa" ? "Activa" : "Finalizada"}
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
                          <DropdownMenuItem
                            onClick={() => {
                              setEditingAssignment(a);
                              setFormOpen(true);
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                            Editar
                          </DropdownMenuItem>
                          {canDelete && (
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTarget(a)}
                            >
                              <Trash2 className="h-4 w-4" />
                              Eliminar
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

      <AssignmentFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        assignment={editingAssignment}
        employees={employees}
        clients={clients}
        sites={sites}
        onSaved={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar asignación?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Assignments;
