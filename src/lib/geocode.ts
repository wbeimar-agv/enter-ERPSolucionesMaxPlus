// Geocodificación sin API key: Photon (Komoot) para autocompletado y Nominatim
// (OpenStreetMap) para geocodificación inversa. Ambos son gratuitos y no
// requieren credenciales; son la mejor opción disponible sin una llave de
// Google/Mapbox/Here configurada.

export interface PlaceResult {
  id: string;
  name: string;
  latitude: number;
  longitude: number;
  city?: string;
  street?: string;
  housenumber?: string;
  postcode?: string;
  state?: string;
  country?: string;
  raw: Record<string, unknown>;
}

interface PhotonFeature {
  geometry?: { coordinates?: [number, number] };
  properties?: Record<string, unknown>;
}

/**
 * Busca lugares con Photon (autocompletado tolerante a errores tipográficos y
 * búsquedas parciales). El parámetro `near` sesga los resultados hacia una
 * ubicación (p. ej. el centro de Colombia o las coordenadas actuales).
 */
export async function searchPlaces(
  query: string,
  opts?: { near?: { latitude: number; longitude: number }; limit?: number; signal?: AbortSignal }
): Promise<PlaceResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const params = new URLSearchParams({ q, limit: String(opts?.limit ?? 6) });
  if (opts?.near) {
    params.set("lat", String(opts.near.latitude));
    params.set("lon", String(opts.near.longitude));
    params.set("z", "12");
  }
  const url = `https://photon.komoot.io/api/?${params.toString()}`;
  const res = await fetch(url, { headers: { Accept: "application/json" }, signal: opts?.signal });
  if (!res.ok) throw new Error(`Photon ${res.status}`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  const feats = data.features ?? [];
  const results: PlaceResult[] = [];
  for (const f of feats) {
    const coords = f.geometry?.coordinates;
    if (!coords || coords.length < 2) continue;
    const p = f.properties ?? {};
    const lon = coords[0];
    const lat = coords[1];
    const name = String(p.name ?? p.street ?? p.city ?? p.state ?? "Sin nombre");
    results.push({
      id: `${lat},${lon}`,
      name,
      latitude: lat,
      longitude: lon,
      city: p.city ? String(p.city) : p.town ? String(p.town) : p.village ? String(p.village) : undefined,
      street: p.street ? String(p.street) : undefined,
      housenumber: p.housenumber ? String(p.housenumber) : undefined,
      postcode: p.postcode ? String(p.postcode) : undefined,
      state: p.state ? String(p.state) : undefined,
      country: p.country ? String(p.country) : undefined,
      raw: p,
    });
  }
  return results;
}

export interface ReverseResult {
  displayName: string;
  road?: string;
  houseNumber?: string;
  city?: string;
  town?: string;
  village?: string;
  state?: string;
  postcode?: string;
  country?: string;
}

/** Geocodificación inversa (lat/lng → dirección legible) con Nominatim. */
export async function reverseGeocode(
  latitude: number,
  longitude: number,
  signal?: AbortSignal
): Promise<ReverseResult | null> {
  const params = new URLSearchParams({
    format: "jsonv2",
    lat: String(latitude),
    lon: String(longitude),
    zoom: "18",
    addressdetails: "1",
    "accept-language": "es",
  });
  const url = `https://nominatim.openstreetmap.org/reverse?${params.toString()}`;
  try {
    const res = await fetch(url, { headers: { Accept: "application/json" }, signal });
    if (!res.ok) return null;
    const data = (await res.json()) as { display_name?: string; address?: Record<string, unknown> };
    const a = data.address ?? {};
    return {
      displayName: data.display_name ?? "",
      road: a.road ? String(a.road) : undefined,
      houseNumber: a.house_number ? String(a.house_number) : undefined,
      city: a.city ? String(a.city) : undefined,
      town: a.town ? String(a.town) : undefined,
      village: a.village ? String(a.village) : undefined,
      state: a.state ? String(a.state) : undefined,
      postcode: a.postcode ? String(a.postcode) : undefined,
      country: a.country ? String(a.country) : undefined,
    };
  } catch {
    return null;
  }
}

/** Construye una línea de dirección corta a partir de un resultado de Photon. */
export function formatPlaceAddress(p: PlaceResult): string {
  const parts: string[] = [];
  if (p.housenumber || p.street) {
    parts.push([p.housenumber, p.street].filter(Boolean).join(" "));
  } else if (p.name && p.name !== p.city) {
    parts.push(p.name);
  }
  if (p.city) parts.push(p.city);
  if (parts.length === 0) parts.push(`${p.latitude.toFixed(5)}, ${p.longitude.toFixed(5)}`);
  return parts.join(", ");
}
