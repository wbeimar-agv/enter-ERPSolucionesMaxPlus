import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { EvidenceCaptureField, type EvidenceValue } from "@/components/logbook/evidence-capture-field";
import { Loader2, Plus, Trash2, CheckCircle2 } from "lucide-react";
import type { InventoryItem, LogbookEntry, LogbookType } from "@/lib/types";

interface ResolveLogbookDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry: LogbookEntry | null;
  logbookType: LogbookType | null;
  onResolved: () => void;
}

interface MaterialLine {
  inventory_item_id: string;
  quantity: number;
}

const NONE = "none";

export function ResolveLogbookDialog({
  open,
  onOpenChange,
  entry,
  logbookType,
  onResolved,
}: ResolveLogbookDialogProps) {
  const { profile } = useAuth();
  const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
  const [resolutionDescription, setResolutionDescription] = useState("");
  const [materials, setMaterials] = useState<MaterialLine[]>([]);
  const [selectedItemId, setSelectedItemId] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [evidence, setEvidence] = useState<EvidenceValue | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setResolutionDescription("");
    setMaterials([]);
    setSelectedItemId("");
    setQuantity("1");
    setEvidence(null);
    // Si la bitácora tiene un tipo de inventario asociado, se filtran los
    // ítems de inventario por ese tipo; si no, se muestran todos.
    let query = supabase
      .from("inventory_items")
      .select("*")
      .eq("status", "activo");
    if (entry?.inventory_item_type_id) {
      query = query.eq("type_id", entry.inventory_item_type_id);
    }
    query.order("name").then(({ data, error }) => {
      if (error) {
        toast.error("No se pudo cargar el inventario", { description: error.message });
      }
      setInventoryItems(data ?? []);
    });
  }, [open, entry?.id, entry?.inventory_item_type_id]);

  if (!entry || !logbookType) return null;

  const itemsMap = new Map(inventoryItems.map((i) => [i.id, i]));

  const addMaterial = () => {
    if (!selectedItemId) {
      toast.error("Selecciona un material");
      return;
    }
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty <= 0) {
      toast.error("Ingresa una cantidad válida");
      return;
    }
    const item = itemsMap.get(selectedItemId);
    if (!item) return;
    const existing = materials.find((m) => m.inventory_item_id === selectedItemId);
    const total = (existing?.quantity ?? 0) + qty;
    if (total > item.stock_quantity) {
      toast.error("Stock insuficiente", {
        description: `Disponible: ${item.stock_quantity}, solicitado total: ${total}`,
      });
      return;
    }
    setMaterials((prev) =>
      existing
        ? prev.map((m) => (m.inventory_item_id === selectedItemId ? { ...m, quantity: total } : m))
        : [...prev, { inventory_item_id: selectedItemId, quantity: qty }]
    );
    setSelectedItemId("");
    setQuantity("1");
  };

  const removeMaterial = (itemId: string) => {
    setMaterials((prev) => prev.filter((m) => m.inventory_item_id !== itemId));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resolutionDescription.trim()) {
      toast.error("Describe la solución aplicada");
      return;
    }
    setSubmitting(true);

    let evidenceAfterUrl: string | null = null;
    let evidenceAfterType: "foto" | "video" | null = null;
    if (evidence) {
      const ext = evidence.file.name.split(".").pop() || (evidence.type === "video" ? "webm" : "jpg");
      const filePath = `${entry.id}-after-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("logbook-evidence")
        .upload(filePath, evidence.file, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir la evidencia", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("logbook-evidence").getPublicUrl(filePath);
      evidenceAfterUrl = publicUrlData.publicUrl;
      evidenceAfterType = evidence.type;
    }

    // 1) Insertar los materiales usados (el trigger descuenta el stock del inventario).
    if (materials.length > 0) {
      const { error: materialsError } = await supabase.from("logbook_entry_materials").insert(
        materials.map((m) => ({
          logbook_entry_id: entry.id,
          inventory_item_id: m.inventory_item_id,
          quantity_used: m.quantity,
        }))
      );
      if (materialsError) {
        setSubmitting(false);
        toast.error("No se pudieron registrar los materiales usados", { description: materialsError.message });
        return;
      }
    }

    // 2) Marcar la bitácora como resuelta (queda pendiente de validación si el tipo lo requiere).
    const { error } = await supabase
      .from("logbook_entries")
      .update({
        status: "resuelta",
        resolution_description: resolutionDescription.trim(),
        evidence_after_url: evidenceAfterUrl,
        evidence_after_type: evidenceAfterType,
        resolved_by: profile?.employee_id ?? null,
        resolved_at: new Date().toISOString(),
      })
      .eq("id", entry.id);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la resolución", { description: error.message });
      return;
    }
    toast.success(
      logbookType.requires_supervisor_validation
        ? "Resolución registrada. Queda pendiente de validación del supervisor."
        : "Bitácora resuelta"
    );
    onOpenChange(false);
    onResolved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 text-module" />
            Resolver bitácora
          </DialogTitle>
          <DialogDescription>{entry.description || entry.title || "Novedad"}</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          {entry.description && (
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs font-medium uppercase text-muted-foreground">Novedad reportada</p>
              <p className="mt-1 whitespace-pre-wrap text-sm">{entry.description}</p>
            </div>
          )}
          {entry.evidence_before_url && (
            <div className="rounded-lg border border-border p-3">
              <p className="text-xs font-medium uppercase text-muted-foreground">Evidencia (antes)</p>
              {entry.evidence_before_type === "video" ? (
                <video
                  src={entry.evidence_before_url}
                  controls
                  className="mt-2 h-40 w-full rounded-lg border border-border bg-black object-contain"
                />
              ) : (
                <img
                  src={entry.evidence_before_url}
                  alt="Evidencia antes"
                  className="mt-2 h-40 w-full rounded-lg border border-border object-cover"
                />
              )}
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="resolution-description">Descripción de la solución</Label>
            <Textarea
              id="resolution-description"
              rows={3}
              required
              placeholder="Explica cómo se resolvió la novedad..."
              value={resolutionDescription}
              onChange={(e) => setResolutionDescription(e.target.value)}
            />
          </div>

          <div className="space-y-2 rounded-lg border border-module-border bg-module-soft p-3">
            <Label>Materiales / recursos usados (opcional)</Label>
            <div className="grid grid-cols-[1fr_auto_auto] gap-2">
              <Select value={selectedItemId || NONE} onValueChange={(v) => setSelectedItemId(v === NONE ? "" : v)}>
                <SelectTrigger className="h-9">
                  <SelectValue placeholder="Selecciona un ítem" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin material</SelectItem>
                  {inventoryItems.map((i) => (
                    <SelectItem key={i.id} value={i.id} disabled={i.stock_quantity <= 0}>
                      {i.name} (stock: {i.stock_quantity})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Input
                type="number"
                min={1}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className="h-9 w-20"
              />
              <Button type="button" size="sm" variant="outline" className="h-9" onClick={addMaterial}>
                <Plus className="h-4 w-4" />
              </Button>
            </div>
            {materials.length > 0 && (
              <ul className="mt-2 space-y-1">
                {materials.map((m) => {
                  const item = itemsMap.get(m.inventory_item_id);
                  return (
                    <li
                      key={m.inventory_item_id}
                      className="flex items-center justify-between rounded-md border border-border bg-background px-2 py-1 text-sm"
                    >
                      <span>
                        {item?.name ?? "—"} · <strong>{m.quantity}</strong>
                        {item ? ` / stock ${item.stock_quantity}` : ""}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        className="h-6 w-6 text-destructive hover:text-destructive"
                        onClick={() => removeMaterial(m.inventory_item_id)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
            <p className="text-xs text-muted-foreground">
              {entry.inventory_item_type_id
                ? "Ítems filtrados según el tipo de inventario asociado a la bitácora. El stock se descuenta al guardar."
                : "El stock se descuenta automáticamente del inventario al guardar."}
            </p>
          </div>

          <EvidenceCaptureField
            label="Evidencia de la solución (después)"
            value={evidence}
            onChange={setEvidence}
            visadoContext={[
              logbookType?.name,
              entry?.description?.slice(0, 60),
            ].filter(Boolean)}
          />

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Guardar resolución
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
