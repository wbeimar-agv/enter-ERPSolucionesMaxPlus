import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
  CAN_MANAGE_SERVICE_COSTING,
  type ServiceCosting,
  type ServiceType,
} from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

export function ServiceCostingPanel() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<ServiceCosting[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCosting | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceCosting | null>(null);

  const [serviceTypeId, setServiceTypeId] = useState("");
  const [monthlyRate, setMonthlyRate] = useState("0");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const canManage = profile ? CAN_MANAGE_SERVICE_COSTING.includes(profile.role) : false;
  const serviceTypesMap = new Map(serviceTypes.map((s) => [s.id, s.name]));

  const fetchData = async () => {
    setLoading(true);
    const [costingRes, typesRes] = await Promise.all([
      supabase.from("service_costing").select("*").order("created_at"),
      supabase.from("service_types").select("*").eq("status", "activo").order("name"),
    ]);
    if (costingRes.error) {
      toast.error("No se pudo cargar el costeo", { description: costingRes.error.message });
    } else {
      setRows(costingRes.data ?? []);
    }
    setServiceTypes(typesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setServiceTypeId("");
    setMonthlyRate("0");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: ServiceCosting) => {
    setEditing(row);
    setServiceTypeId(row.service_type_id);
    setMonthlyRate(String(row.monthly_rate));
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceTypeId) {
      toast.error("Selecciona el tipo de servicio");
      return;
    }
    setSubmitting(true);
    const payload = {
      service_type_id: serviceTypeId,
      monthly_rate: Number(monthlyRate) || 0,
      status,
    };
    const { error } = editing
      ? await supabase.from("service_costing").update(payload).eq("id", editing.id)
      : await supabase.from("service_costing").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el costeo", {
        description: error.message.includes("duplicate")
          ? "Ya existe un costeo para este tipo de servicio."
          : error.message,
      });
      return;
    }
    toast.success(editing ? "Costeo actualizado" : "Costeo creado");
    setFormOpen(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("service_costing").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Costeo eliminado");
      fetchData();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define la tarifa mensual por persona de cada tipo de servicio. Se usa para calcular
          automáticamente la tarifa mensual de un contrato de cliente según la cantidad de personas
          solicitadas.
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo costeo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay costeos registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tipo de servicio</TableHead>
              <TableHead>Tarifa mensual por persona</TableHead>
              <TableHead>Estado</TableHead>
              {canManage && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">
                  {serviceTypesMap.get(row.service_type_id) ?? "—"}
                </TableCell>
                <TableCell>$ {row.monthly_rate.toLocaleString("es-CO")}</TableCell>
                <TableCell>
                  <Badge variant={row.status === "activo" ? "success" : "secondary"}>
                    {row.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(row)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar costeo" : "Nuevo costeo"}</DialogTitle>
            <DialogDescription>
              Define la tarifa mensual por persona para un tipo de servicio.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Tipo de servicio</Label>
              <Select value={serviceTypeId} onValueChange={setServiceTypeId} disabled={!!editing}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el tipo de servicio" />
                </SelectTrigger>
                <SelectContent>
                  {serviceTypes.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="monthly-rate">Tarifa mensual por persona (COP)</Label>
              <Input
                id="monthly-rate"
                type="number"
                min="0"
                step="1000"
                required
                value={monthlyRate}
                onChange={(e) => setMonthlyRate(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="costing-status">Activo</Label>
              <input
                id="costing-status"
                type="checkbox"
                checked={status === "activo"}
                onChange={(e) => setStatus(e.target.checked ? "activo" : "inactivo")}
                className="h-4 w-4 accent-primary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar costeo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el costeo de "{deleteTarget ? serviceTypesMap.get(deleteTarget.service_type_id) : ""}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
