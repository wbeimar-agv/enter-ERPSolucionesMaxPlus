import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Loader2, PenLine, Camera, X } from "lucide-react";
import type { GarmentSize, InventoryItem, UniformDelivery } from "@/lib/types";

interface SignDeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  delivery: UniformDelivery | null;
  defaultName: string;
  onSigned: () => void;
}

const NONE = "none";

export function SignDeliveryDialog({
  open,
  onOpenChange,
  delivery,
  defaultName,
  onSigned,
}: SignDeliveryDialogProps) {
  const [signedByName, setSignedByName] = useState(defaultName);
  const [signature, setSignature] = useState<string | null>(null);
  const [deliveredDate, setDeliveredDate] = useState<string>(new Date().toISOString().slice(0, 10));
  const [submitting, setSubmitting] = useState(false);

  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [sizes, setSizes] = useState<GarmentSize[]>([]);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [selectedSizeId, setSelectedSizeId] = useState("");
  const [quantity, setQuantity] = useState("1");

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);

  useEffect(() => {
    setSignedByName(defaultName);
  }, [defaultName, delivery]);

  useEffect(() => {
    if (!open) return;
    setSelectedItemId("");
    setSelectedSizeId("");
    setQuantity("1");
    setPhotoFile(null);
    setPhotoPreview(null);
    setSignature(null);
    setDeliveredDate(new Date().toISOString().slice(0, 10));
    Promise.all([
      supabase.from("inventory_items").select("*").eq("status", "activo").order("name"),
      supabase.from("garment_sizes").select("*").eq("status", "activo").order("name"),
    ]).then(([itemsRes, sizesRes]) => {
      setInventoryItems(itemsRes.data ?? []);
      setSizes(sizesRes.data ?? []);
    });
  }, [open]);

  const filteredItems = selectedSizeId
    ? inventoryItems.filter((i) => i.size_id === selectedSizeId || !i.size_id)
    : inventoryItems;
  const selectedItem = inventoryItems.find((i) => i.id === selectedItemId);

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setPhotoFile(file);
    setPhotoPreview(URL.createObjectURL(file));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!delivery || !signature) {
      toast.error("Debes dibujar tu firma antes de continuar");
      return;
    }
    if (selectedItem && Number(quantity) > selectedItem.stock_quantity) {
      toast.error("Stock insuficiente", {
        description: `Disponible: ${selectedItem.stock_quantity}, solicitado: ${quantity}`,
      });
      return;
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

    const { error } = await supabase
      .from("uniform_deliveries")
      .update({
        status: "entregada",
        delivered_date: deliveredDate,
        signature_data: signature,
        signed_by_name: signedByName,
        signed_at: new Date().toISOString(),
        inventory_item_id: selectedItemId || null,
        quantity: Number(quantity) || 1,
        photo_url: photoUrl,
      })
      .eq("id", delivery.id);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la firma", { description: error.message });
      return;
    }
    toast.success("Recibido de dotación firmado");
    onOpenChange(false);
    onSigned();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto border-module-border">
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
          <div className="space-y-2 rounded-lg border border-module-border bg-module-soft p-3">
            <Label>Elemento de inventario (opcional)</Label>
            <div className="grid grid-cols-2 gap-2">
              <Select value={selectedSizeId || NONE} onValueChange={(v) => setSelectedSizeId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Talla" />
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
              <Select value={selectedItemId || NONE} onValueChange={(v) => setSelectedItemId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Ítem" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin descontar inventario</SelectItem>
                  {filteredItems.map((i) => (
                    <SelectItem key={i.id} value={i.id}>
                      {i.name} (stock: {i.stock_quantity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {selectedItemId && (
              <div className="space-y-1">
                <Label htmlFor="delivery-quantity" className="text-xs">
                  Cantidad a descontar
                </Label>
                <Input
                  id="delivery-quantity"
                  type="number"
                  min="1"
                  max={selectedItem?.stock_quantity}
                  value={quantity}
                  onChange={(e) => setQuantity(e.target.value)}
                  className="h-8"
                />
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="signed-by-name">Nombre de quien firma</Label>
            <Input
              id="signed-by-name"
              required
              value={signedByName}
              onChange={(e) => setSignedByName(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="delivered-date">Fecha de entrega</Label>
            <Input
              id="delivered-date"
              type="date"
              required
              value={deliveredDate}
              onChange={(e) => setDeliveredDate(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label>Foto de la entrega (opcional)</Label>
            {photoPreview ? (
              <div className="relative w-fit">
                <img src={photoPreview} alt="Foto de la entrega" className="h-32 rounded-lg border border-module-border object-cover" />
                <button
                  type="button"
                  onClick={() => {
                    setPhotoFile(null);
                    setPhotoPreview(null);
                  }}
                  className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-3 text-sm text-muted-foreground hover:bg-module-soft">
                <Camera className="h-4 w-4 text-module" />
                Tomar o subir foto
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={handlePhotoChange}
                />
              </label>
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
