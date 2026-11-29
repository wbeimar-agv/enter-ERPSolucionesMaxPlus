import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { usePhotoVisado } from "@/hooks/use-photo-visado";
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
import { SignaturePad } from "@/components/shared/signature-pad";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { Loader2, PenLine, X, Plus, Upload } from "lucide-react";
import type { GarmentSize, InventoryItem, InventoryItemType, UniformDelivery } from "@/lib/types";

interface DeliveryItemDraft {
  key: string;
  type_id: string;
  size_id: string;
  inventory_item_id: string;
  quantity: string;
}

interface SignDeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  delivery: UniformDelivery | null;
  defaultName: string;
  onSigned: () => void;
}

const NONE = "none";
let itemKeySeq = 0;
const nextKey = () => `ditem-${Date.now()}-${itemKeySeq++}`;

export function SignDeliveryDialog({
  open,
  onOpenChange,
  delivery,
  defaultName,
  onSigned,
}: SignDeliveryDialogProps) {
  const { visarPhoto } = usePhotoVisado();
  const [signedByName, setSignedByName] = useState(defaultName);
  const [signature, setSignature] = useState<string | null>(null);
  const [deliveredDate, setDeliveredDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [inventoryTypes, setInventoryTypes] = useState<InventoryItemType[]>([]);
  const [sizes, setSizes] = useState<GarmentSize[]>([]);
  const [deliveryItems, setDeliveryItems] = useState<DeliveryItemDraft[]>([]);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    setSignedByName(defaultName);
  }, [defaultName, delivery]);

  useEffect(() => {
    if (!open) return;
    setDeliveryItems([]);
    setPhotoFile(null);
    setPhotoPreview(null);
    setSignature(null);
    setDeliveredDate(new Date().toISOString().slice(0, 10));
    Promise.all([
      supabase.from("inventory_items").select("*").eq("status", "activo").order("name"),
      supabase.from("inventory_item_types").select("*").eq("status", "activo").order("name"),
      supabase.from("garment_sizes").select("*").eq("status", "activo").order("name"),
    ]).then(([itemsRes, typesRes, sizesRes]) => {
      setInventoryItems(itemsRes.data ?? []);
      setInventoryTypes(typesRes.data ?? []);
      setSizes(sizesRes.data ?? []);
    });
  }, [open]);

  const itemsMap = new Map(inventoryItems.map((i) => [i.id, i]));

  const addDeliveryItem = () =>
    setDeliveryItems((prev) => [...prev, { key: nextKey(), type_id: "", size_id: "", inventory_item_id: "", quantity: "1" }]);

  const updateDeliveryItem = (key: string, patch: Partial<DeliveryItemDraft>) =>
    setDeliveryItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const removeDeliveryItem = (key: string) =>
    setDeliveryItems((prev) => prev.filter((it) => it.key !== key));

  // Cascading filter: type → size → available items.
  const getFilteredItems = (draft: DeliveryItemDraft): InventoryItem[] => {
    let items = inventoryItems;
    if (draft.type_id) items = items.filter((i) => i.type_id === draft.type_id);
    if (draft.size_id) items = items.filter((i) => i.size_id === draft.size_id || !i.size_id);
    return items;
  };

  const handleTypeChange = (key: string, typeId: string) => {
    // Reset size and item when type changes; auto-select item if only one match.
    const draft = deliveryItems.find((it) => it.key === key);
    if (!draft) return;
    const filtered = getFilteredItems({ ...draft, type_id: typeId, size_id: "" });
    const autoItemId = filtered.length === 1 ? filtered[0].id : "";
    updateDeliveryItem(key, { type_id: typeId, size_id: "", inventory_item_id: autoItemId });
  };

  const handleSizeChange = (key: string, sizeId: string) => {
    // Reset item when size changes; auto-select if only one match.
    const draft = deliveryItems.find((it) => it.key === key);
    if (!draft) return;
    const filtered = getFilteredItems({ ...draft, size_id: sizeId });
    const autoItemId = filtered.length === 1 ? filtered[0].id : "";
    updateDeliveryItem(key, { size_id: sizeId, inventory_item_id: autoItemId });
  };

  const handlePhoto = async (file: File) => {
    try {
      const blob = await visarPhoto(file, {
        contextLines: [
          signedByName || undefined,
          delivery?.period_label,
          "Dotación",
        ].filter(Boolean),
      });
      const visadoFile = new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
      setPhotoFile(visadoFile);
      setPhotoPreview(URL.createObjectURL(visadoFile));
    } catch {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery || !signature) {
      toast.error("Debes dibujar tu firma antes de continuar");
      return;
    }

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

    let photoUrl: string | null = null;
    if (photoFile) {
      const fileExt = photoFile.name.split(".").pop() || "jpg";
      const filePath = `${delivery.id}-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("uniform-deliveries")
        .upload(filePath, photoFile, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir la foto", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("uniform-deliveries").getPublicUrl(filePath);
      photoUrl = publicUrlData.publicUrl;
    }

    const itemsDescription = validItems.length > 0
      ? validItems.map((it) => {
          const item = itemsMap.get(it.inventory_item_id);
          return `${item?.name ?? "Ítem"} x${it.quantity}`;
        }).join(", ")
      : null;

    const firstItem = validItems[0];

    const { error } = await supabase
      .from("uniform_deliveries")
      .update({
        status: "entregada",
        delivered_date: deliveredDate,
        signature_data: signature,
        signed_by_name: signedByName,
        signed_at: new Date().toISOString(),
        inventory_item_id: firstItem?.inventory_item_id ?? null,
        quantity: firstItem ? Number(firstItem.quantity) || 1 : null,
        items_description: itemsDescription,
        photo_url: photoUrl,
      })
      .eq("id", delivery.id);

    if (error) {
      setSubmitting(false);
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }

    // Subtract stock for each delivery item.
    const stockFailures: string[] = [];
    await Promise.all(
      validItems.map(async (it) => {
        const qty = Number(it.quantity) || 1;
        const { error: rpcError } = await supabase.rpc("adjust_inventory_stock", {
          p_item_id: it.inventory_item_id,
          p_delta: -qty,
        });
        if (rpcError) {
          const item = itemsMap.get(it.inventory_item_id);
          stockFailures.push(item?.name ?? "elemento");
        }
      })
    );

    setSubmitting(false);
    if (stockFailures.length > 0) {
      toast.warning("Recibo firmado pero no se pudo descontar el stock de algunos elementos", {
        description: stockFailures.join(", "),
      });
    } else {
      toast.success("Recibido de dotación firmado y stock actualizado");
    }
    onOpenChange(false);
    onSigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <PenLine className="h-4 w-4 text-module" />
            Firmar recibido de dotación
          </DialogTitle>
          <DialogDescription>
            {delivery ? `Periodo: ${delivery.period_label}. ${delivery.items_description ?? ""}` : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Multiple inventory items with cascading type → size → item → quantity */}
          <div className="space-y-2 rounded-lg border border-module-border bg-module-soft p-3">
            <div className="flex items-center justify-between">
              <Label>Elementos de inventario (opcional)</Label>
              <Button type="button" size="sm" variant="outline" onClick={addDeliveryItem}>
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </Button>
            </div>
            {deliveryItems.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Agrega los elementos entregados para descontarlos del inventario automáticamente.
                Selecciona primero el tipo, luego la talla y la cantidad.
              </p>
            ) : (
              <div className="space-y-2">
                {deliveryItems.map((it) => {
                  const filtered = getFilteredItems(it);
                  const item = itemsMap.get(it.inventory_item_id);
                  return (
                    <div key={it.key} className="space-y-2 rounded-md border border-border bg-background p-2">
                      {/* Row 1: Type + Size */}
                      <div className="flex items-center gap-2">
                        <Select
                          value={it.type_id || NONE}
                          onValueChange={(v) => handleTypeChange(it.key, v === NONE ? "" : v)}
                        >
                          <SelectTrigger className="h-8 flex-1 text-sm">
                            <SelectValue placeholder="1. Tipo de inventario" />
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
                                {s.name}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                      {/* Row 2: Item (auto-selected or manual) + Quantity + Stock + Remove */}
                      <div className="flex items-center gap-2">
                        {filtered.length === 1 ? (
                          <div className="flex h-8 flex-1 items-center rounded-md border border-input bg-muted px-3 text-sm font-medium">
                            {filtered[0].name}
                          </div>
                        ) : (
                          <Select
                            value={it.inventory_item_id || NONE}
                            onValueChange={(v) => updateDeliveryItem(it.key, { inventory_item_id: v === NONE ? "" : v })}
                            disabled={!it.type_id}
                          >
                            <SelectTrigger className="h-8 flex-1 text-sm">
                              <SelectValue placeholder={it.type_id ? "3. Selecciona ítem" : "Selecciona tipo primero"} />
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
                          onChange={(e) => updateDeliveryItem(it.key, { quantity: e.target.value })}
                          className="h-8 w-20 text-sm"
                          placeholder="Cant."
                        />
                        {item && (
                          <Badge variant={item.stock_quantity >= (Number(it.quantity) || 1) ? "success" : "destructive"} className="shrink-0 text-xs">
                            {item.stock_quantity}
                          </Badge>
                        )}
                        <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => removeDeliveryItem(it.key)}>
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>
                      {it.type_id && filtered.length === 0 && (
                        <p className="text-xs text-destructive">No hay ítems en stock para este tipo y talla.</p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="signed-by-name">Nombre de quien firma</Label>
            <Input id="signed-by-name" required value={signedByName} onChange={(e) => setSignedByName(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label htmlFor="delivered-date">Fecha de entrega</Label>
            <Input id="delivered-date" type="date" required value={deliveredDate} onChange={(e) => setDeliveredDate(e.target.value)} />
          </div>

          <div className="space-y-2">
            <Label>Foto de la entrega (opcional)</Label>
            {photoPreview ? (
              <div className="relative w-fit">
                <img src={photoPreview} alt="Foto de la entrega" className="h-32 rounded-lg border border-module-border object-cover" />
                <button
                  type="button"
                  onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}
                  className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <CameraCaptureButton onCapture={handlePhoto} label="Tomar foto" />
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-3 text-sm text-muted-foreground hover:bg-module-soft">
                  <Upload className="h-4 w-4 text-module" />
                  Subir archivo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePhoto(f); }} />
                </label>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label>Firma</Label>
            <SignaturePad onChange={setSignature} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Confirmar recibido
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
