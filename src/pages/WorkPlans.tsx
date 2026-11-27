import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { WorkPlanEditorDialog } from "@/components/employees/work-plan-editor-dialog";
import { ClientScheduleMatrix } from "@/components/assignments/client-schedule-matrix";
import { EmployeeAvatar } from "@/components/employees/employee-avatar";
import { EmployeePresentationLetterDialog } from "@/components/employees/employee-presentation-letter-dialog";
import { generateWorkPlanPdf, runPdfAction } from "@/lib/pdf";
import { copyToClipboard } from "@/lib/utils";
import { Loader2, Search, ClipboardList, MoreVertical, Pencil, Printer, Trash2, List, Building2, Send, Link2, History as HistoryIcon, CheckCircle2, Clock, Download, FileUser, Eye } from "lucide-react";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_WORK_PLANS,
  type Area,
  type Assignment,
  type Client,
  type Employee,
  type JobPosition,
  type WorkPlan,
  type WorkPlanActivity,
  type WorkPlanVersion,
} from "@/lib/types";
import { roleAllows, can } from "@/lib/access";

const WorkPlans = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [positions, setPositions] = useState<JobPosition[]>([]);
  const [workPlans, setWorkPlans] = useState<WorkPlan[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [employeeClientIds, setEmployeeClientIds] = useState<Record<string, string>>({});
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [presentationEmployee, setPresentationEmployee] = useState<Employee | null>(null);
  const [versions, setVersions] = useState<WorkPlanVersion[]>([]);
  const [viewMode, setViewMode] = useState<"lista" | "calendario">("lista");
  const [matrixClientId, setMatrixClientId] = useState<string>("");
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editorEmployee, setEditorEmployee] = useState<Employee | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [printingId, setPrintingId] = useState<string | null>(null);
  const [publishingId, setPublishingId] = useState<string | null>(null);
  const [deletePlan, setDeletePlan] = useState<WorkPlan | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [historyPlan, setHistoryPlan] = useState<{ employee: Employee; plan: WorkPlan } | null>(null);
  const [shareLink, setShareLink] = useState<{ who: "client" | "employee"; url: string } | null>(null);

  const canManage = profile ? roleAllows(profile, CAN_MANAGE_WORK_PLANS) && can(profile, "operacion", "plan_trabajo", "create") : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "operacion", "plan_trabajo", "delete") : false;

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
    const [employeesRes, positionsRes, workPlansRes, clientsRes, assignRes, versionsRes, areasRes] = await Promise.all([
      supabase.from("employees").select("*").eq("status", "activo").eq("is_special", isSpecial).order("full_name"),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("work_plans").select("*"),
      supabase.from("clients").select("*").eq("status", "activo").eq("is_special", isSpecial).order("name"),
      supabase.from("assignments").select("*").eq("status", "activa").order("created_at", { ascending: false }),
      supabase.from("work_plan_versions").select("*").order("version_number", { ascending: false }),
      supabase.from("areas").select("*").order("name"),
    ]);
    if (employeesRes.error) {
      toast.error("No se pudieron cargar los empleados", { description: employeesRes.error.message });
    }
    setEmployees(employeesRes.data ?? []);
    setPositions(positionsRes.data ?? []);
    setWorkPlans(workPlansRes.data ?? []);
    setClients(clientsRes.data ?? []);
    setAssignments(assignRes.data ?? []);
    setVersions(versionsRes.data ?? []);
    setAreas(areasRes.data ?? []);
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

  /** Versiones publicadas por plan, ordenadas desc (la primera es la más reciente). */
  const versionsByWorkPlan = useMemo(() => {
    const m = new Map<string, WorkPlanVersion[]>();
    for (const v of versions) {
      const list = m.get(v.work_plan_id) ?? [];
      list.push(v);
      m.set(v.work_plan_id, list);
    }
    return m;
  }, [versions]);

  const versionStatusInfo = (v?: WorkPlanVersion): { label: string; variant: "secondary" | "warning" | "success" | "destructive" } => {
    if (!v) return { label: "Sin publicar", variant: "secondary" };
    switch (v.status) {
      case "completada": return { label: "Firmado", variant: "success" };
      case "firmada_cliente": return { label: "Firmó cliente", variant: "warning" };
      case "firmada_empleado": return { label: "Firmó empleado", variant: "warning" };
      default: return { label: "Pendiente firma", variant: "warning" };
    }
  };

  const handleCopyLink = async (v: WorkPlanVersion, who: "client" | "employee") => {
    const token = who === "client" ? v.client_token : v.employee_token;
    if (!token) {
      toast.error("Esta versión no tiene enlace de firma");
      return;
    }
    const url = `${window.location.origin}/#/firma-plan-${who}/${token}`;
    // Abre un diálogo con el enlace visible (copia fiable + respaldo manual).
    setShareLink({ who, url });
    const ok = await copyToClipboard(url);
    if (ok) toast.success(`Enlace para el ${who === "client" ? "cliente" : "empleado"} copiado`);
    else toast.error("No se pudo copiar automáticamente", { description: "Cópialo desde el cuadro del diálogo." });
  };

  const copyShareLink = async () => {
    if (!shareLink) return;
    const ok = await copyToClipboard(shareLink.url);
    if (ok) toast.success("Enlace copiado");
    else toast.error("No se pudo copiar", { description: "Selecciona el texto del cuadro y cópialo manualmente." });
  };

  /** Publica el plan para firma: arma el documento con instrucciones, lo sube y crea una versión. */
  const handlePublish = async (employee: Employee, plan: WorkPlan) => {
    setPublishingId(employee.id);
    try {
      const [{ data: planActivities }, { data: activitiesData }] = await Promise.all([
        supabase.from("work_plan_activities").select("*").eq("work_plan_id", plan.id),
        supabase.from("activities").select("id, name, description, instructions_pdf_url"),
      ]);
      const rows = (planActivities ?? []) as WorkPlanActivity[];
      const actMap = new Map<string, { name: string; description: string | null; pdf: string | null }>(
        (activitiesData ?? []).map((a) => [a.id, { name: a.name, description: a.description, pdf: a.instructions_pdf_url ?? null }])
      );
      const lines = rows.map((r) => {
        const a = actMap.get(r.activity_id);
        return {
          activityName: a?.name ?? "Actividad",
          daysOfWeek: r.days_of_week ?? [],
          startTime: r.start_time ?? null,
          endTime: r.end_time ?? null,
          instructions: a?.description ?? null,
          instructionsPdfUrl: a?.pdf ?? null,
        };
      });
      const instructionsText = lines
        .filter((l) => l.instructions && l.instructions.trim())
        .map((l) => `${l.activityName}:\n${l.instructions!.trim()}`)
        .join("\n\n");
      const activitiesSnapshot = lines.map((l) => ({
        activityName: l.activityName,
        daysOfWeek: l.daysOfWeek,
        startTime: l.startTime,
        endTime: l.endTime,
        instructions: l.instructions,
      }));
      const snapshotSig = JSON.stringify({ r: plan.recommendations ?? null, a: activitiesSnapshot });

      const existing = (versionsByWorkPlan.get(plan.id) ?? []).sort((a, b) => b.version_number - a.version_number);
      const latest = existing[0];
      const latestSig = latest ? JSON.stringify({ r: latest.recommendations ?? null, a: latest.activities_snapshot }) : null;
      if (latest && snapshotSig === latestSig) {
        toast.info("El plan no ha cambiado desde la última versión publicada", {
          description: "Se conservan los enlaces de firma existentes.",
        });
        setPublishingId(null);
        return;
      }

      const clientId = plan.client_id ?? employeeClientIds[employee.id] ?? null;
      let client: Client | null = null;
      if (clientId) {
        const { data: c } = await supabase.from("clients").select("*").eq("id", clientId).maybeSingle();
        client = (c as Client | null) ?? null;
      }
      const jobPositionName = employee.job_position_id ? positionsMap.get(employee.job_position_id) ?? null : null;

      const versionNumber = (latest?.version_number ?? 0) + 1;
      const clientToken = crypto.randomUUID();
      const employeeToken = crypto.randomUUID();

      const doc = (await generateWorkPlanPdf(
        employee,
        jobPositionName,
        plan.recommendations ?? null,
        lines,
        companyProfile,
        client ? { name: client.name, contact_name: client.contact_name, contact_phone: client.contact_phone ?? client.contact_mobile, address: client.address } : null,
        true
      )) as unknown as { output: (type: string) => Blob };
      const blob = doc.output("blob");
      const filePath = `work-plans/${employee.id}-v${versionNumber}-${Date.now()}.pdf`;
      const { error: upErr } = await supabase.storage
        .from("employee-documents")
        .upload(filePath, blob, { contentType: "application/pdf", upsert: true });
      if (upErr) throw new Error(upErr.message);
      const { data: pub } = supabase.storage.from("employee-documents").getPublicUrl(filePath);
      const documentUrl = pub.publicUrl;

      const meta = {
        employee: { name: employee.full_name, document: employee.document_id, phone: employee.phone ?? null, photo_url: employee.photo_url ?? null },
        client: client ? { name: client.name, contact_name: client.contact_name ?? null, contact_phone: client.contact_phone ?? client.contact_mobile ?? null } : null,
        jobPosition: jobPositionName,
      };

      // Guarda el documento del plan en los documentos del empleado (mismo PDF referenciado por la versión).
      const { data: empDoc, error: docErr } = await supabase
        .from("employee_documents")
        .insert({
          employee_id: employee.id,
          name: `Plan de trabajo v${versionNumber} - ${employee.full_name}`,
          file_url: documentUrl,
          content_type: "application/pdf",
        })
        .select("id")
        .single();
      if (docErr) throw new Error(docErr.message);

      const { error: insErr } = await supabase.from("work_plan_versions").insert({
        work_plan_id: plan.id,
        employee_id: employee.id,
        client_id: clientId,
        version_number: versionNumber,
        recommendations: plan.recommendations ?? null,
        activities_snapshot: activitiesSnapshot,
        instructions_text: instructionsText || null,
        document_url: documentUrl,
        client_token: clientToken,
        employee_token: employeeToken,
        status: "pendiente",
        snapshot_meta: meta,
        employee_document_id: empDoc.id,
      });
      if (insErr) throw new Error(insErr.message);

      toast.success(`Plan publicado para firma (versión ${versionNumber})`, {
        description: "Copia los enlaces para enviarlos al cliente y al empleado.",
      });
      load();
    } catch (err) {
      toast.error("No se pudo publicar el plan para firma", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setPublishingId(null);
    }
  };

  const openEditor = (employee: Employee) => {
    setEditorEmployee(employee);
    setEditorOpen(true);
  };

  const handlePrint = async (employee: Employee, plan: WorkPlan, preview = false) => {
    setPrintingId(employee.id);
    try {
      const { data: planActivities, error } = await supabase
        .from("work_plan_activities")
        .select("*")
        .eq("work_plan_id", plan.id);
      if (error) throw error;
      const rows = (planActivities ?? []) as WorkPlanActivity[];

      let infoById = new Map<string, { name: string; pdf: string | null }>();
      if (rows.length > 0) {
        const activityIds = Array.from(new Set(rows.map((r) => r.activity_id)));
        const { data: activitiesData } = await supabase
          .from("activities")
          .select("id, name, instructions_pdf_url")
          .in("id", activityIds);
        infoById = new Map((activitiesData ?? []).map((a) => [a.id, { name: a.name, pdf: a.instructions_pdf_url ?? null }]));
      }

      const lines = rows.map((r) => {
        const a = infoById.get(r.activity_id);
        return {
          activityName: a?.name ?? "Actividad",
          daysOfWeek: r.days_of_week ?? [],
          startTime: r.start_time ?? null,
          endTime: r.end_time ?? null,
          instructionsPdfUrl: a?.pdf ?? null,
        };
      });

      const jobPositionName = employee.job_position_id
        ? positionsMap.get(employee.job_position_id) ?? null
        : null;
      await runPdfAction(
        () => generateWorkPlanPdf(
          employee,
          jobPositionName,
          plan.recommendations ?? null,
          lines,
          companyProfile
        ),
        preview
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
                  {canManage && <TableHead className="w-10" />}
                  <TableHead>Empleado</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Plan de trabajo</TableHead>
                  <TableHead>Estado firma</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredEmployees.map((employee) => {
                  const plan = workPlansByEmployee.get(employee.id);
                  const planVersions = plan ? (versionsByWorkPlan.get(plan.id) ?? []) : [];
                  const latestVersion = planVersions[0];
                  const statusInfo = versionStatusInfo(latestVersion);
                  return (
                    <TableRow key={employee.id}>
                      {canManage && (
                        <TableCell>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                disabled={printingId === employee.id || publishingId === employee.id}
                              >
                                {printingId === employee.id || publishingId === employee.id ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  <MoreVertical className="h-4 w-4" />
                                )}
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="start">
                              <DropdownMenuItem onClick={() => openEditor(employee)}>
                                {plan ? <Pencil className="h-4 w-4" /> : <ClipboardList className="h-4 w-4" />}
                                {plan ? "Editar plan" : "Crear plan"}
                              </DropdownMenuItem>
                              <DropdownMenuItem onClick={() => setPresentationEmployee(employee)}>
                                <FileUser className="h-4 w-4" />
                                Carta de presentación
                              </DropdownMenuItem>
                              {plan && (
                                <DropdownMenuItem
                                  disabled={printingId === employee.id || publishingId === employee.id}
                                  onClick={() => handlePublish(employee, plan)}
                                >
                                  <Send className="h-4 w-4" />
                                  Publicar para firma
                                </DropdownMenuItem>
                              )}
                              {plan && (
                                <DropdownMenuItem
                                  disabled={printingId === employee.id}
                                  onClick={() => handlePrint(employee, plan)}
                                >
                                  <Printer className="h-4 w-4" />
                                  Imprimir PDF
                                </DropdownMenuItem>
                              )}
                              {plan && (
                                <DropdownMenuItem
                                  disabled={printingId === employee.id}
                                  onClick={() => handlePrint(employee, plan, true)}
                                >
                                  <Eye className="h-4 w-4" />
                                  Ver PDF
                                </DropdownMenuItem>
                              )}
                              {latestVersion && (
                                <>
                                  <DropdownMenuItem onClick={() => handleCopyLink(latestVersion, "client")}>
                                    <Link2 className="h-4 w-4" />
                                    Enlace cliente
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleCopyLink(latestVersion, "employee")}>
                                    <Link2 className="h-4 w-4" />
                                    Enlace empleado
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => setHistoryPlan({ employee, plan })}>
                                    <HistoryIcon className="h-4 w-4" />
                                    Historial de versiones
                                  </DropdownMenuItem>
                                </>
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
                      <TableCell>
                        <EmployeeAvatar
                          name={employee.full_name}
                          photoUrl={employee.photo_url}
                          subtitle={employee.document_id}
                        />
                      </TableCell>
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
                      <TableCell>
                        <Badge variant={statusInfo.variant}>
                          {latestVersion ? (
                            <span className="flex items-center gap-1">
                              {statusInfo.variant === "success" ? <CheckCircle2 className="h-3 w-3" /> : <Clock className="h-3 w-3" />}
                              {statusInfo.label}
                            </span>
                          ) : statusInfo.label}
                        </Badge>
                      </TableCell>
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

      {presentationEmployee && (
        <EmployeePresentationLetterDialog
          open
          onOpenChange={(open) => { if (!open) setPresentationEmployee(null); }}
          employee={presentationEmployee}
          assignments={assignments.filter((a) => a.employee_id === presentationEmployee.id)}
          clients={clients}
          jobPositions={positions}
          areas={areas}
          company={companyProfile}
        />
      )}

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

      <Dialog open={!!historyPlan} onOpenChange={(open) => !open && setHistoryPlan(null)}>
        <DialogContent className="max-h-[85vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <HistoryIcon className="h-4 w-4 text-primary" />
              Historial de planes de trabajo
            </DialogTitle>
            <DialogDescription>
              {historyPlan?.employee.full_name} — versiones publicadas para firma, ordenadas de la más reciente a la más antigua.
            </DialogDescription>
          </DialogHeader>
          {(() => {
            if (!historyPlan) return null;
            const list = (versionsByWorkPlan.get(historyPlan.plan.id) ?? []).slice().sort((a, b) => b.version_number - a.version_number);
            if (list.length === 0) {
              return <p className="py-8 text-center text-sm text-muted-foreground">Aún no se han publicado versiones de este plan.</p>;
            }
            return (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Versión</TableHead>
                    <TableHead>Publicada</TableHead>
                    <TableHead>Estado</TableHead>
                    <TableHead className="text-right">Documento</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {list.map((v) => {
                    const info = versionStatusInfo(v);
                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-medium">v{v.version_number}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(v.published_at).toLocaleDateString("es-CO")}
                        </TableCell>
                        <TableCell><Badge variant={info.variant}>{info.label}</Badge></TableCell>
                        <TableCell className="text-right">
                          {v.document_url ? (
                            <a href={v.document_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                              <Download className="h-3.5 w-3.5" /> PDF
                            </a>
                          ) : "—"}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            );
          })()}
        </DialogContent>
      </Dialog>

      <Dialog open={!!shareLink} onOpenChange={(open) => !open && setShareLink(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Enlace de firma — {shareLink?.who === "client" ? "Cliente" : "Empleado"}</DialogTitle>
            <DialogDescription>
              Envía este enlace por correo o WhatsApp. Quien lo reciba podrá firmar y tomar/subir su foto sin iniciar sesión.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <Input readOnly value={shareLink?.url ?? ""} onFocus={(e) => e.currentTarget.select()} className="text-sm" />
            <div className="flex justify-end gap-2">
              <Button variant="outline" onClick={() => setShareLink(null)}>Cerrar</Button>
              <Button onClick={copyShareLink} className="bg-primary text-primary-foreground hover:bg-primary/90">
                <Link2 className="h-4 w-4" />
                Copiar enlace
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default WorkPlans;
