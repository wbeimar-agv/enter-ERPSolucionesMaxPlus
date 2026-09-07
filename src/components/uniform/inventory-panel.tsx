import { useEffect, useMemo, useState } from "react";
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
import { MasterCatalogPanel } from "@/components/master-data/master-catalog-panel";
import { InventoryCategoriesPanel } from "@/components/master-data/inventory-categories-panel";
import { InventoryItemTypesPanel } from "@/components/master-data/inventory-item-types-panel";
import { GarmentSizesPanel } from "@/components/master-data/garment-sizes-panel";
import {
  CAN_MANAGE_INVENTORY,
  type GarmentSize,
  type InventoryCategory,
  type InventoryItem,
  type InventoryItemType,
  type InventoryResponsible,
} from "@/lib/types";
import { Loader2, Plus, Pencil, Trash2, Tags, Boxes, Users, Shapes, AlertCircle, Camera, X, Upload } from "lucide-react";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";

const NONE = "none";

export function InventoryPanel() {
  const { profile } = useAuth();
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [categories, setCategories] = useState<InventoryCategory[]>([]);
  const [types, setTypes] = useState<InventoryItemType[]>([]);
  const [responsibles, setResponsibles] = useState<InventoryResponsible[]>([]);
  const [sizes, setSizes] = useState<GarmentSize[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState("");
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<InventoryItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<InventoryItem | null>(null);
  const [catalogDialog, setCatalogDialog] = useState<null | "categoria" | "tipo" | "responsable" | "talla" | "novedad">(null);

  const [name, setName] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [typeId, setTypeId] = useState("");
  const [responsibleId, setResponsibleId] = useState("");
  const [sizeId, setSizeId] = useState("");
  const [location, setLocation] = useState("");
  const [stockQuantity, setStockQuantity] = useState("0");
  const [minStock, setMinStock] = useState("");
  const [receiptPhotoUrl, setReceiptPhotoUrl] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_INVENTORY.includes(profile.role) : false);

  const categoriesMap = useMemo(() => new Map(categories.map((c) => [c.id, c.name])), [categories]);
  const typesMap = useMemo(() => new Map(types.map((t) => [t.id, t.name])), [types]);
  const responsiblesMap = useMemo(() => new Map(responsibles.map((r) => [r.id, r.name])), [responsibles]);
  const sizesMap = useMemo(() => new Map(sizes.map((s) => [s.id, s.name])), [sizes]);
  const filteredItems = useMemo(
    () => items.filter((it) => !typeFilter || it.type_id === typeFilter),
    [items, typeFilter]
  );
  const selectedSize = sizes.find((s) => s.id === sizeId) ?? null;

  const fetchAll = async () => {
    setLoading(true);
    const [itemsRes, categoriesRes, typesRes, responsiblesRes, sizesRes] = await Promise.all([
      supabase.from("inventory_items").select("*").order("name"),
      supabase.from("inventory_categories").select("*").eq("status", "activo").order("name"),
      supabase.from("inventory_item_types").select("*").eq("status", "activo").order("name"),
      supabase.from("inventory_responsibles").select("*").eq("status", "activo").order("name"),
      supabase.from("garment_sizes").select("*").eq("status", "activo").order("name"),
    ]);
    if (itemsRes.error) {
      toast.error("No se pudo cargar el inventario", { description: itemsRes.error.message });
    } else {
      setItems(itemsRes.data ?? []);
    }
    setCategories(categoriesRes.data ?? []);
    setTypes(typesRes.data ?? []);
    setResponsibles(responsiblesRes.data ?? []);
    setSizes(sizesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchAll();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCategoryId("");
    setTypeId("");
    setResponsibleId("");
    setSizeId("");
    setLocation("");
    setStockQuantity("0");
    setMinStock("");
    setReceiptPhotoUrl(null);
    setReceiptFile(null);
    setFormOpen(true);
  };

  const openEdit = (item: InventoryItem) => {
    setEditing(item);
    setName(item.name);
    setCategoryId(item.category_id ?? "");
    setTypeId(item.type_id ?? "");
    setResponsibleId(item.responsible_id ?? "");
    setSizeId(item.size_id ?? "");
    setLocation(item.location ?? "");
    setStockQuantity(String(item.stock_quantity));
    setMinStock(item.min_stock != null ? String(item.min_stock) : "");
    setReceiptPhotoUrl(item.receipt_photo_url ?? null);
    setReceiptFile(null);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name) {
      toast.error("Selecciona un tipo de inventario para el nombre del ítem");
      return;
    }
    setSubmitting(true);

    let finalReceiptUrl = receiptPhotoUrl;
    if (receiptFile) {
      const ext = (receiptFile.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `receipt-${Date.now()}.${ext || "jpg"}`;
      const { error: upErr } = await supabase.storage
        .from("inventory-receipts")
        .upload(path, receiptFile, { upsert: true });
      if (upErr) {
        setSubmitting(false);
        toast.error("No se pudo subir la foto del recibo", { description: upErr.message });
        return;
      }
      finalReceiptUrl = supabase.storage.from("inventory-receipts").getPublicUrl(path).data.publicUrl;
    }

    const payload = {
      name,
      category_id: categoryId || null,
      type_id: typeId || null,
      responsible_id: responsibleId || null,
      size_id: sizeId || null,
      location: location || null,
      stock_quantity: Number(stockQuantity) || 0,
      min_stock: minStock ? Number(minStock) : null,
      receipt_photo_url: finalReceiptUrl,
    };
    const { error } = editing
      ? await supabase.from("inventory_items").update(payload).eq("id", editing.id)
      : await supabase.from("inventory_items").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el ítem", { description: error.message });
      return;
    }
    toast.success(editing ? "Ítem actualizado" : "Ítem creado");
    setFormOpen(false);
    fetchAll();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("inventory_items").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Ítem eliminado");
      fetchAll();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Elementos de dotación disponibles, su ubicación física y existencias.
        </p>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => setCatalogDialog("categoria")}>
              <Shapes className="h-3.5 w-3.5" />
              Categoría
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCatalogDialog("tipo")}>
              <Boxes className="h-3.5 w-3.5" />
              Tipo
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCatalogDialog("responsable")}>
              <Users className="h-3.5 w-3.5" />
              Responsable
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCatalogDialog("talla")}>
              <Tags className="h-3.5 w-3.5" />
              Talla/Referencia
            </Button>
            <Button size="sm" variant="outline" onClick={() => setCatalogDialog("novedad")}>
              <AlertCircle className="h-3.5 w-3.5" />
              Novedades
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo ítem
            </Button>
          </div>
        )}
      </div>

      {!loading && items.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <Label className="text-xs text-muted-foreground">Filtrar por tipo</Label>
          <div className="w-56">
            <Select value={typeFilter || NONE} onValueChange={(v) => setTypeFilter(v === NONE ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Todos los tipos" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Todos</SelectItem>
                {types.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {typeFilter && (
            <Button type="button" size="sm" variant="ghost" onClick={() => setTypeFilter("")}>
              Limpiar
            </Button>
          )}
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay ítems de inventario registrados.</p>
      ) : filteredItems.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          Ningún ítem coincide con el tipo seleccionado.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Ítem</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Talla</TableHead>
              <TableHead>Responsable</TableHead>
              <TableHead>Ubicación</TableHead>
              <TableHead>Stock</TableHead>
              {canManage && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredItems.map((item) => (
              <TableRow key={item.id}>
                <TableCell className="font-medium">{item.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {categoriesMap.get(item.category_id ?? "") ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {typesMap.get(item.type_id ?? "") ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {sizesMap.get(item.size_id ?? "") ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {responsiblesMap.get(item.responsible_id ?? "") ?? "—"}
                </TableCell>
                <TableCell className="text-sm text-muted-foreground">{item.location ?? "—"}</TableCell>
                <TableCell>
                  <Badge
                    variant={
                      item.min_stock != null && item.stock_quantity <= item.min_stock ? "destructive" : "success"
                    }
                  >
                    {item.stock_quantity}
                  </Badge>
                </TableCell>
                {canManage && (
                  <TableCell>
                    <div className="flex gap-1">
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(item)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(item)}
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
        <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar ítem de inventario" : "Nuevo ítem de inventario"}</DialogTitle>
            <DialogDescription>
              Registra el elemento de dotación con su categoría, tipo, talla, responsable y existencias.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Nombre del ítem (tipo de inventario)</Label>
              <Select
                value={typeId || NONE}
                onValueChange={(v) => {
                  if (v === NONE) {
                    setTypeId("");
                    setName("");
                    setCategoryId("");
                  } else {
                    const tipo = types.find((t) => t.id === v);
                    setTypeId(v);
                    setName(tipo?.name ?? "");
                    setCategoryId(tipo?.category_id ?? "");
                  }
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo de inventario" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {types.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Categoría</Label>
                <Select value={categoryId || NONE} onValueChange={(v) => setCategoryId(v === NONE ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona" />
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
                <Label>Talla/Referencia</Label>
                <Select value={sizeId || NONE} onValueChange={(v) => setSizeId(v === NONE ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {sizes.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                        {s.color ? ` - ${s.color}` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Responsable</Label>
                <Select value={responsibleId || NONE} onValueChange={(v) => setResponsibleId(v === NONE ? "" : v)}>
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {responsibles.map((r) => (
                      <SelectItem key={r.id} value={r.id}>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-2">
              <Label htmlFor="size-desc">Descripción de la talla</Label>
              <Input
                id="size-desc"
                disabled
                readOnly
                value={selectedSize?.descripcion ?? ""}
                placeholder="Se muestra al seleccionar una talla/referencia"
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="item-location">Ubicación física</Label>
              <Input
                id="item-location"
                placeholder="Ej. Bodega principal, estante 3"
                value={location}
                onChange={(e) => setLocation(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="item-stock">Cantidad en stock</Label>
                <Input
                  id="item-stock"
                  type="number"
                  min="0"
                  value={stockQuantity}
                  onChange={(e) => setStockQuantity(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="item-min-stock">Stock mínimo (opcional)</Label>
                <Input
                  id="item-min-stock"
                  type="number"
                  min="0"
                  value={minStock}
                  onChange={(e) => setMinStock(e.target.value)}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Foto del recibo de stock</Label>
              {(receiptPhotoUrl || receiptFile) ? (
                <div className="relative w-fit">
                  <img
                    src={receiptFile ? URL.createObjectURL(receiptFile) : receiptPhotoUrl ?? ""}
                    alt="Foto del recibo"
                    className="h-32 rounded-lg border border-border object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => { setReceiptFile(null); setReceiptPhotoUrl(null); }}
                    className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ) : (
                <div className="flex flex-wrap items-center gap-2">
                  <CameraCaptureButton onCapture={(f) => setReceiptFile(f)} label="Tomar foto" />
                  <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input p-3 text-sm text-muted-foreground hover:bg-accent">
                    <Upload className="h-4 w-4" />
                    Subir archivo
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setReceiptFile(e.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>
              )}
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

      <Dialog open={!!catalogDialog} onOpenChange={(open) => !open && setCatalogDialog(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {catalogDialog === "categoria" && "Categorías de inventario"}
              {catalogDialog === "tipo" && "Tipos de inventario"}
              {catalogDialog === "responsable" && "Responsables de inventario"}
              {catalogDialog === "talla" && "Talla/Referencia"}
              {catalogDialog === "novedad" && "Novedades de dotación"}
            </DialogTitle>
            <DialogDescription>Gestiona esta tabla maestra sin salir de Dotación.</DialogDescription>
          </DialogHeader>
          {catalogDialog === "categoria" && (
            <InventoryCategoriesPanel moduleKey="personal" submoduleKey="dotacion" />
          )}
          {catalogDialog === "tipo" && (
            <InventoryItemTypesPanel moduleKey="personal" submoduleKey="dotacion" />
          )}
          {catalogDialog === "responsable" && (
            <MasterCatalogPanel
              table="inventory_responsibles"
              title="Responsable de inventario"
              description="Persona o área encargada de custodiar el inventario."
              hasCode={false}
              allowedRoles={CAN_MANAGE_INVENTORY}
              moduleKey="personal"
              submoduleKey="dotacion"
            />
          )}
          {catalogDialog === "talla" && (
            <GarmentSizesPanel moduleKey="personal" submoduleKey="dotacion" />
          )}
          {catalogDialog === "novedad" && (
            <MasterCatalogPanel
              table="uniform_issue_types"
              title="Novedades de dotación"
              description="Motivos para registrar entregas manuales/adicionales (ej. Daño, Pérdida, Cambio de talla)."
              hasCode={false}
              allowedRoles={CAN_MANAGE_INVENTORY}
              moduleKey="personal"
              submoduleKey="dotacion"
            />
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar ítem?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}" del inventario.</AlertDialogDescription>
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
