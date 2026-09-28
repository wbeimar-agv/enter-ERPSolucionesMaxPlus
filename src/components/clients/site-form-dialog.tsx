import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2 } from "lucide-react";
import type { Client, ClientSite } from "@/lib/types";

interface SiteFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: Client | null;
  /** When provided, the dialog operates in edit mode for this site. */
  site?: ClientSite | null;
  onSaved: () => void;
}

export function SiteFormDialog({ open, onOpenChange, client, site, onSaved }: SiteFormDialogProps) {
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const isEdit = !!site;

  useEffect(() => {
    if (open) {
      setName(site?.name ?? "");
      setAddress(site?.address ?? "");
      setCity(site?.city ?? "");
    }
  }, [open, site]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client && !isEdit) return;
    setSubmitting(true);

    if (isEdit && site) {
      const { error } = await supabase
        .from("client_sites")
        .update({ name, address: address || null, city: city || null })
        .eq("id", site.id);
      setSubmitting(false);
      if (error) {
        toast.error("No se pudo actualizar la sede", { description: error.message });
        return;
      }
      toast.success("Sede actualizada");
    } else {
      if (!client) return;
      const { error } = await supabase.from("client_sites").insert({
        client_id: client.id,
        name,
        address: address || null,
        city: city || null,
      });
      setSubmitting(false);
      if (error) {
        toast.error("No se pudo crear la sede", { description: error.message });
        return;
      }
      toast.success("Sede creada");
    }

    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar sede" : "Nueva sede"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Actualiza los datos de la sede."
              : client
              ? `Agrega una sede para ${client.name}.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="site-name">Nombre de la sede</Label>
            <Input id="site-name" required value={name} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="site-address">Dirección</Label>
            <Input id="site-address" value={address} onChange={(e) => setAddress(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="site-city">Ciudad</Label>
            <Input id="site-city" value={city} onChange={(e) => setCity(e.target.value)} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Guardar cambios" : "Crear sede"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
