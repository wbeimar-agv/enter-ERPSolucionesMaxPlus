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
import { Loader2, Plus } from "lucide-react";
import { CAN_MANAGE_CLIENTS, type Client, type LogbookType } from "@/lib/types";

interface LogbookEntryFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  logbookTypes: LogbookType[];
  currentJobPositionId: string | null;
  onCreated: () => void;
}

const NONE = "none";

export function LogbookEntryFormDialog({
  open,
  onOpenChange,
  clients,
  logbookTypes,
  currentJobPositionId,
  onCreated,
}: LogbookEntryFormDialogProps) {
  const { profile } = useAuth();
  const [clientId, setClientId] = useState("");
  const [logbookTypeId, setLogbookTypeId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<EvidenceValue | null>(null);
  const [jobPositionNames, setJobPositionNames] = useState<Map<string, string>>(new Map());
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setClientId("");
      setLogbookTypeId("");
      setTitle("");
      setDescription("");
      setEvidence(null);
    }
  }, [open]);

  // Nombres de cargos para anotar en el selector qué tipos no puede registrar.
  useEffect(() => {
    if (!open) return;
    supabase
      .from("job_positions")
      .select("id, name")
      .then(({ data }) => {
        setJobPositionNames(new Map((data ?? []).map((j) => [j.id, j.name] as [string, string])));
      });
  }, [open]);

  const canRegisterAny = profile ? CAN_MANAGE_CLIENTS.includes(profile.role) : false;
  const canRegisterType = (t: LogbookType) => {
    if (canRegisterAny) return true;
    if (!t.registrant_job_position_id) return false;
    return t.registrant_job_position_id === currentJobPositionId;
  };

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

    // 1) Crear la bitácora (sin evidencia aún) para obtener el id.
    const { data: created, error: createError } = await supabase
      .from("logbook_entries")
      .insert({
        client_id: clientId,
        logbook_type_id: logbookTypeId,
        title: title.trim(),
        description: description.trim() || null,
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

    // 2) Subir la evidencia "antes" si se capturó, y actualizar la fila.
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
            <Plus className="h-4 w-4 text-module" />
            Nueva bitácora
          </DialogTitle>
          <DialogDescription>Registra una novedad o necesidad del cliente.</DialogDescription>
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
              <Select value={logbookTypeId || NONE} onValueChange={(v) => setLogbookTypeId(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un tipo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>—</SelectItem>
                  {logbookTypes
                    .filter((t) => t.status === "activo")
                    .map((t) => {
                      const allowed = canRegisterType(t);
                      const cargoName = t.registrant_job_position_id
                        ? jobPositionNames.get(t.registrant_job_position_id) ?? "—"
                        : null;
                      const note = !allowed
                        ? cargoName
                          ? ` · Solo puede registrar: ${cargoName}`
                          : " · Solo personal administrativo"
                        : "";
                      return (
                        <SelectItem key={t.id} value={t.id} disabled={!allowed}>
                          {t.name}
                          {note}
                        </SelectItem>
                      );
                    })}
                </SelectContent>
              </Select>
            </div>
          </div>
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
          <EvidenceCaptureField label="Evidencia (antes)" value={evidence} onChange={setEvidence} />
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar bitácora
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
