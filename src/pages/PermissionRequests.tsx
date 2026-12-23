import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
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
import { PermissionRequestFormDialog } from "@/components/permissions/permission-request-form-dialog";
import { PermissionApprovalDialog } from "@/components/permissions/permission-approval-dialog";
import { generatePermissionRequestPdf, runPdfAction } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_REVIEW_PAYROLL,
  PERMISSION_REQUEST_STATUS_LABELS,
  type Employee,
  type JobPosition,
  type PermissionRequest,
  type PermissionRequestStatus,
  type PermissionType,
} from "@/lib/types";
import { Loader2, Plus, ClipboardSignature, FileDown, Trash2, Eye } from "lucide-react";

const statusVariant: Record<PermissionRequestStatus, "warning" | "success" | "destructive"> = {
  pendiente: "warning",
  aprobado: "success",
  rechazado: "destructive",
};

const PermissionRequests = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [requests, setRequests] = useState<PermissionRequest[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [permissionTypes, setPermissionTypes] = useState<PermissionType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("pendiente");
  const [formOpen, setFormOpen] = useState(false);
  const [approvalTarget, setApprovalTarget] = useState<PermissionRequest | null>(null);
  const [generatingPdfId, setGeneratingPdfId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PermissionRequest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canReview = profile ? roleAllows(profile, CAN_REVIEW_PAYROLL) && can(profile, "operacion", "permisos", "update") : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "operacion", "permisos", "delete") : false;
  const canCreate = can(profile, "operacion", "permisos", "create");
  const isEmployee = profile?.role === "empleado";

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const permissionTypesMap = useMemo(() => new Map(permissionTypes.map((t) => [t.id, t])), [permissionTypes]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);

  const fetchData = async () => {
    setLoading(true);
    const [requestsRes, employeesRes, typesRes, jobPositionsRes] = await Promise.all([
      supabase.from("permission_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("employees").select("*").eq("status", "activo").order("full_name"),
      supabase.from("permission_types").select("*").eq("status", "activo").order("name"),
      supabase.from("job_positions").select("*"),
    ]);
    if (requestsRes.error) {
      toast.error("No se pudieron cargar las solicitudes de permiso", { description: requestsRes.error.message });
    } else {
      setRequests(requestsRes.data ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setPermissionTypes(typesRes.data ?? []);
    setJobPositions(jobPositionsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = useMemo(
    () =>
      requests.filter(
        (r) =>
          (statusFilter === "all" || r.status === statusFilter) &&
          employeesMap.has(r.employee_id)
      ),
    [requests, statusFilter, employeesMap]
  );

  const handleDownloadPdf = async (request: PermissionRequest, preview = false) => {
    const employee = employeesMap.get(request.employee_id);
    const permissionType = permissionTypesMap.get(request.permission_type_id);
    if (!employee || !permissionType) return;
    setGeneratingPdfId(request.id);
    try {
      await runPdfAction(() => generatePermissionRequestPdf(
        request,
        employee,
        permissionType,
        request.approver_job_position_id ? jobPositionsMap.get(request.approver_job_position_id) ?? null : null,
        employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? null : null,
        companyProfile
      ), preview);
    } finally {
      setGeneratingPdfId(null);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("permission_requests").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la solicitud", { description: error.message });
    } else {
      toast.success("Solicitud de permiso eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <ClipboardSignature className="h-6 w-6" />
            {isEmployee ? "Mis permisos" : "Solicitudes de permiso"}
          </h1>
          <p className="text-sm text-muted-foreground">
            Radica y firma solicitudes de permiso, con aprobación y generación de PDF.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <InactiveEmployeesReportButton company={companyProfile} scopeLabel="permisos" />
          {canCreate && (
            <Button onClick={() => setFormOpen(true)}>
              <Plus className="h-4 w-4" />
              Nueva solicitud
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Solicitudes registradas</CardTitle>
              <CardDescription>
                {filtered.length} de {requests.filter((r) => employeesMap.has(r.employee_id)).length} registradas
              </CardDescription>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pendiente">Pendientes</SelectItem>
                <SelectItem value="aprobado">Aprobadas</SelectItem>
                <SelectItem value="rechazado">Rechazadas</SelectItem>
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
            <p className="py-12 text-center text-sm text-muted-foreground">No hay solicitudes para mostrar.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  {!isEmployee && <TableHead>Empleado</TableHead>}
                  <TableHead>Tipo de permiso</TableHead>
                  <TableHead>Periodo</TableHead>
                  <TableHead>Horas</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-48" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const type = permissionTypesMap.get(r.permission_type_id);
                  return (
                    <TableRow key={r.id}>
                      {!isEmployee && (
                        <TableCell>
                          {(() => {
                            const emp = employeesMap.get(r.employee_id);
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
                      <TableCell>{type?.name ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {r.start_date} {r.end_date ? `→ ${r.end_date}` : ""}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.hours_requested ?? "—"}</TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[r.status]}>{PERMISSION_REQUEST_STATUS_LABELS[r.status]}</Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          {r.status === "pendiente" && canReview && (
                            <Button size="sm" variant="outline" onClick={() => setApprovalTarget(r)}>
                              Revisar
                            </Button>
                          )}
                          {r.status !== "pendiente" && (
                            <div className="flex gap-1">
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleDownloadPdf(r)}
                                disabled={generatingPdfId === r.id}
                              >
                                {generatingPdfId === r.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <FileDown className="h-3.5 w-3.5" />
                                )}
                                PDF
                              </Button>
                              <Button
                                size="icon"
                                variant="ghost"
                                className="h-8 w-8"
                                onClick={() => handleDownloadPdf(r, true)}
                                disabled={generatingPdfId === r.id}
                                title="Ver PDF"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                          {canDelete && (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteTarget(r)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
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

      <PermissionRequestFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        employees={employees}
        permissionTypes={permissionTypes}
        fixedEmployeeId={isEmployee ? profile?.employee_id ?? undefined : undefined}
        defaultSignerName={isEmployee ? profile?.full_name : undefined}
        onSaved={fetchData}
      />

      <PermissionApprovalDialog
        open={!!approvalTarget}
        onOpenChange={(open) => !open && setApprovalTarget(null)}
        request={approvalTarget}
        permissionType={approvalTarget ? permissionTypesMap.get(approvalTarget.permission_type_id) ?? null : null}
        employeeName={approvalTarget ? employeesMap.get(approvalTarget.employee_id)?.full_name ?? "" : ""}
        jobPositions={jobPositions}
        onReviewed={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar solicitud de permiso?</AlertDialogTitle>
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

export default PermissionRequests;
