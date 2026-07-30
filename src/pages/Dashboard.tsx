import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReminderCard, type ReminderBlock } from "@/components/dashboard/reminder-card";
import {
  Users,
  Building2,
  CalendarClock,
  ClipboardList,
  Loader2,
  HeartHandshake,
  AlertTriangle,
  Clock,
  FileSpreadsheet,
  Shirt,
  ScrollText,
  ClipboardSignature,
  ShieldAlert,
  NotebookPen,
} from "lucide-react";
import {
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  SPECIALTY_LABELS,
  type PayrollEvent,
  type Assignment,
  type Client,
  type ClientLoyaltyPlan,
  type ClientContract,
  type Quote,
  type InventoryItem,
  type Memo,
  type PermissionRequest,
  type EmployeeContract,
  type LogbookEntry,
} from "@/lib/types";

interface Stats {
  activeEmployees: number;
  activeClients: number;
  activeAssignments: number;
  pendingPayroll: number;
}

const Dashboard = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const isEmployee = profile?.role === "empleado";
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState<Stats>({
    activeEmployees: 0,
    activeClients: 0,
    activeAssignments: 0,
    pendingPayroll: 0,
  });
  const [myAssignments, setMyAssignments] = useState<Assignment[]>([]);
  const [myEvents, setMyEvents] = useState<PayrollEvent[]>([]);
  const [clientsMap, setClientsMap] = useState<Map<string, Client>>(new Map());
  const [loyaltyPlans, setLoyaltyPlans] = useState<ClientLoyaltyPlan[]>([]);
  const [loyaltyClientsMap, setLoyaltyClientsMap] = useState<Map<string, string>>(new Map());
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [pendingPayrollEvents, setPendingPayrollEvents] = useState<PayrollEvent[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [lowStockItems, setLowStockItems] = useState<InventoryItem[]>([]);
  const [pendingMemos, setPendingMemos] = useState<Memo[]>([]);
  const [permissionRequests, setPermissionRequests] = useState<PermissionRequest[]>([]);
  const [probationContracts, setProbationContracts] = useState<EmployeeContract[]>([]);
  const [logbookEntries, setLogbookEntries] = useState<LogbookEntry[]>([]);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      if (isEmployee && profile?.employee_id) {
        const [assignmentsRes, eventsRes, clientsRes] = await Promise.all([
          supabase
            .from("assignments")
            .select("*")
            .eq("employee_id", profile.employee_id)
            .eq("status", "activa"),
          supabase
            .from("payroll_events")
            .select("*")
            .eq("employee_id", profile.employee_id)
            .order("created_at", { ascending: false })
            .limit(5),
          supabase.from("clients").select("*"),
        ]);
        setMyAssignments(assignmentsRes.data ?? []);
        setMyEvents(eventsRes.data ?? []);
        setClientsMap(new Map((clientsRes.data ?? []).map((c) => [c.id, c])));
      } else {
        const [
          employeesRes,
          clientsRes,
          assignmentsRes,
          payrollRes,
          loyaltyRes,
          contractsRes,
          pendingPayrollRes,
          quotesRes,
          inventoryRes,
          memosRes,
          permissionsRes,
          probationContractsRes,
          logbookRes,
        ] = await Promise.all([
          supabase.from("employees").select("id", { count: "exact", head: true }).eq("status", "activo"),
          supabase.from("clients").select("id", { count: "exact", head: true }).eq("status", "activo"),
          supabase.from("assignments").select("id", { count: "exact", head: true }).eq("status", "activa"),
          supabase.from("payroll_events").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
          supabase.from("client_loyalty_plans").select("*").neq("status", "completado").order("due_date"),
          supabase.from("client_contracts").select("*").neq("status", "terminado"),
          supabase.from("payroll_events").select("*").eq("status", "pendiente"),
          supabase.from("quotes").select("*").in("status", ["borrador", "enviada", "aprobada"]),
          supabase.from("inventory_items").select("*").eq("status", "activo"),
          supabase.from("memos").select("*").eq("status", "enviado"),
          supabase.from("permission_requests").select("*"),
          supabase
            .from("employee_contracts")
            .select("*")
            .eq("has_probation_period", true)
            .is("renewal_decision", null)
            .not("probation_end_date", "is", null),
          supabase.from("logbook_entries").select("*").neq("status", "validada"),
        ]);
        setStats({
          activeEmployees: employeesRes.count ?? 0,
          activeClients: clientsRes.count ?? 0,
          activeAssignments: assignmentsRes.count ?? 0,
          pendingPayroll: payrollRes.count ?? 0,
        });
        const plans = loyaltyRes.data ?? [];
        setLoyaltyPlans(plans);
        const clientIds = Array.from(new Set(plans.map((p) => p.client_id)));
        if (clientIds.length > 0) {
          const { data: loyaltyClientsData } = await supabase.from("clients").select("id, name").in("id", clientIds);
          setLoyaltyClientsMap(new Map((loyaltyClientsData ?? []).map((c) => [c.id, c.name])));
        } else {
          setLoyaltyClientsMap(new Map());
        }
        setContracts(contractsRes.data ?? []);
        setPendingPayrollEvents(pendingPayrollRes.data ?? []);
        setQuotes(quotesRes.data ?? []);
        setLowStockItems(
          (inventoryRes.data ?? []).filter((i) => i.min_stock != null && i.stock_quantity <= i.min_stock)
        );
        setPendingMemos(memosRes.data ?? []);
        setPermissionRequests(permissionsRes.data ?? []);
        setProbationContracts(probationContractsRes.data ?? []);
        setLogbookEntries((logbookRes.data as LogbookEntry[] | null) ?? []);
      }
      setLoading(false);
    };
    load();
  }, [isEmployee, profile?.employee_id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (isEmployee) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">
            Hola, {profile?.full_name?.split(" ")[0]}
          </h1>
          <p className="text-sm text-muted-foreground">Este es tu resumen de programación y novedades.</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mi asignación activa</CardTitle>
            <CardDescription>Cliente y sede donde estás prestando el servicio actualmente.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {myAssignments.length === 0 ? (
              <p className="text-sm text-muted-foreground">No tienes asignaciones activas.</p>
            ) : (
              myAssignments.map((a) => (
                <div key={a.id} className="rounded-lg border border-border bg-muted/40 p-4">
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-foreground">
                      {clientsMap.get(a.client_id)?.name ?? "Cliente"}
                    </span>
                    <Badge variant="secondary">{SPECIALTY_LABELS[a.service_type]}</Badge>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {a.shift_start_time && a.shift_end_time
                      ? `Horario: ${a.shift_start_time.slice(0, 5)} - ${a.shift_end_time.slice(0, 5)}`
                      : "Sin horario definido"}
                  </p>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Mis últimas novedades</CardTitle>
            <CardDescription>Estado de tus ausencias, permisos e incapacidades reportadas.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {myEvents.length === 0 ? (
              <p className="text-sm text-muted-foreground">No has registrado novedades.</p>
            ) : (
              myEvents.map((e) => (
                <div
                  key={e.id}
                  className="flex items-center justify-between rounded-lg border border-border px-4 py-2.5 text-sm"
                >
                  <span>{e.type ? PAYROLL_TYPE_LABELS[e.type] : "Novedad"} · {e.start_date}</span>
                  <Badge
                    variant={
                      e.status === "aprobada" ? "success" : e.status === "rechazada" ? "destructive" : "warning"
                    }
                  >
                    {PAYROLL_STATUS_LABELS[e.status]}
                  </Badge>
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>
    );
  }

  const cards = [
    { label: "Empleados activos", value: stats.activeEmployees, icon: Users },
    { label: "Clientes activos", value: stats.activeClients, icon: Building2 },
    { label: "Asignaciones activas", value: stats.activeAssignments, icon: CalendarClock },
    { label: "Novedades pendientes", value: stats.pendingPayroll, icon: ClipboardList },
  ];

  const today = new Date().toISOString().slice(0, 10);
  const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  // Loyalty / client care
  const overduePlans = loyaltyPlans.filter((p) => p.due_date < today);
  const dueSoonPlans = loyaltyPlans.filter((p) => p.due_date >= today && p.due_date <= in7Days);
  const pendingSurveys = loyaltyPlans.filter((p) => p.survey_sent_at && !p.survey_completed_at);
  const highlightedPlans = [...overduePlans, ...dueSoonPlans].slice(0, 5);

  // Contracts
  const overdueContracts = contracts.filter((c) => c.end_date != null && c.end_date < today);
  const dueSoonContracts = contracts.filter(
    (c) => c.end_date != null && c.end_date >= today && c.end_date <= in15Days
  );

  // Employee probation periods (pending renew/terminate decision)
  const overdueProbations = probationContracts.filter((c) => c.probation_end_date! < today);
  const dueSoonProbations = probationContracts.filter(
    (c) => c.probation_end_date! >= today && c.probation_end_date! <= in15Days
  );

  // Payroll events by type
  const payrollByType: Record<string, number> = {};
  for (const e of pendingPayrollEvents) {
    payrollByType[e.type] = (payrollByType[e.type] ?? 0) + 1;
  }

  // Quotes
  const draftOrSentQuotes = quotes.filter((q) => q.status === "borrador" || q.status === "enviada");
  const approvedNotConvertedQuotes = quotes.filter((q) => q.status === "aprobada" && !q.contract_id);

  // Memos
  const pendingMemosCount = pendingMemos.length;

  // Permissions
  const pendingPermissions = permissionRequests.filter((p) => p.status === "pendiente");
  const approvedPermissions = permissionRequests.filter((p) => p.status === "aprobado");
  const rejectedPermissions = permissionRequests.filter((p) => p.status === "rechazado");

  const contractsBlocks: ReminderBlock[] = [
    { label: "Vencidos", value: overdueContracts.length, variant: "destructive" },
    { label: "Por vencer (15 días)", value: dueSoonContracts.length, variant: "warning" },
    { label: "Vigentes", value: contracts.length - overdueContracts.length - dueSoonContracts.length, variant: "success" },
  ];

  const probationBlocks: ReminderBlock[] = [
    { label: "Vencidos sin decisión", value: overdueProbations.length, variant: "destructive" },
    { label: "Por vencer (15 días)", value: dueSoonProbations.length, variant: "warning" },
    {
      label: "En periodo, sin alerta",
      value: probationContracts.length - overdueProbations.length - dueSoonProbations.length,
      variant: "neutral",
    },
  ];

  const payrollBlocks: ReminderBlock[] = [
    { label: "Pendientes de revisión", value: pendingPayrollEvents.length, variant: "warning" },
    { label: "Permisos", value: (payrollByType["permiso_remunerado"] ?? 0) + (payrollByType["permiso_no_remunerado"] ?? 0), variant: "neutral" },
    { label: "Incapacidades", value: payrollByType["incapacidad"] ?? 0, variant: "neutral" },
  ];

  const quotesBlocks: ReminderBlock[] = [
    { label: "En seguimiento (borrador/enviada)", value: draftOrSentQuotes.length, variant: "warning" },
    { label: "Aprobadas sin contrato", value: approvedNotConvertedQuotes.length, variant: "destructive" },
    { label: "Total activas", value: quotes.length, variant: "neutral" },
  ];

  const inventoryBlocks: ReminderBlock[] = [
    { label: "Ítems con stock bajo", value: lowStockItems.length, variant: lowStockItems.length > 0 ? "destructive" : "success" },
  ];

  const memosBlocks: ReminderBlock[] = [
    { label: "Pendientes de firma", value: pendingMemosCount, variant: pendingMemosCount > 0 ? "warning" : "success" },
  ];

  const permissionsBlocks: ReminderBlock[] = [
    { label: "Pendientes", value: pendingPermissions.length, variant: "warning" },
    { label: "Aprobados", value: approvedPermissions.length, variant: "success" },
    { label: "Rechazados", value: rejectedPermissions.length, variant: "destructive" },
  ];

  const logbookPending = logbookEntries.filter((e) => e.status === "pendiente").length;
  const logbookResolvedUnvalidated = logbookEntries.filter((e) => e.status === "resuelta").length;
  const logbookBlocks: ReminderBlock[] = [
    { label: "Pendientes", value: logbookPending, variant: logbookPending > 0 ? "warning" : "success" },
    {
      label: "Resueltas sin validar",
      value: logbookResolvedUnvalidated,
      variant: logbookResolvedUnvalidated > 0 ? "warning" : "neutral",
    },
    { label: "Total activas", value: logbookEntries.length, variant: "neutral" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Panel principal</h1>
        <p className="text-sm text-muted-foreground">
          Visión general del personal en misión, clientes y novedades de nómina.
        </p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map((card) => (
          <Card key={card.label}>
            <CardContent className="flex items-center justify-between p-6">
              <div>
                <p className="text-sm text-muted-foreground">{card.label}</p>
                <p className="font-display text-3xl font-semibold text-foreground">{card.value}</p>
              </div>
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <card.icon className="h-5 w-5" />
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <HeartHandshake className="h-4 w-4" />
              Fidelización — seguimiento
            </CardTitle>
            <CardDescription>Recordatorios de vencimiento del cuidado al cliente</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => navigate("/fidelizacion")}>
            Ver todo
          </Button>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
              <AlertTriangle className="h-8 w-8 text-destructive" />
              <div>
                <p className="text-xs text-muted-foreground">Vencidos</p>
                <p className="font-display text-2xl font-semibold text-destructive">{overduePlans.length}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-warning/30 bg-warning/5 p-4">
              <Clock className="h-8 w-8 text-warning" />
              <div>
                <p className="text-xs text-muted-foreground">Por vencer (7 días)</p>
                <p className="font-display text-2xl font-semibold text-warning">{dueSoonPlans.length}</p>
              </div>
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-border p-4">
              <ClipboardList className="h-8 w-8 text-primary" />
              <div>
                <p className="text-xs text-muted-foreground">Encuestas pendientes de respuesta</p>
                <p className="font-display text-2xl font-semibold text-foreground">{pendingSurveys.length}</p>
              </div>
            </div>
          </div>

          {highlightedPlans.length > 0 && (
            <div className="space-y-2">
              {highlightedPlans.map((p) => (
                <div
                  key={p.id}
                  className="flex cursor-pointer items-center justify-between rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-accent"
                  onClick={() => navigate(`/fidelizacion/${p.id}`)}
                >
                  <span>{loyaltyClientsMap.get(p.client_id) ?? "Cliente"} · vence {p.due_date}</span>
                  <Badge variant={p.due_date < today ? "destructive" : "warning"}>
                    {p.due_date < today ? "Vencido" : "Por vencer"}
                  </Badge>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <div>
        <h2 className="mb-3 font-display text-lg font-semibold text-foreground">Otros recordatorios</h2>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <ReminderCard
            title="Contratos por vencer"
            description="Vigencia de contratos con clientes"
            icon={FileSpreadsheet}
            blocks={contractsBlocks}
            viewAllPath="/clientes/contratos"
          />
          <ReminderCard
            title="Periodos de prueba por vencer"
            description="Contratos de empleados pendientes de decisión (renovar / terminar)"
            icon={ShieldAlert}
            blocks={probationBlocks}
            viewAllPath="/empleados/contratos"
          />
          <ReminderCard
            title="Novedades de nómina"
            description="Ausentismos, permisos e incapacidades"
            icon={ClipboardList}
            blocks={payrollBlocks}
            viewAllPath="/novedades"
          />
          <ReminderCard
            title="Cotizaciones en seguimiento"
            description="Cotizaciones pendientes de respuesta o conversión"
            icon={FileSpreadsheet}
            blocks={quotesBlocks}
            viewAllPath="/cotizaciones"
          />
          <ReminderCard
            title="Dotación — inventario"
            description="Ítems con stock por debajo del mínimo"
            icon={Shirt}
            blocks={inventoryBlocks}
            viewAllPath="/dotacion"
          />
          <ReminderCard
            title="Memorandos"
            description="Llamados de atención pendientes de firma"
            icon={ScrollText}
            blocks={memosBlocks}
            viewAllPath="/memorandos"
          />
          <ReminderCard
            title="Permisos"
            description="Solicitudes de permiso del personal"
            icon={ClipboardSignature}
            blocks={permissionsBlocks}
            viewAllPath="/permisos"
          />
          <ReminderCard
            title="Bitácora de clientes"
            description="Novedades reportadas pendientes de resolver o validar"
            icon={NotebookPen}
            blocks={logbookBlocks}
            viewAllPath="/bitacora"
          />
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
