import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";
import { reverseGeocode } from "@/lib/geocode";

// Vite no resuelve los íconos por defecto de Leaflet; se reasignan aquí.
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });

interface SiteGeofenceMapProps {
  latitude: number | null;
  longitude: number | null;
  radiusM: number;
  onLocationChange: (lat: number, lng: number) => void;
  /** Se llama con la dirección legible cuando el usuario fija el punto en el mapa. */
  onGeocodedAddress?: (address: string, city?: string) => void;
}

/**
 * Mapa Leaflet + OpenStreetMap para fijar el punto de una sede y visualizar
 * su geocerca (círculo de radio). El marcador es arrastrable y un clic en el
 * mapa reposiciona el punto. Al fijar el punto se geocodifica inversamente la
 * dirección (Nominatim) para rellenar el campo de dirección. Sin costo ni API key.
 */
export function SiteGeofenceMap({ latitude, longitude, radiusM, onLocationChange, onGeocodedAddress }: SiteGeofenceMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const circleRef = useRef<L.Circle | null>(null);
  const onAddrRef = useRef(onGeocodedAddress);
  useEffect(() => {
    onAddrRef.current = onGeocodedAddress;
  });

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;
    const initialLat = latitude ?? 4.711; // Bogotá por defecto
    const initialLng = longitude ?? -74.0721;
    const map = L.map(containerRef.current).setView([initialLat, initialLng], 15);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap",
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], { draggable: true }).addTo(map);
    const circle = L.circle([initialLat, initialLng], {
      radius: radiusM || 100,
      color: "hsl(var(--primary))",
      fillColor: "hsl(var(--primary))",
      fillOpacity: 0.15,
      weight: 1.5,
    }).addTo(map);

    const reverseAddr = async (lat: number, lng: number) => {
      const cb = onAddrRef.current;
      if (!cb) return;
      const r = await reverseGeocode(lat, lng);
      if (!r) return;
      const road = [r.houseNumber, r.road].filter(Boolean).join(" ");
      const city = r.city ?? r.town ?? r.village;
      cb(road || r.displayName.split(",")[0]?.trim() || "", city);
    };
    const emit = (lat: number, lng: number) => {
      circle.setLatLng([lat, lng]);
      onLocationChange(lat, lng);
      void reverseAddr(lat, lng);
    };
    marker.on("dragend", () => {
      const ll = marker.getLatLng();
      emit(ll.lat, ll.lng);
    });
    map.on("click", (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      emit(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    markerRef.current = marker;
    circleRef.current = circle;
    // El contenedor puede estar oculto al montarse (diálogo); se recalibra el tamaño.
    const t1 = setTimeout(() => map.invalidateSize(), 150);
    const t2 = setTimeout(() => map.invalidateSize(), 400);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
      circleRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Actualiza el radio del círculo cuando cambia el input.
  useEffect(() => {
    if (circleRef.current) circleRef.current.setRadius(radiusM || 100);
  }, [radiusM]);

  // Reposiciona marcador y círculo cuando cambian las coordenadas desde fuera
  // (por ejemplo, al buscar una dirección o al editar otra sede).
  useEffect(() => {
    if (markerRef.current && circleRef.current && mapRef.current && latitude != null && longitude != null) {
      const ll: L.LatLngExpression = [latitude, longitude];
      markerRef.current.setLatLng(ll);
      circleRef.current.setLatLng(ll);
      mapRef.current.panTo(ll);
    }
  }, [latitude, longitude]);

  return <div ref={containerRef} className="h-64 w-full rounded-md border border-border" />;
}
