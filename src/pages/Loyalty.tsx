import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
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
import { LoyaltyPlanFormDialog } from "@/components/loyalty/loyalty-plan-form-dialog";
import {
  CAN_MANAGE_LOYALTY,
  LOYALTY_PLAN_STATUS_LABELS,
  type Client,
  type ClientLoyaltyPlan,
  type JobPosition,
  type LoyaltyType,
} from "@/lib/types";
import { Loader2, Plus, HeartHandshake } from "lucide-react";

const Loyalty = () => {
  const { profile } = useAuth();
  const navigate = useNavigate();
  const [plans, setPlans] = useState<ClientLoyaltyPlan[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loyaltyTypes, setLoyaltyTypes] = useState<LoyaltyType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);

  const canManage = profile ? CAN_MANAGE_LOYALTY.includes(profile.role) : false;
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const loyaltyTypesMap = useMemo(() => new Map(loyaltyTypes.map((t) => [t.id, t.name])), [loyaltyTypes]);
  const today = new Date().toISOString().slice(0, 10);
  const in7Days = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const fetchData = async () => {
    setLoading(true);
    const [plansRes, clientsRes, typesRes, jobPositionsRes] = await Promise.all([
      supabase.from("client_loyalty_plans").select("*").order("due_date"),
      supabase.from("clients").select("*").eq("status", "activo").order("name"),
      supabase.from("loyalty_types").select("*").eq("status", "activo").order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
    ]);
    if (plansRes.error) {
      toast.error("No se pudieron cargar los planes de fidelización", { description: plansRes.error.message });
    } else {
      setPlans(plansRes.data ?? []);
    }
    setClients(clientsRes.data ?? []);
    setLoyaltyTypes(typesRes.data ?? []);
    setJobPositions(jobPositionsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const dueBadge = (plan: ClientLoyaltyPlan) => {
    if (plan.status === "completado") return <Badge variant="success">Completado</Badge>;
    if (plan.due_date < today) return <Badge variant="destructive">Vencido</Badge>;
    if (plan.due_date <= in7Days) return <Badge variant="warning">Por vencer</Badge>;
    return <Badge variant="secondary">{LOYALTY_PLAN_STATUS_LABELS[plan.status]}</Badge>;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <HeartHandshake className="h-6 w-6" />
            Fidelización
          </h1>
          <p className="text-sm text-muted-foreground">
            Planes de cuidado y seguimiento a clientes, con encuestas de percepción del servicio.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" />
            Nuevo plan de seguimiento
          </Button>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Planes de seguimiento</CardTitle>
          <CardDescription>{plans.length} registrados</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : plans.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay planes de fidelización registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Tipo de fidelización</TableHead>
                  <TableHead>Fecha inicio</TableHead>
                  <TableHead>Vencimiento</TableHead>
                  <TableHead>Encuesta</TableHead>
                  <TableHead>Estado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {plans.map((p) => (
                  <TableRow key={p.id} className="cursor-pointer" onClick={() => navigate(`/fidelizacion/${p.id}`)}>
                    <TableCell className="font-medium">{clientsMap.get(p.client_id) ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {loyaltyTypesMap.get(p.loyalty_type_id) ?? "—"}
                    </TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.start_date}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{p.due_date}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {p.survey_completed_at ? "Respondida" : p.survey_sent_at ? "Enviada" : "Pendiente"}
                    </TableCell>
                    <TableCell>{dueBadge(p)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <LoyaltyPlanFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        clients={clients}
        loyaltyTypes={loyaltyTypes}
        jobPositions={jobPositions}
        onSaved={fetchData}
      />
    </div>
  );
};

export default Loyalty;
