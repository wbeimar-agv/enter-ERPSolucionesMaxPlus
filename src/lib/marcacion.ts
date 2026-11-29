import { supabase } from "@/integrations/supabase/client";

/** Token del dispositivo guardado al registrar el celular (localStorage + cookie). */
export function getDeviceToken(): string | null {
  try {
    return localStorage.getItem("attendance_device_token");
  } catch {
    return null;
  }
}

export function getDeviceName(): string | null {
  try {
    return localStorage.getItem("attendance_device_name");
  } catch {
    return null;
  }
}

export interface GpsPosition {
  latitude: number;
  longitude: number;
  accuracy: number;
}

/** Solicita la posición GPS del navegador (alta precisión, 12 s de tiempo límite). */
export function requestGps(): Promise<GpsPosition> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Tu celular no permite ubicación."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy,
        }),
      (err) => {
        const msg =
          err.code === err.PERMISSION_DENIED
            ? "No diste permiso de ubicación. Actívalo para marcar."
            : err.code === err.POSITION_UNAVAILABLE
            ? "No se pudo obtener tu ubicación. Sal al aire libre e intenta de nuevo."
            : "La ubicación tardó demasiado. Intenta de nuevo.";
        reject(new Error(msg));
      },
      { enableHighAccuracy: true, timeout: 12000, maximumAge: 0 }
    );
  });
}

/** Toma una foto selfie (cámara frontal) y la sube al bucket de fotos. */
export async function captureSelfie(): Promise<string | null> {
  const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
  try {
    const video = document.createElement("video");
    video.srcObject = stream;
    video.playsInline = true;
    video.muted = true;
    await video.play();
    await new Promise((r) => setTimeout(r, 700));
    const canvas = document.createElement("canvas");
    canvas.width = video.videoWidth || 480;
    canvas.height = video.videoHeight || 640;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const rawBlob: Blob = await new Promise((resolve) =>
      canvas.toBlob((b) => resolve(b as Blob), "image/jpeg", 0.8)
    );

    // Estampar el visado (logo + fecha/hora + GPS) en la selfie antes de subir.
    let uploadBlob = rawBlob;
    try {
      const { applyVisado, captureGps } = await import("@/lib/photo-visado");
      const [gps, companyRes] = await Promise.all([
        captureGps(),
        supabase.from("company_profile").select("legal_name, nit, logo_url").maybeSingle(),
      ]);
      const company = companyRes.data as { legal_name: string | null; nit: string | null; logo_url: string | null } | null;
      uploadBlob = await applyVisado(rawBlob, {
        company: company ?? null,
        timestamp: new Date(),
        latitude: gps?.latitude ?? null,
        longitude: gps?.longitude ?? null,
        accuracy: gps?.accuracy ?? null,
        contextLines: ["Marcación"],
      });
    } catch {
      // Si falla el visado, se sube la foto original.
    }

    const path = `marcacion-${Date.now()}.jpg`;
    const { data, error } = await supabase.storage
      .from("profile-photos")
      .upload(path, uploadBlob, { contentType: "image/jpeg" });
    if (error) return null;
    return supabase.storage.from("profile-photos").getPublicUrl(data.path).data.publicUrl;
  } finally {
    stream.getTracks().forEach((t) => t.stop());
  }
}

/** Clave de idempotencia por tipo + fecha (persistida para reintentos offline). */
export function makeIdempotencyKey(type: string, dateIso: string): string {
  const key = `mk_${type}_${dateIso}`;
  try {
    let id = sessionStorage.getItem(key);
    if (!id) {
      id = crypto.randomUUID();
      sessionStorage.setItem(key, id);
    }
    return id;
  } catch {
    return crypto.randomUUID();
  }
}

/** Hora legible HH:MM (a.m./p.m.) desde un ISO o cadena de hora. */
export function formatTime(value: string | null): string {
  if (!value) return "—";
  try {
    const d = new Date(value);
    return d.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "America/Bogota" });
  } catch {
    return value;
  }
}

