// Visado de fotos: estampa una marca de agua profesional en la parte inferior de
// cada imagen (logo de la empresa + fecha/hora + coordenadas + información de
// contexto), al estilo de la app Timemark. El visado se "hornea" en la imagen
// antes de subirla, de modo que queda permanente y no se puede manipular.

import type { CompanyProfile } from "@/lib/types";

export interface VisadoOptions {
  /** Perfil de la empresa (logo, razón social, NIT). */
  company: Pick<CompanyProfile, "legal_name" | "nit" | "logo_url"> | null;
  /** Marca temporal; por defecto now(). */
  timestamp?: Date;
  /** Coordenadas GPS en el momento de la captura. */
  latitude?: number | null;
  longitude?: number | null;
  /** Precisión del GPS en metros. */
  accuracy?: number | null;
  /** Líneas de contexto adicionales (cliente, empleado, tipo de registro, etc.). */
  contextLines?: string[];
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function formatBogotaDateTime(d: Date): string {
  const fecha = d.toLocaleDateString("es-CO", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    timeZone: "America/Bogota",
  });
  const hora = d.toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZone: "America/Bogota",
  });
  return `${fecha} ${hora}`;
}

function formatCoord(lat?: number | null, lng?: number | null): string | null {
  if (lat == null || lng == null) return null;
  const latH = lat >= 0 ? "N" : "S";
  const lngH = lng >= 0 ? "E" : "W";
  return `${Math.abs(lat).toFixed(6)}°${latH}, ${Math.abs(lng).toFixed(6)}°${lngH}`;
}

/**
 * Estampa el visado en una imagen (File o Blob) y devuelve un Blob JPEG con la
 * marca de agua permanente. Redimensiona a máximo 1600px de ancho antes de
 * estampar para mantener un tamaño razonable.
 */
export async function applyVisado(
  source: File | Blob,
  opts: VisadoOptions
): Promise<Blob> {
  const objectUrl = URL.createObjectURL(source);
  try {
    const img = await loadImage(objectUrl);

    // Redimensionar a máximo 1600px de ancho.
    const maxW = 1600;
    const scale = img.width > maxW ? maxW / img.width : 1;
    const w = Math.round(img.width * scale);
    const h = Math.round(img.height * scale);

    // Altura de la barra del visado (~14% de la altura, mínimo 80px, máximo 200px).
    const barH = Math.min(200, Math.max(80, Math.round(h * 0.14)));

    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h + barH;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo crear contexto de canvas");

    // 1. Dibujar la imagen original.
    ctx.drawImage(img, 0, 0, w, h);

    // 2. Barra inferior oscura semi-transparente.
    ctx.fillStyle = "rgba(15, 23, 42, 0.88)";
    ctx.fillRect(0, h, w, barH);

    // Línea superior sutil de separación.
    ctx.fillStyle = "rgba(255,255,255,0.15)";
    ctx.fillRect(0, h, w, 1);

    // 3. Logo de la empresa (izquierda).
    let logoX = 12;
    const logoMaxH = barH - 24;
    let logoDrawn = false;
    if (opts.company?.logo_url) {
      try {
        const logo = await loadImage(opts.company.logo_url);
        const logoScale = Math.min(logoMaxH / logo.height, (barH * 0.42) / logo.width);
        const lw = Math.round(logo.width * logoScale);
        const lh = Math.round(logo.height * logoScale);
        const ly = h + Math.round((barH - lh) / 2);
        // Fondo blanco redondeado detrás del logo para legibilidad.
        ctx.save();
        const pad = 6;
        roundRect(ctx, logoX - pad, ly - pad, lw + pad * 2, lh + pad * 2, 6);
        ctx.fillStyle = "rgba(255,255,255,0.92)";
        ctx.fill();
        ctx.restore();
        ctx.drawImage(logo, logoX, ly, lw, lh);
        logoX += lw + 20;
        logoDrawn = true;
      } catch {
        // Si el logo no carga, se omite sin error.
      }
    }

    // 4. Texto del visado (derecha del logo).
    const textX = logoDrawn ? logoX : 16;
    const textW = w - textX - 12;
    const ts = opts.timestamp ?? new Date();
    const lines: string[] = [];

    // Línea 1: razón social + NIT
    if (opts.company?.legal_name) {
      lines.push(opts.company.nit ? `${opts.company.legal_name} · NIT ${opts.company.nit}` : opts.company.legal_name);
    }

    // Línea 2: fecha y hora
    lines.push(formatBogotaDateTime(ts));

    // Línea 3: coordenadas
    const coord = formatCoord(opts.latitude, opts.longitude);
    if (coord) {
      const acc = opts.accuracy != null ? ` (±${Math.round(opts.accuracy)}m)` : "";
      lines.push(`GPS: ${coord}${acc}`);
    }

    // Líneas de contexto (cliente, empleado, tipo)
    if (opts.contextLines) {
      for (const cl of opts.contextLines.filter(Boolean)) lines.push(cl);
    }

    // Calcular tamaño de fuente dinámico según la barra.
    const baseSize = Math.max(9, Math.min(16, Math.round(barH / Math.max(lines.length + 1, 4) * 0.85)));
    ctx.font = `600 ${baseSize}px Inter, system-ui, sans-serif`;
    ctx.textBaseline = "top";
    ctx.fillStyle = "#f8fafc";

    const lineH = baseSize + 4;
    let ty = h + Math.max(8, Math.round((barH - lines.length * lineH) / 2));
    for (const line of lines) {
      // Truncar si es muy largo.
      let text = line;
      while (ctx.measureText(text).width > textW && text.length > 4) {
        text = text.slice(0, -1);
      }
      if (text !== line) text += "…";
      ctx.fillText(text, textX, ty);
      ty += lineH;
    }

    // Convertir a JPEG.
    return await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("No se pudo generar la imagen"))),
        "image/jpeg",
        0.85
      );
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Captura la posición GPS actual del navegador. Devuelve null si no se puede
 * obtener (permiso denegado o sin soporte).
 */
export function captureGps(): Promise<{ latitude: number; longitude: number; accuracy: number } | null> {
  return new Promise((resolve) => {
    if (!navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      () => resolve(null),
      { enableHighAccuracy: true, timeout: 8000, maximumAge: 60000 }
    );
  });
}
