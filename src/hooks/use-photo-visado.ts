import { useCallback } from "react";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { applyVisado, captureGps, type VisadoOptions } from "@/lib/photo-visado";

/**
 * Hook que estampa el visado (marca de agua con logo, fecha/hora, coordenadas e
 * información de contexto) en una foto antes de subirla. Usa el perfil de la
 * empresa actual y captura el GPS del navegador automáticamente.
 *
 * Uso:
 *   const { visarPhoto } = usePhotoVisado();
 *   const blob = await visarPhoto(file, { contextLines: ["Cliente: Acme"] });
 *   // subir `blob` a storage...
 */
export function usePhotoVisado() {
  const { companyProfile } = useCompanyProfile();

  const visarPhoto = useCallback(
    async (source: File | Blob, extra?: Partial<VisadoOptions>): Promise<Blob> => {
      // Capturar GPS si no se pasó explícitamente.
      const gps = extra?.latitude != null && extra?.longitude != null
        ? { latitude: extra.latitude!, longitude: extra.longitude!, accuracy: extra.accuracy ?? null }
        : await captureGps();

      return applyVisado(source, {
        company: companyProfile
          ? {
              legal_name: companyProfile.legal_name,
              nit: companyProfile.nit,
              logo_url: companyProfile.logo_url,
            }
          : null,
        timestamp: extra?.timestamp ?? new Date(),
        latitude: gps?.latitude ?? null,
        longitude: gps?.longitude ?? null,
        accuracy: gps?.accuracy ?? null,
        contextLines: extra?.contextLines,
      });
    },
    [companyProfile]
  );

  return { visarPhoto, companyProfile };
}
