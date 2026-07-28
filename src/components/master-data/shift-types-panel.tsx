import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { CAN_DELETE_RECORDS, CAN_MANAGE_WAGE_RATES, type ShiftType } from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

export function ShiftTypesPanel() {
  const { profile } = useAuth();
  const [rows, setRows] = useState<ShiftType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ShiftType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ShiftType | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [color, setColor] = useState("#6b7280");
  const [startTime, setStartTime] = useState("");
  const [endTime, setEndTime] = useState("");
  const [countsAsWork, setCountsAsWork] = useState(true);
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const canManage = profile ? CAN_MANAGE_WAGE_RATES.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("shift_types").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar los tipos de turno", { description: error.message });
    } else {
      setRows(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRows();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setCode("");
    setName("");
    setColor("#6b7280");
    setStartTime("");
    setEndTime("");
    setCountsAsWork(true);
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: ShiftType) => {
    setEditing(row);
    setCode(row.code);
    setName(row.name);
    setColor(row.color);
    setStartTime(row.start_time?.slice(0, 5) ?? "");
    setEndTime(row.end_time?.slice(0, 5) ?? "");
    setCountsAsWork(row.counts_as_work);
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      code,
      name,
      color,
      start_time: startTime || null,
      end_time: endTime || null,
      counts_as_work: countsAsWork,
      status,
    };
    const { error } = editing
      ? await supabase.from("shift_types").update(payload).eq("id", editing.id)
      : await supabase.from("shift_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de turno", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de turno actualizado" : "Tipo de turno creado");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("shift_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de turno eliminado");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Tipos de turno disponibles para la matriz mensual. Define color, horario y si cuenta como
          tiempo trabajado para la liquidación.
        </p>
        {canManage && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo tipo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de turno registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Turno</TableHead>
              <TableHead>Código</TableHead>
              <TableHead>Horario</TableHead>
              <TableHead className="text-center">Cuenta</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="h-4 w-4 rounded" style={{ backgroundColor: row.color }} />
                    <span className="font-medium">{row.name}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.code}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.start_time && row.end_time
                    ? `${row.start_time.slice(0, 5)} - ${row.end_time.slice(0, 5)}`
                    : "—"}
                </TableCell>
                <TableCell className="text-center">
                  <Checkbox checked={row.counts_as_work} disabled />
                </TableCell>
                <TableCell>
                  <Badge variant={row.status === "activo" ? "success" : "secondary"}>
                    {row.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(row)}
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
            <DialogTitle>{editing ? "Editar tipo de turno" : "Nuevo tipo de turno"}</DialogTitle>
            <DialogDescription>Color, horario y si cuenta como trabajo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-[1fr_auto] gap-4">
              <div className="space-y-2">
                <Label htmlFor="st-code">Código</Label>
                <Input
                  id="st-code"
                  required
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="ej. manana"
                  disabled={!!editing}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="st-color">Color</Label>
                <input
                  id="st-color"
                  type="color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  className="h-9 w-14 rounded-md border border-input bg-background p-1"
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="st-name">Nombre</Label>
              <Input id="st-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="st-start">Hora inicio</Label>
                <Input id="st-start" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="st-end">Hora fin</Label>
                <Input id="st-end" type="time" value={endTime} onChange={(e) => setEndTime(e.target.value)} />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="st-counts"
                checked={countsAsWork}
                onCheckedChange={(v) => setCountsAsWork(v === true)}
              />
              <Label htmlFor="st-counts">Cuenta como tiempo trabajado</Label>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="st-status"
                checked={status === "activo"}
                onCheckedChange={(v) => setStatus(v === true ? "activo" : "inactivo")}
              />
              <Label htmlFor="st-status">Activo</Label>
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
            <AlertDialogTitle>¿Eliminar tipo de turno?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}".</AlertDialogDescription>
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