export function speak(text: string) {
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = "es-ES";
    u.rate = 0.95;
    window.speechSynthesis.speak(u);
  } catch {
    // sin voz disponible
  }
}

// ===== Cola offline (localStorage) =====
const QUEUE_KEY = "marcacion_offline_queue";

interface QueuedMarcacion {
  idempotencyKey: string;
  body: Record<string, unknown>;
  queuedAt: number;
}

export function enqueueOffline(body: Record<string, unknown>, idempotencyKey: string) {
  try {
    const q: QueuedMarcacion[] = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    q.push({ idempotencyKey, body, queuedAt: Date.now() });
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q));
  } catch {
    // ignore
  }
}

export function getOfflineQueue(): QueuedMarcacion[] {
  try {
    return JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
  } catch {
    return [];
  }
}

export function removeFromOfflineQueue(idempotencyKey: string) {
  try {
    const q: QueuedMarcacion[] = JSON.parse(localStorage.getItem(QUEUE_KEY) ?? "[]");
    localStorage.setItem(QUEUE_KEY, JSON.stringify(q.filter((x) => x.idempotencyKey !== idempotencyKey)));
  } catch {
    // ignore
  }
}

export function isOnline(): boolean {
  return typeof navigator !== "undefined" ? navigator.onLine : true;
}

/** Envía un ping de ubicación al backend (cada 3 min mientras el turno está activo). */
export async function postPing(signedToken: string, deviceToken: string, pos: { latitude: number; longitude: number; accuracy: number }): Promise<boolean> {
  try {
    const { error } = await supabase.functions.invoke("register-ping", {
      body: { signedToken, deviceToken, latitude: pos.latitude, longitude: pos.longitude, accuracy: pos.accuracy },
    });
    return !error;
  } catch {
    return false;
  }
}

/** Crea una verificación de presencia (supervisor) y devuelve el token + enlace. */
export async function createPresenceCheck(employeeId: string, shiftEntryId: string | null, createdBy: string | null): Promise<{ token: string; url: string } | null> {
  const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
  const hash = await (async () => {
    const data = new TextEncoder().encode(token);
    const buf = await crypto.subtle.digest("SHA-256", data);
    return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, "0")).join("");
  })();
  const expires = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  const { error } = await supabase.from("presence_checks").insert({
    employee_id: employeeId,
    shift_entry_id: shiftEntryId,
    verification_token: token,
    token_hash: hash,
    status: "pendiente",
    expires_at: expires,
    created_by: createdBy,
  });
  if (error) return null;
  return { token, url: `${window.location.origin}/presencia/${token}` };
}

export interface ChecklistItem {
  activityId: string;
  name: string;
  description: string | null;
  instructionsUrl: string | null;
  startTime: string | null;
  endTime: string | null;
  status: string;
  completedAt: string | null;
  photoUrl: string | null;
}

/** Resuelve el checklist del turno (plan de trabajo del empleado). */
export async function resolveChecklist(signedToken: string, deviceToken: string): Promise<{ items: ChecklistItem[]; total: number; done: number; pct: number; shiftEntryId: string; error?: string } | null> {
  try {
    const { data, error } = await supabase.functions.invoke("resolve-checklist", {
      body: { signedToken, deviceToken, action: "resolve" },
    });
    if (error || (data as { error?: string })?.error) {
      return { items: [], total: 0, done: 0, pct: 0, shiftEntryId: "", error: (data as { error?: string })?.error ?? "Error" };
    }
    return data as { items: ChecklistItem[]; total: number; done: number; pct: number; shiftEntryId: string };
  } catch {
    return null;
  }
}

/** Marca una actividad del checklist como completada (con foto opcional). */
export async function completeChecklistItem(
  signedToken: string, deviceToken: string,
  activityId: string, activityName: string,
  photoUrl: string | null, notes: string | null,
  latitude: number | null, longitude: number | null
): Promise<boolean> {
  try {
    const { error } = await supabase.functions.invoke("resolve-checklist", {
      body: { signedToken, deviceToken, action: "complete", activityId, activityName, photoUrl, notes, latitude, longitude },
    });
    return !error;
  } catch {
    return false;
  }
}
