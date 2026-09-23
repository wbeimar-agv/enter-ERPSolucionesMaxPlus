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
  type InventoryItemType,
  type ModuleKey,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const NONE = "none";

const GENDER_LABELS: Record<string, string> = {
  mujer: "Mujer",
  hombre: "Hombre",
  nino: "Niño",
  na: "N/A",
};

interface InventoryItemTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function InventoryItemTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "inventario",
}: InventoryItemTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<InventoryItemType[]>([]);
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItemType | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItemType | null>(null);
  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [gender, setGender] = useState<"mujer" | "hombre" | "nino" | "na">("na");
  const [cost, setCost] = useState("0");
  const [salePrice, setSalePrice] = useState("0");
  const [installationPrice, setInstallationPrice] = useState("0");
  const [taxRate, setTaxRate] = useState("0");
  const [appliesToOperation, setAppliesToOperation] = useState(false);
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_INVENTORY,
    CAN_DELETE_RECORDS
  );

  const categoriesMap = new Map(categories.map((c) => [c.id, c.name]));

  const fetchRows = async () => {
    setLoading(true);
    const [typesRes, catRes] = await Promise.all([
      supabase.from("inventory_item_types").select("*").order("name"),
      supabase.from("inventory_categories").select("*").eq("status", "activo").order("name"),
    ]);
    if (typesRes.error) {
      toast.error("No se pudieron cargar los tipos", { description: typesRes.error.message });
    } else {
      setRows(typesRes.data ?? []);
    }
    setCategories(catRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCategoryId("");
    setGender("na");
    setCost("0");
    setSalePrice("0");
    setInstallationPrice("0");
    setTaxRate("0");
    setAppliesToOperation(false);
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: InventoryItemType) => {
    setEditing(row);
    setName(row.name);
    setCategoryId(row.category_id ?? "");
    setGender(row.gender ?? "na");
    setCost(String(row.cost ?? 0));
    setSalePrice(String(row.sale_price ?? 0));
    setInstallationPrice(String(row.installation_price ?? 0));
    setTaxRate(String(row.tax_rate ?? 0));
    setAppliesToOperation(row.applies_to_operation ?? false);
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      name,
      category_id: categoryId || null,
      gender,
      cost: Number(cost) || 0,
      sale_price: Number(salePrice) || 0,
      installation_price: Number(installationPrice) || 0,
      tax_rate: Number(taxRate) || 0,
      applies_to_operation: appliesToOperation,
      status,
    };
    const { error } = editing
      ? await supabase.from("inventory_item_types").update(payload).eq("id", editing.id)
      : await supabase.from("inventory_item_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo actualizado" : "Tipo creado");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("inventory_item_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo eliminado");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-foreground">Tipo de inventario</h2>
          <p className="text-sm text-muted-foreground">
            Tipos específicos de elemento. Al asociar una categoría, esta se carga automáticamente
            al seleccionar el tipo al crear un ítem de inventario.
          </p>
        </div>
        {canCreate && (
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
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de inventario registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Sexo</TableHead>
              <TableHead>Costo</TableHead>
              <TableHead>Venta</TableHead>
              <TableHead>Instal.</TableHead>
              <TableHead>Imp.</TableHead>
              <TableHead>Módulo</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {categoriesMap.get(row.category_id ?? "") ?? "—"}
                </TableCell>
                <TableCell>
                  <Badge variant="secondary">{GENDER_LABELS[row.gender] ?? "N/A"}</Badge>
                </TableCell>
                <TableCell className="text-sm">${(row.cost ?? 0).toLocaleString("es-CO")}</TableCell>
                <TableCell className="text-sm">${(row.sale_price ?? 0).toLocaleString("es-CO")}</TableCell>
                <TableCell className="text-sm">${(row.installation_price ?? 0).toLocaleString("es-CO")}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {(row.tax_rate ?? 0)}%
                </TableCell>
                <TableCell>
                  <Badge variant={row.applies_to_operation ? "success" : "secondary"} className="text-xs">
                    {row.applies_to_operation ? "Operación" : "—"}
                  </Badge>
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
            <DialogTitle>{editing ? "Editar tipo" : "Nuevo tipo"}</DialogTitle>
            <DialogDescription>Define el nombre, categoría, costos, impuesto y uso del tipo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="iit-name">Nombre</Label>
              <Input id="iit-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Categoría</Label>
              <Select value={categoryId || NONE} onValueChange={(v) => setCategoryId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona una categoría" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {categories.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Sexo</Label>
              <Select value={gender} onValueChange={(v) => setGender(v as typeof gender)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="mujer">Mujer</SelectItem>
                  <SelectItem value="hombre">Hombre</SelectItem>
                  <SelectItem value="nino">Niño</SelectItem>
                  <SelectItem value="na">N/A</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div className="space-y-2">
                <Label htmlFor="iit-cost">Costo (COP)</Label>
                <Input
                  id="iit-cost"
                  type="number"
                  min="0"
                  step="any"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="iit-sale-price">Venta (COP)</Label>
                <Input
                  id="iit-sale-price"
                  type="number"
                  min="0"
                  step="any"
                  value={salePrice}
                  onChange={(e) => setSalePrice(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="iit-installation">Instalación (COP)</Label>
                <Input
                  id="iit-installation"
                  type="number"
                  min="0"
                  step="any"
                  value={installationPrice}
                  onChange={(e) => setInstallationPrice(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="iit-tax-rate">Imp. (%)</Label>
                <Input
                  id="iit-tax-rate"
                  type="number"
                  min="0"
                  step="any"
                  value={taxRate}
                  onChange={(e) => setTaxRate(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Uso del tipo</Label>
              <p className="text-xs text-muted-foreground">
                Indica si este tipo de inventario se utiliza en el módulo de operación.
              </p>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={appliesToOperation}
                  onCheckedChange={(v) => setAppliesToOperation(!!v)}
                />
                Se usa en el módulo de operación
              </label>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="iit-status">Activo</Label>
              <input
                id="iit-status"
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
            <AlertDialogTitle>¿Eliminar tipo?</AlertDialogTitle>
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
