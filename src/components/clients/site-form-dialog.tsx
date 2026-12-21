import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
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
import { Loader2 } from "lucide-react";
import { SiteGeofenceMap } from "@/components/shared/site-geofence-map";
import { PlaceSearch } from "@/components/shared/place-search";
import { coordsFromMapsLink, reverseGeocode, type PlaceResult } from "@/lib/geocode";
import type { Client, ClientSite, City } from "@/lib/types";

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
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [radius, setRadius] = useState(100);
  const [contactName, setContactName] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactWhatsapp, setContactWhatsapp] = useState("");
  const [alertsOnAbsence, setAlertsOnAbsence] = useState(false);
  const [requiresSelfie, setRequiresSelfie] = useState(true);
  const [active, setActive] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [mapsLink, setMapsLink] = useState("");
  const [resolvingLink, setResolvingLink] = useState(false);
  const [cities, setCities] = useState<City[]>([]);

  const isEdit = !!site;
  const clientLocationUrl = client?.location_url ?? null;
  const clientAddress = client?.address ?? null;

  // Sesgo geográfico para el autocompletado: coordenadas actuales o centro de
  // Colombia por defecto, para que Photon priorice resultados locales.
  const searchNear = useMemo<{ latitude: number; longitude: number }>(
    () =>
      latitude != null && longitude != null
        ? { latitude, longitude }
        : { latitude: 4.711, longitude: -74.0721 },
    [latitude, longitude]
  );

  const handlePlaceSelect = (place: PlaceResult) => {
    setLatitude(place.latitude);
    setLongitude(place.longitude);
    const addr = [place.housenumber, place.street].filter(Boolean).join(" ");
    if (addr) setAddress(addr);
    else if (place.name && place.name !== place.city) setAddress(place.name);
    if (place.city) setCity(place.city);
  };

  // Opciones del list box de ciudad: ciudades de la tabla maestra + la ciudad
  // actual si no está en la lista (para geocoding o datos previos).
  const cityOptions = useMemo(() => {
    const names = new Set(cities.map((c) => c.name));
    const extra: City[] =
      city && !names.has(city)
        ? [{ id: "__current", name: city, company_id: "", department_id: null, status: "activo", created_at: "" } as City]
        : [];
    return [...extra, ...cities];
  }, [cities, city]);

  // Aplica un link de Google Maps (completo o corto): extrae coordenadas, fija el
  // punto en el mapa y rellena la dirección inversa. Devuelve true si tuvo éxito.
  const applyMapsLink = useCallback(async (url: string): Promise<boolean> => {
    const u = url.trim();
    if (!u) return false;
    setResolvingLink(true);
    try {
      const coords = await coordsFromMapsLink(u);
      if (!coords) return false;
      setLatitude(coords.latitude);
      setLongitude(coords.longitude);
      const r = await reverseGeocode(coords.latitude, coords.longitude);
      if (r) {
        const road = [r.houseNumber, r.road].filter(Boolean).join(" ");
        const city = r.city ?? r.town ?? r.village;
        if (road) setAddress(road);
        if (city) setCity(city);
      }
      return true;
    } catch {
      return false;
    } finally {
      setResolvingLink(false);
    }
  }, []);

  // Pega un link de Google Maps (barra de direcciones o Compartir). Extrae las
  // coordenadas y fija el punto en el mapa; rellena la dirección inversa.
  const handleMapsLink = async () => {
    const u = mapsLink.trim();
    if (!u) {
      toast.error("Pega un link de Google Maps");
      return;
    }
    const ok = await applyMapsLink(u);
    if (ok) toast.success("Ubicación aplicada desde el link de Google Maps");
    else
      toast.error("No se pudieron extraer coordenadas del link", {
        description: "Abre la ubicación en Google Maps y copia el link con la marca de posición.",
      });
  };

  useEffect(() => {
    if (open) {
      setName(site?.name ?? "");
      // Al crear una sede nueva, precargar la dirección desde el cliente.
      setAddress(site?.address ?? (isEdit ? "" : clientAddress ?? ""));
      setCity(site?.city ?? "");
      setLatitude(site?.latitude ?? null);
      setLongitude(site?.longitude ?? null);
      setRadius(site?.geofence_radius_m ?? 100);
      setContactName(site?.contact_name ?? "");
      setContactEmail(site?.contact_email ?? "");
      setContactWhatsapp(site?.contact_whatsapp ?? "");
      setAlertsOnAbsence(site?.alerts_on_absence ?? false);
      setRequiresSelfie(site?.requires_selfie ?? true);
      setActive(site?.active ?? true);
      setMapsLink("");
    }
  }, [open, site, isEdit, clientAddress]);

  // Cargar ciudades de la tabla maestra para el list box.
  useEffect(() => {
    if (!open) return;
    supabase
      .from("cities")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setCities(data ?? []));
  }, [open]);

  // Al crear una sede nueva para un cliente que ya tiene enlace de ubicación
  // (clients.location_url), se importa automáticamente a la geocerca.
  useEffect(() => {
    if (!open || site || !clientLocationUrl) return;
    const url = clientLocationUrl;
    setMapsLink(url);
    void (async () => {
      const ok = await applyMapsLink(url);
      if (ok) toast.success("Ubicación importada del cliente");
      else
        toast.error("El enlace del cliente no trae coordenadas", {
          description: "Verifica el enlace de ubicación del cliente o pega uno nuevo.",
        });
    })();
  }, [open, site, clientLocationUrl, applyMapsLink]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client && !isEdit) return;
    setSubmitting(true);

    const payload = {
      name,
      address: address || null,
      city: city || null,
      latitude,
      longitude,
      geofence_radius_m: radius,
      contact_name: contactName || null,
      contact_email: contactEmail || null,
      contact_whatsapp: contactWhatsapp || null,
      alerts_on_absence: alertsOnAbsence,
      requires_selfie: requiresSelfie,
      active,
    };

    if (isEdit && site) {
      const { error } = await supabase.from("client_sites").update(payload).eq("id", site.id);
      setSubmitting(false);
      if (error) {
        toast.error("No se pudo actualizar la sede", { description: error.message });
        return;
      }
      toast.success("Sede actualizada");
    } else {
      if (!client) return;
      const { error } = await supabase.from("client_sites").insert({
        ...payload,
        client_id: client.id,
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
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar sede" : "Nueva sede"}</DialogTitle>
          <DialogDescription>
            {isEdit
              ? "Actualiza los datos de la sede y su geocerca."
              : client
              ? `Agrega una sede para ${client.name}.`
              : ""}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="site-name">Nombre de la sede</Label>
              <Input id="site-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="site-city">Ciudad</Label>
              <Select value={city || "__none"} onValueChange={(v) => setCity(v === "__none" ? "" : v)}>
                <SelectTrigger id="site-city" className="w-full">
                  <SelectValue placeholder="Selecciona una ciudad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__none">— Sin ciudad —</SelectItem>
                  {cityOptions.map((c) => (
                    <SelectItem key={c.id} value={c.name}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label>Buscar ubicación</Label>
            <PlaceSearch near={searchNear} onSelect={handlePlaceSelect} />
            <div className="flex items-center gap-2">
              <Input
                placeholder="O pega un link de Google Maps"
                value={mapsLink}
                onChange={(e) => setMapsLink(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void handleMapsLink();
                  }
                }}
              />
              <Button type="button" variant="outline" size="sm" onClick={handleMapsLink} disabled={resolvingLink} className="shrink-0">
                {resolvingLink ? <Loader2 className="h-4 w-4 animate-spin" /> : "Usar link"}
              </Button>
            </div>
            {clientLocationUrl && (
              <button
                type="button"
                onClick={() => {
                  setMapsLink(clientLocationUrl);
                  void applyMapsLink(clientLocationUrl);
                }}
                disabled={resolvingLink}
                className="text-xs text-primary hover:underline disabled:opacity-50"
              >
                Usar la ubicación guardada del cliente
              </button>
            )}
            <div className="space-y-1">
              <Label htmlFor="site-address" className="text-xs text-muted-foreground">Dirección (editable)</Label>
              <Input id="site-address" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Calle, número, barrio" />
            </div>
            <p className="text-xs text-muted-foreground">
              Busca la dirección, pega un link de Google Maps o haz clic en el mapa para fijar el punto de la sede.
            </p>
          </div>

          <div className="space-y-2 rounded-md border border-border p-3">
            <div className="flex items-center justify-between">
              <Label>Geocerca de la sede</Label>
              <div className="flex items-center gap-2">
                <Label htmlFor="site-radius" className="text-xs text-muted-foreground">Radio (m)</Label>
                <Input
                  id="site-radius"
                  type="number"
                  min={10}
                  max={2000}
                  value={radius}
                  onChange={(e) => setRadius(Number(e.target.value) || 100)}
                  className="h-8 w-24"
                />
              </div>
            </div>
            <SiteGeofenceMap
              latitude={latitude}
              longitude={longitude}
              radiusM={radius}
              onLocationChange={(lat, lng) => {
                setLatitude(lat);
                setLongitude(lng);
              }}
              onGeocodedAddress={(addr, city) => {
                if (addr) setAddress(addr);
                if (city) setCity(city);
              }}
            />
            {latitude != null && longitude != null && (
              <p className="text-xs text-muted-foreground">
                Coordenadas: {latitude.toFixed(5)}, {longitude.toFixed(5)}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="space-y-2">
              <Label htmlFor="site-contact-name">Contacto en sede</Label>
              <Input id="site-contact-name" value={contactName} onChange={(e) => setContactName(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="site-contact-email">Correo contacto</Label>
              <Input id="site-contact-email" type="email" value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="site-contact-whatsapp">WhatsApp contacto</Label>
              <Input id="site-contact-whatsapp" value={contactWhatsapp} onChange={(e) => setContactWhatsapp(e.target.value)} />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 rounded-md border border-border p-3 sm:grid-cols-3">
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="site-selfie" className="text-sm">Selfie al marcar</Label>
              <Switch id="site-selfie" checked={requiresSelfie} onCheckedChange={setRequiresSelfie} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="site-alerts" className="text-sm">Alertas de ausencia</Label>
              <Switch id="site-alerts" checked={alertsOnAbsence} onCheckedChange={setAlertsOnAbsence} />
            </div>
            <div className="flex items-center justify-between gap-2">
              <Label htmlFor="site-active" className="text-sm">Sede activa</Label>
              <Switch id="site-active" checked={active} onCheckedChange={setActive} />
            </div>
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
