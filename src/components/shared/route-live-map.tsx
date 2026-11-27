import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";

L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });

export interface RoutePing {
  latitude: number;
  longitude: number;
  pinged_at: string;
  accuracy?: number | null;
}

interface RouteLiveMapProps {
  /** Pings ordenados ascendentemente por pinged_at (el último es la posición actual). */
  pings: RoutePing[];
  label?: string;
}

/**
 * Mapa en vivo de un empleado de ruta: dibuja la huella (polyline) de los
 * pings recientes y anima el marcador desde su posición anterior hacia la
 * última posición reportada, como un seguimiento estilo Uber. Sin API key.
 */
export function RouteLiveMap({ pings, label = "Empleado de ruta" }: RouteLiveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const trailRef = useRef<L.Polyline | null>(null);
  const accCircleRef = useRef<L.Circle | null>(null);
  const curPosRef = useRef<{ lat: number; lng: number } | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const map = L.map(containerRef.current).setView([4.711, -74.0721], 13);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);
    const trail = L.polyline([], { color: "hsl(var(--primary))", weight: 4, opacity: 0.7 }).addTo(map);
    const marker = L.marker([4.711, -74.0721]).addTo(map);
    marker.bindTooltip(label, { direction: "top", permanent: false });
    mapRef.current = map;
    markerRef.current = marker;
    trailRef.current = trail;
    const t1 = setTimeout(() => map.invalidateSize(), 150);
    const t2 = setTimeout(() => map.invalidateSize(), 400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      trailRef.current = null;
      accCircleRef.current = null;
      curPosRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    const trail = trailRef.current;
    if (!map || !marker || !trail) return;
    const pts = pings.filter((p) => p.latitude != null && p.longitude != null);
    if (pts.length === 0) return;

    trail.setLatLngs(pts.map((p) => [p.latitude, p.longitude] as [number, number]));

    const latest = pts[pts.length - 1];
    const target = { lat: latest.latitude, lng: latest.longitude };

    if (latest.accuracy != null && latest.accuracy > 0) {
      if (accCircleRef.current) {
        accCircleRef.current.setLatLng([target.lat, target.lng]);
        accCircleRef.current.setRadius(latest.accuracy);
      } else {
        accCircleRef.current = L.circle([target.lat, target.lng], {
          radius: latest.accuracy,
          color: "hsl(var(--primary))",
          fillColor: "hsl(var(--primary))",
          fillOpacity: 0.08,
          weight: 1,
        }).addTo(map);
      }
    }

    const start = curPosRef.current ?? target;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    const startLat = start.lat;
    const startLng = start.lng;
    const dLat = target.lat - startLat;
    const dLng = target.lng - startLng;
    const dist = Math.hypot(dLat, dLng);

    if (dist < 1e-6) {
      marker.setLatLng([target.lat, target.lng]);
      curPosRef.current = target;
      return;
    }

    const dur = 1200;
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / dur);
      const e = k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
      marker.setLatLng([startLat + dLat * e, startLng + dLng * e]);
      if (k < 1) {
        rafRef.current = requestAnimationFrame(step);
      } else {
        curPosRef.current = target;
        rafRef.current = null;
        map.panTo([target.lat, target.lng], { animate: true });
      }
    };
    rafRef.current = requestAnimationFrame(step);
  }, [pings]);

  return <div ref={containerRef} className="h-80 w-full rounded-lg border border-border" />;
}
