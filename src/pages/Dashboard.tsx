import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Users, Building2, CalendarClock, ClipboardList, Loader2, HeartHandshake, AlertTriangle, Clock } from "lucide-react";
import {
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  SPECIALTY_LABELS,
  type PayrollEvent,
  type Assignment,
  type Client,
  type ClientLoyaltyPlan,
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
        const [employeesRes, clientsRes, assignmentsRes, payrollRes, loyaltyRes] = await Promise.all([
          supabase.from("employees").select("id", { count: "exact", head: true }).eq("status", "activo"),
          supabase.from("clients").select("id", { count: "exact", head: true }).eq("status", "activo"),
          supabase.from("assignments").select("id", { count: "exact", head: true }).eq("status", "activa"),
          supabase.from("payroll_events").select("id", { count: "exact", head: true }).eq("status", "pendiente"),
          supabase.from("client_loyalty_plans").select("*").neq("status", "completado").order("due_date"),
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
                  <span>{PAYROLL_TYPE_LABELS[e.type]} · {e.start_date}</span>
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
  const overduePlans = loyaltyPlans.filter((p) => p.due_date < today);
  const dueSoonPlans = loyaltyPlans.filter((p) => p.due_date >= today && p.due_date <= in7Days);
  const pendingSurveys = loyaltyPlans.filter((p) => p.survey_sent_at && !p.survey_completed_at);
  const highlightedPlans = [...overduePlans, ...dueSoonPlans].slice(0, 5);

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
    </div>
  );
};

export default Dashboard;
