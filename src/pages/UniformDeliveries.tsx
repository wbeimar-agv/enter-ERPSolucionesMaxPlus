import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import { SignDeliveryDialog } from "@/components/uniform/sign-delivery-dialog";
import { ManualDeliveryDialog } from "@/components/uniform/manual-delivery-dialog";
import { AssignInventoryItemDialog } from "@/components/uniform/assign-inventory-item-dialog";
import { InventoryPanel } from "@/components/uniform/inventory-panel";
import { generateDeliveryPdf } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_UNIFORMS,
  DELIVERY_STATUS_LABELS,
  UNIFORM_PERIODS,
  type Area,
  type Employee,
  type JobPosition,
  type UniformDelivery,
  type UniformIssueType,
} from "@/lib/types";
import { can, roleAllows } from "@/lib/access";
import { copyToClipboard } from "@/lib/utils";
import { Loader2, PenLine, Shirt, Sparkles, Download, Trash2, Plus, Search, Link2, PackagePlus } from "lucide-react";

const currentYear = new Date().getFullYear();
const NONE = "none";
const PROGRAMADAS = "programadas";

const UniformDeliveries = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [deliveries, setDeliveries] = useState<UniformDelivery[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [issueTypes, setIssueTypes] = useState<UniformIssueType[]>([]);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [areaFilter, setAreaFilter] = useState<string>("");
  const [jobPositionFilter, setJobPositionFilter] = useState<string>("");
  const [issueTypeFilter, setIssueTypeFilter] = useState<string>("all");
  const [signTarget, setSignTarget] = useState<UniformDelivery | null>(null);
  const [assignTarget, setAssignTarget] = useState<UniformDelivery | null>(null);
  const [manualOpen, setManualOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UniformDelivery | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = profile ? roleAllows(profile, CAN_MANAGE_UNIFORMS) && can(profile, "personal", "dotacion", "create") : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "personal", "dotacion", "delete") : false;
  const isEmployee = profile?.role === "empleado";

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  const issueTypesMap = useMemo(() => new Map(issueTypes.map((t) => [t.id, t.name])), [issueTypes]);

  const fetchData = async () => {
    setLoading(true);
    const [deliveriesRes, employeesRes, areasRes, positionsRes, issueTypesRes] = await Promise.all([
      supabase.from("uniform_deliveries").select("*").order("scheduled_date", { ascending: false }),
      supabase.from("employees").select("*").order("full_name"),
      supabase.from("areas").select("*").eq("status", "activo").order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
      supabase.from("uniform_issue_types").select("*").order("name"),
    ]);
    if (deliveriesRes.error) {
      toast.error("No se pudo cargar la dotación", { description: deliveriesRes.error.message });
    } else {
      setDeliveries(deliveriesRes.data ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setAreas(areasRes.data ?? []);
    setJobPositions(positionsRes.data ?? []);
    setIssueTypes(issueTypesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return deliveries.filter((d) => {
      if (statusFilter !== "all" && d.status !== statusFilter) return false;
      if (issueTypeFilter === PROGRAMADAS && d.issue_type_id) return false;
      if (issueTypeFilter !== "all" && issueTypeFilter !== PROGRAMADAS && d.issue_type_id !== issueTypeFilter) return false;
      const emp = employeesMap.get(d.employee_id);
      if (!emp) return false;
      if (areaFilter && emp.area_id !== areaFilter) return false;
      if (jobPositionFilter && emp.job_position_id !== jobPositionFilter) return false;
      if (query) {
        const name = (emp.full_name ?? "").toLowerCase();
        const doc = (emp.document_id ?? "").toLowerCase();
        if (!name.includes(query) && !doc.includes(query)) return false;
      }
      return true;
    });
  }, [deliveries, statusFilter, issueTypeFilter, areaFilter, jobPositionFilter, searchQuery, employeesMap]);

  const handleGenerateSchedule = async () => {
    setGenerating(true);
    const activeEmployees = employees.filter((e) => e.status === "activo");
    const existingKeys = new Set(
      deliveries.map((d) => `${d.employee_id}__${d.period_label}`)
    );

    const rows = [];
    let skippedByHireDate = 0;
    for (const emp of activeEmployees) {
      for (const period of UNIFORM_PERIODS) {
        const periodLabel = `${period.label} ${currentYear}`;
        const key = `${emp.id}__${periodLabel}`;
        if (existingKeys.has(key)) continue;
        const scheduledDate = new Date(currentYear, period.startMonth, 5).toISOString().slice(0, 10);
        // No se programa dotación para periodos anteriores a la fecha de ingreso del
        // empleado: solo se generan las entregas futuras a partir de su ingreso.
        if (emp.hire_date && scheduledDate < emp.hire_date) {
          skippedByHireDate++;
          continue;
        }
        rows.push({
          employee_id: emp.id,
          period_label: periodLabel,
          scheduled_date: scheduledDate,
          items_description: "Uniforme completo y elementos de protección personal según especialidad",
          status: "pendiente" as const,
          created_by: profile?.id,
        });
      }
    }

    if (rows.length === 0) {
      toast.info(
        skippedByHireDate > 0
          ? "No hay nuevas entregas por programar: los periodos restantes son anteriores a la fecha de ingreso de cada empleado"
          : "La programación del año ya está generada para todos los empleados activos"
      );
      setGenerating(false);
      return;
    }

    const { error } = await supabase.from("uniform_deliveries").insert(rows);
    setGenerating(false);
    if (error) {
      toast.error("No se pudo generar la programación", { description: error.message });
      return;
    }
    toast.success(`Se programaron ${rows.length} entregas de dotación para ${currentYear}`, {
      description:
        skippedByHireDate > 0
          ? `Se omitieron ${skippedByHireDate} periodo(s) anteriores a la fecha de ingreso de algunos empleados.`
          : undefined,
    });
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("uniform_deliveries").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la entrega", { description: error.message });
    } else {
      toast.success("Entrega eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const handleShareLink = async (d: UniformDelivery) => {
    let token = d.public_token;
    if (!token) {
      token = crypto.randomUUID();
      const { error } = await supabase
        .from("uniform_deliveries")
        .update({ public_token: token })
        .eq("id", d.id);
      if (error) {
        toast.error("No se pudo generar el enlace", { description: error.message });
        return;
      }
    }
    const url = `${window.location.origin}/firma-dotacion/${token}`;
    const ok = await copyToClipboard(url);
    if (ok) toast.success("Enlace de firma copiado", { description: "Envíaselo al colaborador para que firme." });
    else toast.error("No se pudo copiar el enlace", { description: url });
    fetchData();
  };

  const filterBar = !isEmployee && (
    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-4">
      <div className="relative">
        <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por nombre o documento"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          className="pl-8"
        />
      </div>
      <Select value={areaFilter || NONE} onValueChange={(v) => setAreaFilter(v === NONE ? "" : v)}>
        <SelectTrigger>
          <SelectValue placeholder="Todas las áreas" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Todas las áreas</SelectItem>
          {areas.map((a) => (
            <SelectItem key={a.id} value={a.id}>
              {a.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={jobPositionFilter || NONE} onValueChange={(v) => setJobPositionFilter(v === NONE ? "" : v)}>
        <SelectTrigger>
          <SelectValue placeholder="Todos los cargos" />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={NONE}>Todos los cargos</SelectItem>
          {jobPositions.map((p) => (
            <SelectItem key={p.id} value={p.id}>
              {p.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Select value={issueTypeFilter} onValueChange={setIssueTypeFilter}>
        <SelectTrigger>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="all">Todas las novedades</SelectItem>
          <SelectItem value={PROGRAMADAS}>Programadas (sin novedad)</SelectItem>
          {issueTypes.map((t) => (
            <SelectItem key={t.id} value={t.id}>
              {t.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );

  const deliveriesTab = (
    <Card className="border-module-border">
      <CardHeader className="gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Entregas de dotación</CardTitle>
            <CardDescription>{filtered.length} de {deliveries.length} registradas</CardDescription>
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas</SelectItem>
              <SelectItem value="pendiente">Pendientes</SelectItem>
              <SelectItem value="entregada">Entregadas</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {filterBar}
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">
            No hay entregas de dotación para mostrar.
          </p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {!isEmployee && <TableHead>Empleado</TableHead>}
                <TableHead>Periodo</TableHead>
                <TableHead>Novedad</TableHead>
                <TableHead>Fecha programada</TableHead>
                <TableHead>Foto</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="w-48" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((d) => (
                <TableRow key={d.id}>
                  {!isEmployee && (
                    <TableCell className="font-medium">{employeesMap.get(d.employee_id)?.full_name ?? "—"}</TableCell>
                  )}
                  <TableCell>{d.period_label}</TableCell>
                  <TableCell>
                    {d.issue_type_id ? (
                      <Badge variant="secondary">{issueTypesMap.get(d.issue_type_id) ?? "Manual"}</Badge>
                    ) : (
                      <span className="text-xs text-muted-foreground">Programada</span>
                    )}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{d.scheduled_date}</TableCell>
                  <TableCell>
                    {d.photo_url ? (
                      <a href={d.photo_url} target="_blank" rel="noreferrer">
                        <img
                          src={d.photo_url}
                          alt="Foto de la entrega"
                          className="h-10 w-10 rounded-md border border-module-border object-cover"
                        />
                      </a>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1">
                      <Badge variant={d.status === "entregada" ? "success" : "warning"}>
                        {DELIVERY_STATUS_LABELS[d.status]}
                      </Badge>
                      {d.inventory_item_id && (
                        <span className="text-xs text-muted-foreground">
                          Ítem asignado x{d.quantity ?? 1}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {d.status === "pendiente" && canManage && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 border-module-border text-module hover:bg-module-soft"
                          title="Asignar ítem de inventario"
                          onClick={() => setAssignTarget(d)}
                        >
                          <PackagePlus className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {d.status === "pendiente" && (isEmployee || canManage) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-module-border text-module hover:bg-module-soft"
                          onClick={() => setSignTarget(d)}
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          Firmar recibido
                        </Button>
                      )}
                      {d.status === "pendiente" && canManage && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-module-border text-module hover:bg-module-soft"
                          onClick={() => handleShareLink(d)}
                        >
                          <Link2 className="h-3.5 w-3.5" />
                          Enviar enlace
                        </Button>
                      )}
                      {d.status === "entregada" && (
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => {
                            const employee = employeesMap.get(d.employee_id);
                            if (employee) generateDeliveryPdf(d, employee, companyProfile);
                          }}
                        >
                          <Download className="h-3.5 w-3.5" />
                          PDF
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(d)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <Shirt className="h-6 w-6 text-module" />
            {isEmployee ? "Mi dotación" : "Dotación"}
          </h1>
          <p className="text-sm text-muted-foreground">
            {isEmployee
              ? "Consulta y firma el recibido de tu dotación entregada cuatrimestralmente."
              : "Programación cuatrimestral (3 veces al año) de entrega de uniformes y elementos de protección, a partir de la fecha de ingreso de cada empleado."}
          </p>
        </div>
        {canManage && (
          <div className="flex gap-2">
            <Button variant="outline" className="border-module-border text-module hover:bg-module-soft" onClick={() => setManualOpen(true)}>
              <Plus className="h-4 w-4" />
              Nueva entrega manual
            </Button>
            <Button onClick={handleGenerateSchedule} disabled={generating} className="bg-module text-module-foreground hover:bg-module/90">
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              Generar programación del año
            </Button>
          </div>
        )}
      </div>

      {isEmployee ? (
        deliveriesTab
      ) : (
        <Tabs defaultValue="entregas">
          <TabsList>
            <TabsTrigger value="entregas">Entregas</TabsTrigger>
            <TabsTrigger value="inventario">Inventario</TabsTrigger>
          </TabsList>
          <TabsContent value="entregas" className="pt-4">
            {deliveriesTab}
          </TabsContent>
          <TabsContent value="inventario" className="pt-4">
            <Card className="border-module-border">
              <CardContent className="p-6">
                <InventoryPanel />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}

      <SignDeliveryDialog
        open={!!signTarget}
        onOpenChange={(open) => !open && setSignTarget(null)}
        delivery={signTarget}
        defaultName={
          isEmployee
            ? profile?.full_name ?? ""
            : employeesMap.get(signTarget?.employee_id ?? "")?.full_name ?? ""
        }
        onSigned={fetchData}
      />

      <ManualDeliveryDialog
        open={manualOpen}
        onOpenChange={setManualOpen}
        employees={employees}
        issueTypes={issueTypes}
        onSaved={fetchData}
      />

      <AssignInventoryItemDialog
        open={!!assignTarget}
        onOpenChange={(open) => !open && setAssignTarget(null)}
        delivery={assignTarget}
        onSaved={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar entrega de dotación?</AlertDialogTitle>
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

export default UniformDeliveries;
