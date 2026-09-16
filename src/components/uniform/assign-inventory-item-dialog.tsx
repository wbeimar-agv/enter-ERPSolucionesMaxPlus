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
import { Loader2, PackagePlus, Plus, X } from "lucide-react";
import type { GarmentSize, InventoryItem, InventoryItemType, UniformDelivery } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  delivery: UniformDelivery | null;
  onSaved: () => void;
}

interface DeliveryItemDraft {
  key: string;
  type_id: string;
  size_id: string;
  inventory_item_id: string;
  quantity: string;
}

const NONE = "none";
let itemKeySeq = 0;
const nextKey = () => `ditem-${Date.now()}-${itemKeySeq++}`;

export function AssignInventoryItemDialog({ open, onOpenChange, delivery, onSaved }: Props) {
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryTypes, setInventoryTypes] = useState<InventoryItemType[]>([]);
  const [sizes, setSizes] = useState<GarmentSize[]>([]);
  const [deliveryItems, setDeliveryItems] = useState<DeliveryItemDraft[]>([]);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDeliveryItems([]);
    Promise.all([
      supabase.from("inventory_items").select("*").eq("status", "activo").order("name"),
      supabase.from("inventory_item_types").select("*").eq("status", "activo").order("name"),
      supabase.from("garment_sizes").select("*").eq("status", "activo").order("name"),
    ]).then(([itemsRes, typesRes, sizesRes]) => {
      setInventoryItems(itemsRes.data ?? []);
      setInventoryTypes(typesRes.data ?? []);
      setSizes(sizesRes.data ?? []);
    });
    // Load existing assigned items from the join table.
    if (delivery?.id) {
      supabase
        .from("uniform_delivery_items")
        .select("id, inventory_item_id, quantity")
        .eq("delivery_id", delivery.id)
        .then(({ data }) => {
          if (data && data.length > 0) {
            // Resolve each inventory_item_id to its type_id and size_id.
            Promise.all(
              (data as { id: string; inventory_item_id: string; quantity: number }[]).map((row) =>
                supabase
                  .from("inventory_items")
                  .select("id, type_id, size_id, name")
                  .eq("id", row.inventory_item_id)
                  .maybeSingle()
                  .then(({ data: item }) => ({
                    key: row.id,
                    type_id: (item as { type_id?: string } | null)?.type_id ?? "",
                    size_id: (item as { size_id?: string } | null)?.size_id ?? "",
                    inventory_item_id: row.inventory_item_id,
                    quantity: String(row.quantity),
                  }))
              )
            ).then((drafts) => {
              setDeliveryItems(drafts.filter((d) => d.inventory_item_id));
            });
          }
        });
    }
  }, [open, delivery?.id]);

  const itemsMap = new Map(inventoryItems.map((i) => [i.id, i]));

  const getFilteredItems = (draft: DeliveryItemDraft): InventoryItem[] => {
    let items = inventoryItems;
    if (draft.type_id) items = items.filter((i) => i.type_id === draft.type_id);
    if (draft.size_id) items = items.filter((i) => i.size_id === draft.size_id || !i.size_id);
    return items;
  };

  const handleTypeChange = (key: string, typeId: string) => {
    const draft = deliveryItems.find((it) => it.key === key);
    if (!draft) return;
    const filtered = inventoryItems.filter((i) => i.type_id === typeId);
    const autoItemId = filtered.length === 1 ? filtered[0].id : "";
    updateDraft(key, { type_id: typeId, size_id: "", inventory_item_id: autoItemId });
  };

  const handleSizeChange = (key: string, sizeId: string) => {
    const draft = deliveryItems.find((it) => it.key === key);
    if (!draft) return;
    const filtered = getFilteredItems({ ...draft, size_id: sizeId });
    const autoItemId = filtered.length === 1 ? filtered[0].id : "";
    updateDraft(key, { size_id: sizeId, inventory_item_id: autoItemId });
  };

  const addDraft = () =>
    setDeliveryItems((prev) => [...prev, { key: nextKey(), type_id: "", size_id: "", inventory_item_id: "", quantity: "1" }]);

  const updateDraft = (key: string, patch: Partial<DeliveryItemDraft>) =>
    setDeliveryItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const removeDraft = (key: string) =>
    setDeliveryItems((prev) => prev.filter((it) => it.key !== key));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery) return;

    const validItems = deliveryItems.filter((it) => it.inventory_item_id);
    for (const it of validItems) {
      const item = itemsMap.get(it.inventory_item_id);
      const qty = Number(it.quantity) || 1;
      if (item && qty > item.stock_quantity) {
        toast.error("Stock insuficiente", {
          description: `${item.name}: disponible ${item.stock_quantity}, solicitado ${qty}`,
        });
        return;
      }
    }

    setSubmitting(true);

    // Delete existing items, then insert the new set.
    await supabase.from("uniform_delivery_items").delete().eq("delivery_id", delivery.id);

    if (validItems.length > 0) {
      const rows = validItems.map((it) => ({
        delivery_id: delivery.id,
        inventory_item_id: it.inventory_item_id,
        quantity: Number(it.quantity) || 1,
      }));
      const { error: insertError } = await supabase.from("uniform_delivery_items").insert(rows);
      if (insertError) {
        setSubmitting(false);
        toast.error("No se pudo asignar los ítems", { description: insertError.message });
        return;
      }
    }

    // Update items_description on the delivery for display.
    const itemsDescription = validItems.length > 0
      ? validItems.map((it) => {
          const item = itemsMap.get(it.inventory_item_id);
          return `${item?.name ?? "Ítem"} x${it.quantity}`;
        }).join(", ")
      : null;

    await supabase
      .from("uniform_deliveries")
      .update({ items_description: itemsDescription })
      .eq("id", delivery.id);

    setSubmitting(false);
    toast.success(validItems.length > 0 ? `${validItems.length} ítem(s) asignado(s)` : "Ítems removidos");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PackagePlus className="h-5 w-5" />
            Asignar ítems de inventario
          </DialogTitle>
          <DialogDescription>
            Selecciona los elementos de inventario que se entregarán (camisa, pantalón, zapatos, etc.).
            Al firmar el empleado por enlace, el stock se descontará automáticamente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label>Elementos a entregar</Label>
              <Button type="button" size="sm" variant="outline" onClick={addDraft}>
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </Button>
            </div>
            {deliveryItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Agrega los elementos de dotación que se entregarán al empleado.
              </p>
            ) : (
              <div className="space-y-2">
                {deliveryItems.map((it) => {
                  const filtered = getFilteredItems(it);
                  const item = itemsMap.get(it.inventory_item_id);
                  return (
                    <div key={it.key} className="space-y-2 rounded-md border border-border bg-muted/40 p-2">
                      <div className="flex items-center gap-2">
                        <Select
                          value={it.type_id || NONE}
                          onValueChange={(v) => handleTypeChange(it.key, v === NONE ? "" : v)}
                        >
                          <SelectTrigger className="h-8 flex-1 text-sm">
                            <SelectValue placeholder="1. Tipo" />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value={NONE}>Sin definir</SelectItem>
                            {inventoryTypes.map((t) => (
                              <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        <Select
                          value={it.size_id || NONE}
                          onValueChange={(v) => handleSizeChange(it.key, v === NONE ? "" : v)}
                          disabled={!it.type_id}
                        >
                          <SelectTrigger className="h-8 flex-1 text-sm">
                            <SelectValue placeholder="2. Talla" />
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
                      <div className="flex items-center gap-2">
                        {filtered.length === 1 ? (
                          <div className="flex h-8 flex-1 items-center rounded-md border border-input bg-background px-3 text-sm font-medium">
                            {filtered[0].name}
                          </div>
                        ) : (
                          <Select
                            value={it.inventory_item_id || NONE}
                            onValueChange={(v) => updateDraft(it.key, { inventory_item_id: v === NONE ? "" : v })}
                            disabled={!it.type_id}
                          >
                            <SelectTrigger className="h-8 flex-1 text-sm">
                              <SelectValue placeholder={it.type_id ? "3. Ítem" : "Selecciona tipo"} />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>Sin definir</SelectItem>
                              {filtered.map((i) => (
                                <SelectItem key={i.id} value={i.id}>
                                  {i.name} (stock: {i.stock_quantity})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                        <Input
                          type="number"
                          min="1"
                          max={item?.stock_quantity}
                          value={it.quantity}
                          onChange={(e) => updateDraft(it.key, { quantity: e.target.value })}
                          className="h-8 w-20 text-sm"
                          placeholder="Cant."
                        />
                        {item && (
                          <Badge variant={item.stock_quantity >= (Number(it.quantity) || 1) ? "success" : "destructive"} className="shrink-0 text-xs">
                            {item.stock_quantity}
                          </Badge>
                        )}
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => removeDraft(it.key)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar ítems
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
