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
  type InventoryCategory,
  type LogbookType,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

interface InventoryCategoriesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function InventoryCategoriesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "inventario",
}: InventoryCategoriesPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<InventoryCategory[]>([]);
  const [logbookTypes, setLogbookTypes] = useState<LogbookType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryCategory | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryCategory | null>(null);
  const [name, setName] = useState("");
  const [applies, setApplies] = useState(false);
  const [appliesToOperations, setAppliesToOperations] = useState(false);
  const [logbookTypeId, setLogbookTypeId] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_INVENTORY,
    CAN_DELETE_RECORDS
  );

  const logbookTypesMap = new Map(logbookTypes.map((t) => [t.id, t.name]));

  const fetchRows = async () => {
    setLoading(true);
    const [catRes, typesRes] = await Promise.all([
      supabase.from("inventory_categories").select("*").order("name"),
      supabase.from("logbook_types").select("*").eq("status", "activo").order("name"),
    ]);
    if (catRes.error) {
      toast.error("No se pudieron cargar las categorías", { description: catRes.error.message });
    } else {
      setRows(catRes.data ?? []);
    }
    setLogbookTypes((typesRes.data as LogbookType[] | null) ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchRows();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setApplies(false);
    setAppliesToOperations(false);
    setLogbookTypeId("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: InventoryCategory) => {
    setEditing(row);
    setName(row.name);
    setApplies(row.applies_to_client_contracts);
    setAppliesToOperations(row.applies_to_operations);
    setLogbookTypeId(row.logbook_type_id ?? "");
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      name,
      applies_to_client_contracts: applies,
      applies_to_operations: appliesToOperations,
      logbook_type_id: appliesToOperations ? logbookTypeId || null : null,
      status,
    };
    const { error } = editing
      ? await supabase.from("inventory_categories").update(payload).eq("id", editing.id)
      : await supabase.from("inventory_categories").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la categoría", { description: error.message });
      return;
    }
    toast.success(editing ? "Categoría actualizada" : "Categoría creada");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("inventory_categories").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Categoría eliminada");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-foreground">Categoría de inventario</h2>
          <p className="text-sm text-muted-foreground">
            Categorías de los elementos de dotación. Marca "aplica contratos de clientes" para poder
            asociarla a un valor agregado y entregar sus ítems a los clientes.
          </p>
        </div>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nueva categoría
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay categorías registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead className="text-center">Aplica contratos</TableHead>
              <TableHead className="text-center">Aplica oper.</TableHead>
              <TableHead>Tipo bitácora</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-center">
                  <Checkbox checked={row.applies_to_client_contracts} disabled />
                </TableCell>
                <TableCell className="text-center">
                  <Checkbox checked={row.applies_to_operations} disabled />
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {row.logbook_type_id ? (logbookTypesMap.get(row.logbook_type_id) ?? "—") : "—"}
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
            <DialogTitle>{editing ? "Editar categoría" : "Nueva categoría"}</DialogTitle>
            <DialogDescription>
              Define el nombre, si aplica a contratos de clientes y si aplica para operaciones
              (asociando un tipo de bitácora).
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="inv-cat-name">Nombre</Label>
              <Input id="inv-cat-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={applies} onCheckedChange={(v) => setApplies(v === true)} />
              Aplica a contratos de clientes (entregable vía valor agregado)
            </label>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={appliesToOperations}
                  onCheckedChange={(v) => {
                    setAppliesToOperations(v === true);
                    if (v !== true) setLogbookTypeId("");
                  }}
                />
                Aplica para operaciones
              </label>
              {appliesToOperations && (
                <div className="space-y-2 pt-1">
                  <Label>Tipo de bitácora</Label>
                  <Select
                    value={logbookTypeId || "none"}
                    onValueChange={(v) => setLogbookTypeId(v === "none" ? "" : v)}
                  >
                    <SelectTrigger>
                      <SelectValue placeholder="Selecciona un tipo de bitácora" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">Sin definir</SelectItem>
                      {logbookTypes.map((t) => (
                        <SelectItem key={t.id} value={t.id}>
                          {t.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">
                    Al asociar un tipo de bitácora, las novedades de operación de esta categoría se
                    registran bajo ese tipo.
                  </p>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="inv-cat-status">Activo</Label>
              <input
                id="inv-cat-status"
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
            <AlertDialogTitle>¿Eliminar categoría?</AlertDialogTitle>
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
