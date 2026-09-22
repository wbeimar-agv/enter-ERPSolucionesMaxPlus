import { useEffect, useMemo, useState } from "react";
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
import { Loader2, Plus, Pencil } from "lucide-react";
import type { Client, InventoryCategory, InventoryItemType, LogbookEntry, LogbookType } from "@/lib/types";

interface LogbookEntryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  logbookTypes: LogbookType[];
  onCreated: () => void;
  editingEntry?: LogbookEntry | null;
}

const NONE = "none";

export function LogbookEntryFormDialog({
  open,
  onOpenChange,
  clients,
  logbookTypes,
  onCreated,
  editingEntry,
}: LogbookEntryFormDialogProps) {
  const { profile } = useAuth();
  const [clientId, setClientId] = useState("");
  const [logbookTypeId, setLogbookTypeId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [inventoryItemTypeId, setInventoryItemTypeId] = useState("");
  const [invCategories, setInvCategories] = useState<InventoryCategory[]>([]);
  const [invItemTypes, setInvItemTypes] = useState<InventoryItemType[]>([]);
  const [evidence, setEvidence] = useState<EvidenceValue | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      if (editingEntry) {
        setClientId(editingEntry.client_id);
        setLogbookTypeId(editingEntry.logbook_type_id);
        setTitle(editingEntry.title);
        setDescription(editingEntry.description ?? "");
        setInventoryItemTypeId(editingEntry.inventory_item_type_id ?? "");
      } else {
        setClientId("");
        setLogbookTypeId("");
        setTitle("");
        setDescription("");
        setInventoryItemTypeId("");
      }
      setEvidence(null);
      // Carga categorías de inventario que aplican para operaciones y sus tipos
      Promise.all([
        supabase
          .from("inventory_categories")
          .select("*")
          .eq("applies_to_operations", true)
          .eq("status", "activo"),
        supabase.from("inventory_item_types").select("*").eq("status", "activo").order("name"),
      ]).then(([catRes, typeRes]) => {
        setInvCategories((catRes.data as InventoryCategory[] | null) ?? []);
        setInvItemTypes((typeRes.data as InventoryItemType[] | null) ?? []);
      });
    }
  }, [open, editingEntry]);

  // Filtra los tipos de inventario cuyas categorías tienen asociado el tipo de
  // bitácora seleccionado (inventory_categories.logbook_type_id).
  const filteredItemTypes = useMemo(() => {
    if (!logbookTypeId) return [];
    const matchingCategoryIds = new Set(
      invCategories
        .filter((c) => c.logbook_type_id === logbookTypeId)
        .map((c) => c.id)
    );
    return invItemTypes.filter((t) => matchingCategoryIds.has(t.category_id ?? ""));
  }, [logbookTypeId, invCategories, invItemTypes]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      toast.error("Selecciona un cliente");
      return;
    }
    if (!logbookTypeId) {
      toast.error("Selecciona un tipo de bitácora");
      return;
    }
    if (!title.trim()) {
      toast.error("Ingresa un título para la novedad");
      return;
    }
    setSubmitting(true);

    const basePayload = {
      client_id: clientId,
      logbook_type_id: logbookTypeId,
      title: title.trim(),
      description: description.trim() || null,
      inventory_item_type_id: inventoryItemTypeId || null,
    };

    if (editingEntry) {
      // ── Edición ──  Al editar se revierte el estado a pendiente: la
      // resolución y validación previas quedan anuladas para que el flujo
      // (resolver → validar) se reinicie desde cero.
      const { error: updateError } = await supabase
        .from("logbook_entries")
        .update({
          ...basePayload,
          status: "pendiente",
          resolution_description: null,
          resolved_at: null,
          resolved_by: null,
          validated_at: null,
          validated_by: null,
          supervisor_comments: null,
          evidence_after_url: null,
          evidence_after_type: null,
        })
        .eq("id", editingEntry.id);

      if (updateError) {
        setSubmitting(false);
        toast.error("No se pudo actualizar la bitácora", { description: updateError.message });
        return;
      }

      // Subir nueva evidencia "antes" si se capturó durante la edición.
      if (evidence) {
        const ext = evidence.file.name.split(".").pop() || (evidence.type === "video" ? "webm" : "jpg");
        const filePath = `${editingEntry.id}-before-${Date.now()}.${ext}`;
        const { error: uploadError } = await supabase.storage
          .from("logbook-evidence")
          .upload(filePath, evidence.file, { upsert: true });
        if (uploadError) {
          setSubmitting(false);
          toast.error("La bitácora se actualizó pero no se pudo subir la evidencia", {
            description: uploadError.message,
          });
          onOpenChange(false);
          onCreated();
          return;
        }
        const { data: publicUrlData } = supabase.storage.from("logbook-evidence").getPublicUrl(filePath);
        await supabase
          .from("logbook_entries")
          .update({
            evidence_before_url: publicUrlData.publicUrl,
            evidence_before_type: evidence.type,
          })
          .eq("id", editingEntry.id);
      }

      setSubmitting(false);
      toast.success("Bitácora actualizada");
      onOpenChange(false);
      onCreated();
      return;
    }

    // ── Creación ──
    const { data: created, error: createError } = await supabase
      .from("logbook_entries")
      .insert({
        ...basePayload,
        reported_by: profile?.id ?? null,
        status: "pendiente",
      })
      .select()
      .single();

    if (createError || !created) {
      setSubmitting(false);
      toast.error("No se pudo crear la bitácora", { description: createError?.message });
      return;
    }

    // Subir la evidencia "antes" si se capturó, y actualizar la fila.
    if (evidence) {
      const ext = evidence.file.name.split(".").pop() || (evidence.type === "video" ? "webm" : "jpg");
      const filePath = `${created.id}-before-${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("logbook-evidence")
        .upload(filePath, evidence.file, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("La bitácora se creó pero no se pudo subir la evidencia", {
          description: uploadError.message,
        });
        onOpenChange(false);
        onCreated();
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("logbook-evidence").getPublicUrl(filePath);
      await supabase
        .from("logbook_entries")
        .update({
          evidence_before_url: publicUrlData.publicUrl,
          evidence_before_type: evidence.type,
        })
        .eq("id", created.id);
    }

    setSubmitting(false);
    toast.success("Bitácora registrada");
    onOpenChange(false);
    onCreated();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            {editingEntry ? <Pencil className="h-4 w-4 text-module" /> : <Plus className="h-4 w-4 text-module" />}
            {editingEntry ? "Editar bitácora" : "Nueva bitácora"}
          </DialogTitle>
          <DialogDescription>
            {editingEntry
              ? "Modifica los datos de la novedad. Disponible incluso si la bitácora ya está validada."
              : "Registra una novedad o necesidad del cliente."}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Cliente</Label>
              <Select value={clientId || NONE} onValueChange={(v) => setClientId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Tipo</Label>
              <Select
                value={logbookTypeId || NONE}
                onValueChange={(v) => {
                  setLogbookTypeId(v === NONE ? "" : v);
                  setInventoryItemTypeId("");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {logbookTypes
                    .filter((t) => t.status === "activo")
                    .map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          {filteredItemTypes.length > 0 && (
            <div className="space-y-2">
              <Label>Tipo de inventario asociado</Label>
              <Select
                value={inventoryItemTypeId || NONE}
                onValueChange={(v) => setInventoryItemTypeId(v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo de inventario" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin asociar</SelectItem>
                  {filteredItemTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Tipos de inventario cuya categoría está asociada a este tipo de bitácora para operaciones.
              </p>
            </div>
          )}
          <div className="space-y-2">
            <Label htmlFor="logbook-title">Título de la novedad</Label>
            <Input
              id="logbook-title"
              required
              placeholder="ej. Goteras en baño del segundo piso"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="logbook-description">Descripción</Label>
            <Textarea
              id="logbook-description"
              rows={3}
              placeholder="Detalla la novedad o necesidad reportada..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>
          <EvidenceCaptureField
            label={editingEntry ? "Nueva evidencia (antes) — opcional" : "Evidencia (antes)"}
            value={evidence}
            onChange={setEvidence}
          />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingEntry ? "Guardar cambios" : "Registrar bitácora"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
