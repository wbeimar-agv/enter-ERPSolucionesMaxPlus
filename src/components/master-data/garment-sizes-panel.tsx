import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  CAN_MANAGE_INVENTORY,
  type GarmentSize,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

interface GarmentSizesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function GarmentSizesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "inventario",
}: GarmentSizesPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<GarmentSize[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GarmentSize | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<GarmentSize | null>(null);
  const [name, setName] = useState("");
  const [color, setColor] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_INVENTORY,
    CAN_DELETE_RECORDS
  );

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase.from("garment_sizes").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar las tallas", { description: error.message });
    } else {
      setRows(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setColor("");
    setDescripcion("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: GarmentSize) => {
    setEditing(row);
    setName(row.name);
    setColor(row.color ?? "");
    setDescripcion(row.descripcion ?? "");
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { name, color: color || null, descripcion: descripcion || null, status };
    const { error } = editing
      ? await supabase.from("garment_sizes").update(payload).eq("id", editing.id)
      : await supabase.from("garment_sizes").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la talla", { description: error.message });
      return;
    }
    toast.success(editing ? "Talla actualizada" : "Talla creada");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("garment_sizes").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Talla eliminada");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-foreground">Talla/Referencia</h2>
          <p className="text-sm text-muted-foreground">
            Tallas o referencias disponibles para prendas y calzado (ej. S, M, L, 38, 40).
          </p>
        </div>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nueva talla
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tallas registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Talla/Referencia</TableHead>
              <TableHead>Color</TableHead>
              <TableHead>Descripción</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  <span className="inline-flex items-center gap-2">
                    {row.color && (
                      <span
                        className="inline-block h-4 w-4 rounded-full border border-border"
                        style={{ backgroundColor: row.color }}
                        title={row.color}
                      />
                    )}
                    {row.color ?? "—"}
                  </span>
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.descripcion ?? "—"}</TableCell>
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
            <DialogTitle>{editing ? "Editar talla" : "Nueva talla"}</DialogTitle>
            <DialogDescription>Define la talla/referencia, color y descripción.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="gs-name">Talla/Referencia</Label>
              <Input id="gs-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="gs-color">Color (opcional)</Label>
              <div className="flex items-center gap-2">
                <Input
                  id="gs-color"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="Nombre o hex (ej. Azul, #1e3a8a)"
                  className="flex-1"
                />
                <span
                  className="inline-block h-9 w-9 shrink-0 rounded-md border border-input bg-background"
                  style={{ backgroundColor: color || "transparent" }}
                  title={color || "Sin color"}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="gs-desc">Descripción (opcional)</Label>
              <Textarea
                id="gs-desc"
                rows={2}
                value={descripcion}
                onChange={(e) => setDescripcion(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="gs-status">Activo</Label>
              <input
                id="gs-status"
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
            <AlertDialogTitle>¿Eliminar talla?</AlertDialogTitle>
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
