// Geocodificación sin API key: Photon (Komoot) para autocompletado y Nominatim
// (OpenStreetMap) como respaldo y para geocodificación inversa. Ambos son
// gratuitos y no requieren credenciales; son la mejor opción disponible sin una
// llave de Google/Mapbox/Here configurada.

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

interface NominatimResult {
  lat: string;
  lon: string;
  name?: string;
  display_name: string;
  address?: {
    road?: string;
    house_number?: string;
    city?: string;
    town?: string;
    village?: string;
    state?: string;
    postcode?: string;
    country?: string;
  };
}

function normalizePhoton(feats: PhotonFeature[]): PlaceResult[] {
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

function normalizeNominatim(data: NominatimResult[]): PlaceResult[] {
  const results: PlaceResult[] = [];
  for (const r of data) {
    const lat = Number(r.lat);
    const lon = Number(r.lon);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
    const a = r.address ?? {};
    const name = r.name || r.display_name?.split(",")[0]?.trim() || "Sin nombre";
    results.push({
      id: `${lat},${lon}`,
      name,
      latitude: lat,
      longitude: lon,
      city: a.city ?? a.town ?? a.village,
      street: a.road,
      housenumber: a.house_number,
      postcode: a.postcode,
      state: a.state,
      country: a.country,
      raw: { ...(a as Record<string, unknown>), display_name: r.display_name },
    });
  }
  return results;
}

/**
 * Busca lugares con Photon (autocompletado tolerante a errores tipográficos y
 * búsquedas parciales). Si Photon no devuelve resultados, cae a Nominatim, que
 * maneja mejor direcciones libres colombianas (con "#", apartamentos, etc.).
 *
 * IMPORTANTE: no se envía el parámetro "z" a Photon: combinado con lat/lon
 * responde HTTP 400 y la búsqueda falla silenciosamente.
 */
export async function searchPlaces(
  query: string,
  opts?: { near?: { latitude: number; longitude: number }; limit?: number; signal?: AbortSignal }
): Promise<PlaceResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];
  const limit = String(opts?.limit ?? 6);

  // 1) Photon (sesgado a la ubicación actual si se provee).
  const photonParams = new URLSearchParams({ q, limit });
  if (opts?.near) {
    photonParams.set("lat", String(opts.near.latitude));
    photonParams.set("lon", String(opts.near.longitude));
  }
  try {
    const res = await fetch(`https://photon.komoot.io/api/?${photonParams.toString()}`, {
      headers: { Accept: "application/json" },
      signal: opts?.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as { features?: PhotonFeature[] };
      const results = normalizePhoton(data.features ?? []);
      if (results.length > 0) return results;
    }
  } catch {
    // abortada o error de red → intentar respaldo
  }

  // 2) Respaldo Nominatim (direcciones libres con countrycodes=co).
  const nomParams = new URLSearchParams({ format: "json", limit, countrycodes: "co", q });
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/search?${nomParams.toString()}`, {
      headers: { Accept: "application/json" },
      signal: opts?.signal,
    });
    if (res.ok) {
      const data = (await res.json()) as NominatimResult[];
      return normalizeNominatim(data);
    }
  } catch {
    // ignorar
  }
  return [];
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

/** Construye una línea de dirección corta a partir de un resultado. */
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
