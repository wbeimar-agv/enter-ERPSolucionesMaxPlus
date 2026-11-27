import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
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
import { PersonnelRequestFormDialog } from "@/components/personnel-requests/personnel-request-form-dialog";
import { PersonnelRequestReviewDialog } from "@/components/personnel-requests/personnel-request-review-dialog";
import {
  CAN_APPROVE_PERSONNEL_REQUESTS,
  CAN_CREATE_PERSONNEL_REQUESTS,
  CAN_DELETE_RECORDS,
  CAN_VALIDATE_PERSONNEL_REQUESTS_RRHH,
  PERSONNEL_REQUEST_STATUS_LABELS,
  type Area,
  type Client,
  type JobPosition,
  type PersonnelRequest,
  type PersonnelRequestType,
} from "@/lib/types";
import { Loader2, Plus, UserPlus, Trash2 } from "lucide-react";

const statusVariant: Record<string, "warning" | "default" | "success" | "destructive"> = {
  pendiente: "warning",
  validado_rrhh: "default",
  aprobado: "success",
  rechazado: "destructive",
};

const PersonnelRequests = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const [requests, setRequests] = useState<PersonnelRequest[]>([]);
  const [requestTypes, setRequestTypes] = useState<PersonnelRequestType[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [reviewTarget, setReviewTarget] = useState<PersonnelRequest | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PersonnelRequest | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canCreate = profile ? CAN_CREATE_PERSONNEL_REQUESTS.includes(profile.role) : false;
  const canValidateRrhh = profile ? CAN_VALIDATE_PERSONNEL_REQUESTS_RRHH.includes(profile.role) : false;
  const canApprove = profile ? CAN_APPROVE_PERSONNEL_REQUESTS.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const requestTypesMap = useMemo(() => new Map(requestTypes.map((t) => [t.id, t.name])), [requestTypes]);
  const areasMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  const fetchData = async () => {
    setLoading(true);
    const [requestsRes, typesRes, areasRes, positionsRes, clientsRes] = await Promise.all([
      supabase.from("personnel_requests").select("*").order("created_at", { ascending: false }),
      supabase.from("personnel_request_types").select("*").eq("status", "activo").order("name"),
      supabase.from("areas").select("*").eq("status", "activo").order("name"),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("clients").select("*").eq("status", "activo").eq("is_special", isSpecial).order("name"),
    ]);
    if (requestsRes.error) {
      toast.error("No se pudieron cargar las solicitudes de personal", { description: requestsRes.error.message });
    } else {
      setRequests(requestsRes.data ?? []);
    }
    setRequestTypes(typesRes.data ?? []);
    setAreas(areasRes.data ?? []);
    setJobPositions(positionsRes.data ?? []);
    setClients(clientsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = useMemo(
    () => requests.filter((r) => statusFilter === "all" || r.status === statusFilter),
    [requests, statusFilter]
  );

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("personnel_requests").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar la solicitud", { description: error.message });
    } else {
      toast.success("Solicitud eliminada");
      fetchData();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <UserPlus className="h-6 w-6" />
            Solicitud de personal
          </h1>
          <p className="text-sm text-muted-foreground">
            Radica solicitudes de personal. RRHH valida y dirección general aprueba o rechaza.
          </p>
        </div>
        {canCreate && (
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="h-4 w-4" />
            Nueva solicitud
          </Button>
        )}
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Solicitudes registradas</CardTitle>
              <CardDescription>
                {filtered.length} de {requests.length} registradas
              </CardDescription>
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-56">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="pendiente">Pendientes</SelectItem>
                <SelectItem value="validado_rrhh">Validadas RRHH</SelectItem>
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
                  <TableHead>Fecha</TableHead>
                  <TableHead>Área solicitante</TableHead>
                  <TableHead>Cargo solicitado</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead>Cliente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-48" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {filtered.map((r) => {
                  const canAct =
                    (r.status === "pendiente" && canValidateRrhh) ||
                    (r.status === "validado_rrhh" && canApprove);
                  return (
                    <TableRow key={r.id}>
                      <TableCell className="text-sm text-muted-foreground">{r.request_date}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {areasMap.get(r.requesting_area_id) ?? "—"}
                      </TableCell>
                      <TableCell className="font-medium">
                        {jobPositionsMap.get(r.requested_job_position_id) ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{r.quantity}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {clientsMap.get(r.client_id) ?? "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[r.status] ?? "secondary"}>
                          {PERSONNEL_REQUEST_STATUS_LABELS[r.status] ?? r.status}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-2">
                          {canAct ? (
                            <Button size="sm" variant="outline" onClick={() => setReviewTarget(r)}>
                              {r.status === "pendiente" ? "Validar" : "Revisar (Dirección)"}
                            </Button>
                          ) : (
                            <Button size="sm" variant="ghost" onClick={() => setReviewTarget(r)}>
                              Ver detalle
                            </Button>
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

      <PersonnelRequestFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        requestTypes={requestTypes}
        areas={areas}
        jobPositions={jobPositions}
        clients={clients}
        onSaved={fetchData}
      />

      <PersonnelRequestReviewDialog
        open={!!reviewTarget}
        onOpenChange={(open) => !open && setReviewTarget(null)}
        request={reviewTarget}
        requestTypeName={reviewTarget ? requestTypesMap.get(reviewTarget.request_type_id) ?? "—" : ""}
        requestingAreaName={reviewTarget ? areasMap.get(reviewTarget.requesting_area_id) ?? "—" : ""}
        requestingJobPositionName={
          reviewTarget ? jobPositionsMap.get(reviewTarget.requesting_job_position_id) ?? "—" : ""
        }
        requestedJobPositionName={
          reviewTarget ? jobPositionsMap.get(reviewTarget.requested_job_position_id) ?? "—" : ""
        }
        clientName={reviewTarget ? clientsMap.get(reviewTarget.client_id) ?? "—" : ""}
        onReviewed={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar solicitud de personal?</AlertDialogTitle>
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

export default PersonnelRequests;
