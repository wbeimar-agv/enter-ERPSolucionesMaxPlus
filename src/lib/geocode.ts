// Geocodificación sin API key: Photon (Komoot) para autocompletado y Nominatim
// (OpenStreetMap) como respaldo y para geocodificación inversa. Ambos son
// gratuitos y no requieren credenciales; son la mejor opción disponible sin una
// llave de Google/Mapbox/Here configurada.
//
// Además se puede pegar un link de Google Maps (completo o corto) y el sistema
// extrae las coordenadas para fijar la geocerca, sin API key.

import { supabase } from "@/integrations/supabase/client";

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

// ---------------------------------------------------------------------------
// Links de Google Maps → coordenadas (sin API key).
// ---------------------------------------------------------------------------

function validCoord(lat: number, lng: number): boolean {
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
}

/**
 * Extrae coordenadas (lat, lng) de una URL de Google Maps. Soporta los formatos
 * más comunes: @lat,lng[,zoom] (barra de direcciones), !3dlat!4dlng (data= de
 * place URLs) y ?query=/q=/center=/destination=/ll=lat,lng. No hace red: funciona
 * con links completos copiados de la barra de direcciones.
 */
export function parseMapsUrl(url: string): { latitude: number; longitude: number } | null {
  const text = (url ?? "").trim();
  if (!text) return null;
  const tryPair = (lat: unknown, lng: unknown): { latitude: number; longitude: number } | null => {
    const la = Number(lat);
    const ln = Number(lng);
    return validCoord(la, ln) ? { latitude: la, longitude: ln } : null;
  };
  // @lat,lng[,zoomz]
  const at = text.match(/@(-?\d{1,3}\.\d{1,7}),(-?\d{1,3}\.\d{1,7})(?:,-?\d+(?:\.\d+)?[zm]?)/);
  if (at) {
    const r = tryPair(at[1], at[2]);
    if (r) return r;
  }
  // !3dlat!4dlng (data= en URLs de place)
  const d = text.match(/!3d(-?\d{1,3}\.\d{1,7})!4d(-?\d{1,3}\.\d{1,7})/);
  if (d) {
    const r = tryPair(d[1], d[2]);
    if (r) return r;
  }
  // ?param=lat,lng (acepta coma o %2C, que codifica Google en URLs de direcciones)
  for (const p of ["query", "q", "center", "destination", "ll"]) {
    const m = text.match(new RegExp(`[?&]${p}=(-?\\d{1,3}\\.\\d{1,7})(?:,|%2C)(-?\\d{1,3}\\.\\d{1,7})`));
    if (m) {
      const r = tryPair(m[1], m[2]);
      if (r) return r;
    }
  }
  return null;
}

/** True si el link es un short link de Google Maps (maps.app.goo.gl / goo.gl). */
export function isShortMapsLink(url: string): boolean {
  return /https?:\/\/(maps\.app\.goo\.gl|goo\.gl)\//i.test((url ?? "").trim());
}

/** Sigue un short link de Google Maps mediante una función del backend. */
async function resolveShortMapsLink(url: string): Promise<string | null> {
  try {
    const { data, error } = await supabase.functions.invoke("resolve-maps-link", { body: { url } });
    if (error || !data) return null;
    return (data as { resolved?: string | null }).resolved ?? null;
  } catch {
    return null;
  }
}

/**
 * Dado un link de Google Maps (completo o corto), devuelve las coordenadas.
 * Los links completos se parsean en el cliente; los short links (maps.app.goo.gl)
 * se resuelven vía backend siguiendo la redirección y luego se parsean.
 */
export async function coordsFromMapsLink(url: string): Promise<{ latitude: number; longitude: number } | null> {
  const direct = parseMapsUrl(url);
  if (direct) return direct;
  if (isShortMapsLink(url)) {
    const resolved = await resolveShortMapsLink(url);
    if (resolved) return parseMapsUrl(resolved);
  }
  return null;
}
