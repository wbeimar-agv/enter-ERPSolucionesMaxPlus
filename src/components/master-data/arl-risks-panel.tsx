import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
  CAN_DELETE_RECORDS,
  CAN_MANAGE_MASTER_DATA,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, ShieldAlert } from "lucide-react";

interface ArlRisk {
  id: string;
  clase: string;
  nivel: string;
  porcentaje: number | null;
  descripcion: string | null;
  status: string;
}

interface ArlRisksPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ArlRisksPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "seguridad_social",
}: ArlRisksPanelProps = {}) {
  const { profile } = useAuth();
  const [risks, setRisks] = useState<ArlRisk[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ArlRisk | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ArlRisk | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [clase, setClase] = useState("");
  const [nivel, setNivel] = useState("");
  const [porcentaje, setPorcentaje] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_MASTER_DATA,
    CAN_DELETE_RECORDS
  );

  const fetchRisks = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("arl_risks")
      .select("*")
      .order("clase", { ascending: true });
    if (error) {
      toast.error("No se pudieron cargar los riesgos", { description: error.message });
    }
    setRisks((data ?? []) as ArlRisk[]);
    setLoading(false);
  };

  useEffect(() => {
    fetchRisks();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setClase("");
    setNivel("");
    setPorcentaje("");
    setDescripcion("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (r: ArlRisk) => {
    setEditing(r);
    setClase(r.clase);
    setNivel(r.nivel);
    setPorcentaje(r.porcentaje != null ? String(r.porcentaje) : "");
    setDescripcion(r.descripcion ?? "");
    setStatus((r.status as "activo" | "inactivo") ?? "activo");
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clase.trim() || !nivel.trim()) {
      toast.error("La clase y el nivel son obligatorios");
      return;
    }
    const pct = porcentaje === "" ? null : Number(porcentaje);
    if (pct != null && isNaN(pct)) {
      toast.error("El porcentaje debe ser un número");
      return;
    }
    setSubmitting(true);
    const payload = {
      clase: clase.trim(),
      nivel: nivel.trim(),
      porcentaje: pct ?? 0,
      descripcion: descripcion.trim() || null,
      status,
    };
    const { error } = editing
      ? await supabase.from("arl_risks").update(payload).eq("id", editing.id)
      : await supabase.from("arl_risks").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el riesgo", { description: error.message });
      return;
    }
    toast.success(editing ? "Riesgo actualizado" : "Riesgo creado");
    setFormOpen(false);
    fetchRisks();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("arl_risks").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
      return;
    }
    toast.success("Riesgo eliminado");
    setDeleteTarget(null);
    fetchRisks();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <ShieldAlert className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground">Riesgos ARL</p>
            <p className="text-xs text-muted-foreground">
              Clases y niveles de riesgo con su porcentaje. Se muestran concatenados al crear un empleado.
            </p>
          </div>
        </div>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Agregar riesgo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : risks.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No hay riesgos registrados.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Clase</TableHead>
              <TableHead>Nivel</TableHead>
              <TableHead>Porcentaje</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Concatenado</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {risks.map((r) => (
              <TableRow key={r.id}>
                <TableCell className="font-medium">{r.clase}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{r.nivel}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {r.porcentaje != null ? `${Number(r.porcentaje).toLocaleString("es-CO")}%` : "—"}
                </TableCell>
                <TableCell className="max-w-xs truncate text-sm text-muted-foreground">
                  {r.descripcion || "—"}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="font-normal">
                    {r.clase} + {r.nivel} + {r.porcentaje != null ? `${Number(r.porcentaje).toLocaleString("es-CO")}%` : "0%"}
                  </Badge>
                </TableCell>
                <TableCell>
                  <Badge variant={r.status === "activo" ? "success" : "secondary"}>
                    {r.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(r)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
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

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar riesgo" : "Nuevo riesgo ARL"}</DialogTitle>
            <DialogDescription>
              Registra la clase, nivel y porcentaje del riesgo. Estos datos se muestran concatenados
              al crear un empleado.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Clase <span className="text-destructive">*</span></Label>
                <Input value={clase} onChange={(e) => setClase(e.target.value)} placeholder="Ej. I, II, III" />
              </div>
              <div className="space-y-1.5">
                <Label>Nivel <span className="text-destructive">*</span></Label>
                <Input value={nivel} onChange={(e) => setNivel(e.target.value)} placeholder="Ej. Riesgo mínimo" />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Porcentaje (%)</Label>
              <Input
                type="number"
                step="0.001"
                value={porcentaje}
                onChange={(e) => setPorcentaje(e.target.value)}
                placeholder="Ej. 0.522"
              />
            </div>
            <div className="space-y-1.5">
              <Label>Descripción</Label>
              <Textarea
                rows={2}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
                placeholder="Descripción del riesgo"
              />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox
                checked={status === "activo"}
                onCheckedChange={(chk) => setStatus(chk ? "activo" : "inactivo")}
              />
              Activo
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>Cancelar</Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {editing ? "Guardar cambios" : "Crear riesgo"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar riesgo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el riesgo {deleteTarget?.clase} — {deleteTarget?.nivel}.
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
