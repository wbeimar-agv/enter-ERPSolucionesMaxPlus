import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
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
import { Loader2, PackagePlus, X } from "lucide-react";
import type { GarmentSize, InventoryItem, InventoryItemType, UniformDelivery } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  delivery: UniformDelivery | null;
  onSaved: () => void;
}

const NONE = "none";

export function AssignInventoryItemDialog({ open, onOpenChange, delivery, onSaved }: Props) {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryTypes, setInventoryTypes] = useState<InventoryItemType[]>([]);
  const [sizes, setSizes] = useState<GarmentSize[]>([]);
  const [typeId, setTypeId] = useState("");
  const [sizeId, setSizeId] = useState("");
  const [itemId, setItemId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTypeId("");
    setSizeId("");
    setItemId("");
    setQuantity(String(delivery?.quantity ?? 1));
    Promise.all([
      supabase.from("inventory_items").select("*").eq("status", "activo").order("name"),
      supabase.from("inventory_item_types").select("*").eq("status", "activo").order("name"),
      supabase.from("garment_sizes").select("*").eq("status", "activo").order("name"),
    ]).then(([itemsRes, typesRes, sizesRes]) => {
      setInventoryItems(itemsRes.data ?? []);
      setInventoryTypes(typesRes.data ?? []);
      setSizes(sizesRes.data ?? []);
    });
    // If delivery already has an item assigned, preload it.
    if (delivery?.inventory_item_id) {
      supabase
        .from("inventory_items")
        .select("*")
        .eq("id", delivery.inventory_item_id)
        .maybeSingle()
        .then(({ data }) => {
          if (data) {
            const item = data as InventoryItem;
            setTypeId(item.type_id ?? "");
            setSizeId(item.size_id ?? "");
            setItemId(item.id);
          }
        });
    }
  }, [open, delivery?.id]);

  const getFilteredItems = (): InventoryItem[] => {
    let items = inventoryItems;
    if (typeId) items = items.filter((i) => i.type_id === typeId);
    if (sizeId) items = items.filter((i) => i.size_id === sizeId || !i.size_id);
    return items;
  };

  const handleTypeChange = (newTypeId: string) => {
    setTypeId(newTypeId);
    setSizeId("");
    setItemId("");
    if (newTypeId) {
      const filtered = inventoryItems.filter((i) => i.type_id === newTypeId);
      if (filtered.length === 1) setItemId(filtered[0].id);
    }
  };

  const handleSizeChange = (newSizeId: string) => {
    setSizeId(newSizeId);
    setItemId("");
    const filtered = getFilteredItems().filter((i) => !newSizeId || i.size_id === newSizeId || !i.size_id);
    if (filtered.length === 1) setItemId(filtered[0].id);
  };

  const filteredItems = getFilteredItems();
  const selectedItem = inventoryItems.find((i) => i.id === itemId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery) return;
    if (!itemId) {
      toast.error("Selecciona un ítem de inventario");
      return;
    }
    const qty = Number(quantity) || 1;
    if (selectedItem && qty > selectedItem.stock_quantity) {
      toast.error("Stock insuficiente", {
        description: `${selectedItem.name}: disponible ${selectedItem.stock_quantity}, solicitado ${qty}`,
      });
      return;
    }
    setSubmitting(true);
    const itemsDescription = `${selectedItem?.name ?? "Ítem"} x${qty}`;
    const { error } = await supabase
      .from("uniform_deliveries")
      .update({
        inventory_item_id: itemId,
        quantity: qty,
        items_description: itemsDescription,
      })
      .eq("id", delivery.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo asignar el ítem", { description: error.message });
      return;
    }
    toast.success("Ítem asignado a la entrega");
    onOpenChange(false);
    onSaved();
  };

  const handleClear = async () => {
    if (!delivery) return;
    setSubmitting(true);
    const { error } = await supabase
      .from("uniform_deliveries")
      .update({ inventory_item_id: null, quantity: 1, items_description: null })
      .eq("id", delivery.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo quitar el ítem", { description: error.message });
      return;
    }
    toast.success("Ítem removido de la entrega");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5" />
            Asignar ítem de inventario
          </DialogTitle>
          <DialogDescription>
            Selecciona el elemento de inventario que se entregará. Al firmar el empleado por enlace,
            el stock se descontará automáticamente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Tipo de inventario</Label>
            <Select value={typeId || NONE} onValueChange={(v) => handleTypeChange(v === NONE ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona el tipo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin definir</SelectItem>
                {inventoryTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Talla / Referencia</Label>
            <Select value={sizeId || NONE} onValueChange={(v) => handleSizeChange(v === NONE ? "" : v)} disabled={!typeId}>
              <SelectTrigger>
                <SelectValue placeholder="Cualquier talla" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Cualquier talla</SelectItem>
                {sizes.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}{s.color ? ` - ${s.color}` : ""}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Ítem</Label>
            {filteredItems.length === 1 ? (
              <div className="flex h-9 items-center justify-between rounded-md border border-input bg-muted px-3 text-sm">
                <span className="font-medium">{filteredItems[0].name}</span>
                <Badge variant={filteredItems[0].stock_quantity > 0 ? "success" : "destructive"} className="text-xs">
                  Stock: {filteredItems[0].stock_quantity}
                </Badge>
              </div>
            ) : (
              <Select value={itemId || NONE} onValueChange={(v) => setItemId(v === NONE ? "" : v)} disabled={!typeId}>
                <SelectTrigger>
                  <SelectValue placeholder={typeId ? "Selecciona el ítem" : "Selecciona tipo primero"} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {filteredItems.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.name} (stock: {i.stock_quantity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="assign-quantity">Cantidad a entregar</Label>
            <Input
              id="assign-quantity"
              type="number"
              min="1"
              max={selectedItem?.stock_quantity}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
            />
            {selectedItem && (
              <p className="text-xs text-muted-foreground">
                Stock disponible: {selectedItem.stock_quantity}
              </p>
            )}
          </div>
          <DialogFooter className="flex-col gap-2 sm:flex-row">
            {delivery?.inventory_item_id && (
              <Button type="button" variant="ghost" className="text-destructive hover:text-destructive" onClick={handleClear} disabled={submitting}>
                <X className="h-4 w-4" />
                Quitar ítem
              </Button>
            )}
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting || !itemId}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Asignar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
