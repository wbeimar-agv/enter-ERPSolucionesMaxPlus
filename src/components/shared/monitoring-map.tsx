import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export interface SiteStatus {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  radiusM: number;
  status: "ok" | "warning" | "alert" | "idle";
  programados: number;
  ingresaron: number;
  alertas: number;
}

const STATUS_COLOR: Record<SiteStatus["status"], string> = {
  ok: "#22c55e",
  warning: "#eab308",
  alert: "#ef4444",
  idle: "#94a3b8",
};

interface MonitoringMapProps {
  sites: SiteStatus[];
  selectedSiteId?: string | null;
  onSelectSite?: (id: string) => void;
  fullscreen?: boolean;
}

/** Mapa Leaflet de solo lectura: círculos de geocerca por sede coloreados por estado de asistencia. */
export function MonitoringMap({ sites, selectedSiteId, onSelectSite, fullscreen }: MonitoringMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef<Record<string, { circle: L.Circle; marker: L.Marker }>>({});

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([4.711, -74.0721], 11);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap", maxZoom: 19,
    }).addTo(map);
    mapRef.current = map;
    const t = setTimeout(() => map.invalidateSize(), 150);
    return () => {
      clearTimeout(t);
      map.remove();
      mapRef.current = null;
      layersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    // Sincroniza capas por id de sede.
    const seen = new Set<string>();
    const bounds: L.LatLngExpression[] = [];
    for (const s of sites) {
      if (s.latitude == null || s.longitude == null) continue;
      seen.add(s.id);
      const ll: L.LatLngExpression = [s.latitude, s.longitude];
      bounds.push(ll);
      const color = STATUS_COLOR[s.status];
      let entry = layersRef.current[s.id];
      if (!entry) {
        const circle = L.circle(ll, { radius: s.radiusM || 100, color, fillColor: color, fillOpacity: 0.2, weight: 2 }).addTo(map);
        const marker = L.marker(ll).addTo(map);
        marker.bindTooltip(`${s.name}`, { direction: "top" });
        circle.on("click", () => onSelectSite?.(s.id));
        marker.on("click", () => onSelectSite?.(s.id));
        layersRef.current[s.id] = { circle, marker };
        entry = { circle, marker };
      }
      entry.circle.setLatLng(ll);
      entry.circle.setRadius(s.radiusM || 100);
      entry.circle.setStyle({ color, fillColor: color });
      entry.marker.setLatLng(ll);
      const summary = `${s.name}<br/>Programados: ${s.programados} · Ingresaron: ${s.ingresaron} · Alertas: ${s.alertas}`;
      entry.marker.bindTooltip(summary, { direction: "top" });
    }
    // Quita sedes que ya no están.
    for (const id of Object.keys(layersRef.current)) {
      if (!seen.has(id)) {
        map.removeLayer(layersRef.current[id].circle);
        map.removeLayer(layersRef.current[id].marker);
        delete layersRef.current[id];
      }
    }
    if (bounds.length > 0) {
      map.fitBounds(L.latLngBounds(bounds).pad(0.2), { maxZoom: 14 });
    }
  }, [sites, onSelectSite]);

  useEffect(() => {
    if (selectedSiteId && layersRef.current[selectedSiteId]) {
      layersRef.current[selectedSiteId].circle.setStyle({ weight: 4 });
    }
    for (const id of Object.keys(layersRef.current)) {
      if (id !== selectedSiteId) layersRef.current[id].circle.setStyle({ weight: 2 });
    }
  }, [selectedSiteId]);

  useEffect(() => {
    if (mapRef.current) setTimeout(() => mapRef.current?.invalidateSize(), 120);
  }, [fullscreen]);

  return <div ref={containerRef} className={fullscreen ? "h-[78vh] w-full rounded-lg border border-border" : "h-80 w-full rounded-lg border border-border"} />;
}
