import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmployeeAvatar } from "@/components/employees/employee-avatar";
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
import { PayrollEventFormDialog } from "@/components/payroll/payroll-event-form-dialog";
import { generatePayrollPdf, runPdfAction } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_REVIEW_PAYROLL,
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  type Employee,
  type PayrollEvent,
  type PayrollEventStatus,
  type PayrollEventTypeCatalog,
} from "@/lib/types";
import { Loader2, Plus, Check, X, Download, FileDown, Trash2, Paperclip, Eye } from "lucide-react";

const statusVariant: Record<PayrollEventStatus, "warning" | "success" | "destructive"> = {
  pendiente: "warning",
  aprobada: "success",
  rechazada: "destructive",
};

const Payroll = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const [events, setEvents] = useState<PayrollEvent[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [eventTypes, setEventTypes] = useState<PayrollEventTypeCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("pendiente");
  const [formOpen, setFormOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PayrollEvent | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canReview = profile ? CAN_REVIEW_PAYROLL.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const isEmployee = profile?.role === "empleado";

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const eventTypeMap = useMemo(
    () => new Map(eventTypes.map((t) => [t.id, t.name])),
    [eventTypes]
  );
  const resolveEventLabel = (e: PayrollEvent) =>
    (e.event_type_id && eventTypeMap.get(e.event_type_id)) ||
    (e.type ? PAYROLL_TYPE_LABELS[e.type] : "Novedad");

  const fetchData = async () => {
    setLoading(true);
    const [eventsRes, employeesRes, eventTypesRes] = await Promise.all([
      supabase.from("payroll_events").select("*").order("created_at", { ascending: false }),
      supabase.from("employees").select("*").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
      supabase.from("payroll_event_types").select("*").order("name"),
    ]);
    if (eventsRes.error) {
      toast.error("No se pudieron cargar las novedades", { description: eventsRes.error.message });
    } else {
      setEvents(eventsRes.data ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setEventTypes(eventTypesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = useMemo(
    () =>
      events.filter(
        (e) =>
          (statusFilter === "all" || e.status === statusFilter) &&
          employeesMap.has(e.employee_id)
      ),
    [events, statusFilter, employeesMap]
  );

  const handleReview = async (event: PayrollEvent, status: "aprobada" | "rechazada") => {
    const { error } = await supabase
      .from("payroll_events")
      .update({ status, reviewed_by: profile?.id, reviewed_at: new Date().toISOString() })
      .eq("id", event.id);
    if (error) {
      toast.error("No se pudo actualizar la novedad", { description: error.message });
    } else {
      toast.success(status === "aprobada" ? "Novedad aprobada" : "Novedad rechazada");
      fetchData();
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("payroll_events").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la novedad", { description: error.message });
    } else {
      toast.success("Novedad eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const exportCsv = () => {
    const header = ["Empleado", "Tipo", "Fecha inicio", "Fecha fin", "Horas", "Estado", "Descripción"];
    const rows = filtered.map((e) => [
      employeesMap.get(e.employee_id)?.full_name ?? "",
      resolveEventLabel(e),
      e.start_date,
      e.end_date ?? "",
      e.hours != null ? String(e.hours) : "",
      PAYROLL_STATUS_LABELS[e.status],
      (e.description ?? "").replace(/\n/g, " "),
    ]);
    const csv = [header, ...rows]
      .map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(","))
      .join("\n");
    const blob = new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `novedades-nomina-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">
            {isEmployee ? "Mis novedades" : "Novedades"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEmployee
              ? "Registra tus ausencias, incapacidades, permisos y vacaciones."
              : "Ausentismos, incapacidades, permisos, vacaciones, tardanzas y horas extra."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <InactiveEmployeesReportButton company={companyProfile} scopeLabel="novedades" />
          {canReview && (
            <>
              <Button variant="outline" onClick={exportCsv}>
                <Download className="h-4 w-4" />
                Exportar CSV
              </Button>
              <Button variant="outline" onClick={() => generatePayrollPdf(filtered, employeesMap, companyProfile)}>
                <FileDown className="h-4 w-4" />
                Descargar PDF
              </Button>
              <Button variant="outline" onClick={() => runPdfAction(() => generatePayrollPdf(filtered, employeesMap, companyProfile), true)}>
                <Eye className="h-4 w-4" />
                Ver
              </Button>
            </>
          )}
          <Button
            onClick={() => {
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            Registrar novedad
          </Button>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Novedades registradas</CardTitle>
              <CardDescription>{filtered.length} de {events.length} registradas</CardDescription>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pendiente">Pendientes</SelectItem>
                <SelectItem value="aprobada">Aprobadas</SelectItem>
                <SelectItem value="rechazada">Rechazadas</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No hay novedades para mostrar.
            </p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {!isEmployee && <TableHead>Empleado</TableHead>}
                  <TableHead>Tipo</TableHead>
                  <TableHead>Periodo</TableHead>
                  <TableHead>Horas</TableHead>
                  <TableHead>Soporte</TableHead>
                  <TableHead>Estado</TableHead>
                  {(canReview || canDelete) && <TableHead className="w-32" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((e) => (
                  <TableRow key={e.id}>
                    {!isEmployee && (
                      <TableCell>
                        {(() => {
                          const emp = employeesMap.get(e.employee_id);
                          return (
                            <EmployeeAvatar
                              name={emp?.full_name ?? "—"}
                              photoUrl={emp?.photo_url}
                              subtitle={emp?.document_id}
                            />
                          );
                        })()}
                      </TableCell>
                    )}
                    <TableCell>{resolveEventLabel(e)}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {e.start_date} {e.end_date ? `→ ${e.end_date}` : ""}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{e.hours ?? "—"}</TableCell>
                    <TableCell>
                      {e.support_url ? (
                        <a
                          href={e.support_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-sm text-primary hover:underline"
                          title={e.support_file_name ?? "Ver soporte"}
                        >
                          <Paperclip className="h-4 w-4" />
                          Ver
                        </a>
                      ) : (
                        <span className="text-sm text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant={statusVariant[e.status]}>{PAYROLL_STATUS_LABELS[e.status]}</Badge>
                    </TableCell>
                    {(canReview || canDelete) && (
                      <TableCell>
                        <div className="flex gap-1">
                          {canReview && e.status === "pendiente" && (
                            <>
                              <Button
                                size="icon"
                                variant="outline"
                                className="h-8 w-8 text-success hover:text-success"
                                onClick={() => handleReview(e, "aprobada")}
                              >
                                <Check className="h-4 w-4" />
                              </Button>
                              <Button
                                size="icon"
                                variant="outline"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                onClick={() => handleReview(e, "rechazada")}
                              >
                                <X className="h-4 w-4" />
                              </Button>
                            </>
                          )}
                          {canDelete && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(e)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <PayrollEventFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        employees={employees}
        fixedEmployeeId={isEmployee ? profile?.employee_id ?? undefined : undefined}
        onSaved={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar novedad?</AlertDialogTitle>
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

export default Payroll;
