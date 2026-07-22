import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LOYALTY_EVENT_TYPE_LABELS, type ClientLoyaltyEvent, type LoyaltyEventType } from "@/lib/types";
import { Loader2, Phone, Users, StickyNote, RefreshCw, Mail, CheckCircle2, Plus } from "lucide-react";

interface LoyaltyTimelineProps {
  loyaltyPlanId: string;
  events: ClientLoyaltyEvent[];
  profilesMap: Map<string, string>;
  canManage: boolean;
  onSaved: () => void;
}

const EVENT_ICONS: Record<LoyaltyEventType, React.ComponentType<{ className?: string }>> = {
  nota: StickyNote,
  llamada: Phone,
  visita: Users,
  cambio_estado: RefreshCw,
  encuesta_enviada: Mail,
  encuesta_respondida: CheckCircle2,
};

const MANUAL_EVENT_TYPES: LoyaltyEventType[] = ["nota", "llamada", "visita"];

export function LoyaltyTimeline({ loyaltyPlanId, events, profilesMap, canManage, onSaved }: LoyaltyTimelineProps) {
  const [eventType, setEventType] = useState<LoyaltyEventType>("nota");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);

  const handleAddEvent = async () => {
    if (!description.trim()) {
      toast.error("Escribe una descripción para el registro de seguimiento");
      return;
    }
    setSaving(true);
    const { data: userData } = await supabase.auth.getUser();
    const { data: profileRow } = userData.user
      ? await supabase.from("profiles").select("id").eq("id", userData.user.id).maybeSingle()
      : { data: null };

    const { error } = await supabase.from("client_loyalty_events").insert({
      loyalty_plan_id: loyaltyPlanId,
      event_type: eventType,
      description,
      created_by: profileRow?.id ?? null,
    });
    setSaving(false);
    if (error) {
      toast.error("No se pudo registrar el seguimiento", { description: error.message });
      return;
    }
    toast.success("Registro de seguimiento agregado");
    setDescription("");
    onSaved();
  };

  const sortedEvents = [...events].sort(
    (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
  );

  return (
    <div className="space-y-4">
      {canManage && (
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Select value={eventType} onValueChange={(v) => setEventType(v as LoyaltyEventType)}>
              <SelectTrigger className="sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {MANUAL_EVENT_TYPES.map((type) => (
                  <SelectItem key={type} value={type}>
                    {LOYALTY_EVENT_TYPE_LABELS[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <Textarea
              rows={2}
              placeholder="Describe la gestión realizada con el cliente..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="flex-1"
            />
          </div>
          <div className="flex justify-end">
            <Button size="sm" onClick={handleAddEvent} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
              Registrar seguimiento
            </Button>
          </div>
        </div>
      )}

      {sortedEvents.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">Aún no hay registros de seguimiento.</p>
      ) : (
        <div className="space-y-4">
          {sortedEvents.map((event) => {
            const Icon = EVENT_ICONS[event.event_type as LoyaltyEventType] ?? StickyNote;
            return (
              <div key={event.id} className="flex gap-3">
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="flex-1 space-y-1 border-b border-border pb-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="secondary">{LOYALTY_EVENT_TYPE_LABELS[event.event_type as LoyaltyEventType]}</Badge>
                    <span className="text-xs text-muted-foreground">
                      {new Date(event.created_at).toLocaleString("es-CO")}
                      {event.created_by ? ` · ${profilesMap.get(event.created_by) ?? ""}` : ""}
                    </span>
                  </div>
                  <p className="text-sm text-foreground">{event.description}</p>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
