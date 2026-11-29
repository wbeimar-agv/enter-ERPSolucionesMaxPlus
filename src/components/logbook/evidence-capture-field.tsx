import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { VideoCaptureButton } from "@/components/shared/video-capture-button";
import { usePhotoVisado } from "@/hooks/use-photo-visado";
import { Video, X, Upload, Loader2 } from "lucide-react";
import type { LogbookEvidenceType } from "@/lib/types";

export interface EvidenceValue {
  file: File;
  type: LogbookEvidenceType;
  previewUrl: string;
}

interface EvidenceCaptureFieldProps {
  label: string;
  /** Existing evidence (when editing) to preview before any new capture. */
  existingUrl?: string | null;
  existingType?: LogbookEvidenceType | null;
  value: EvidenceValue | null;
  onChange: (value: EvidenceValue | null) => void;
  /** Líneas de contexto para el visado de la foto (cliente, tipo de novedad, etc.). */
  visadoContext?: string[];
}

/**
 * Lets the user attach an evidence file for a logbook entry, either as a photo
 * (file upload or live camera capture) or as a video (MediaRecorder). Produces a
 * File plus its kind ('foto' | 'video') and an object-URL preview; the caller is
 * responsible for uploading the File to the logbook-evidence bucket.
 *
 * Las fotos se estampan automáticamente con el visado (logo + fecha/hora + GPS +
 * contexto) antes de entregarse al caller.
 */
export function EvidenceCaptureField({
  label,
  existingUrl,
  existingType,
  value,
  onChange,
  visadoContext,
}: EvidenceCaptureFieldProps) {
  const { visarPhoto } = usePhotoVisado();
  const [keptExisting, setKeptExisting] = useState<boolean>(!!existingUrl && !value);
  const [visando, setVisando] = useState(false);

  useEffect(() => {
    setKeptExisting(!!existingUrl && !value);
  }, [existingUrl, value]);

  const handleFile = async (file: File, type: LogbookEvidenceType) => {
    if (type === "foto") {
      // Estampar el visado antes de entregar el archivo.
      setVisando(true);
      try {
        const blob = await visarPhoto(file, { contextLines: visadoContext });
        const visadoFile = new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
        onChange({ file: visadoFile, type, previewUrl: URL.createObjectURL(visadoFile) });
      } catch {
        // Si falla el visado, usar la foto original.
        onChange({ file, type, previewUrl: URL.createObjectURL(file) });
      } finally {
        setVisando(false);
      }
    } else {
      onChange({ file, type, previewUrl: URL.createObjectURL(file) });
    }
  };

  const clear = () => {
    onChange(null);
    setKeptExisting(false);
  };

  const previewUrl = value?.previewUrl ?? (keptExisting ? existingUrl : null);
  const previewType = value?.type ?? (keptExisting ? existingType : null);

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {previewUrl ? (
        <div className="relative w-fit">
          {previewType === "video" ? (
            <video
              src={previewUrl}
              controls
              className="h-40 rounded-lg border border-module-border bg-black object-contain"
            />
          ) : (
            <img
              src={previewUrl}
              alt="Evidencia"
              className="h-40 rounded-lg border border-module-border object-cover"
            />
          )}
          <button
            type="button"
            onClick={clear}
            className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
          >
            <X className="h-3 w-3" />
          </button>
        </div>
      ) : (
        <div className="flex flex-wrap items-center gap-2">
          {visando && (
            <span className="flex items-center gap-1 text-xs text-muted-foreground">
              <Loader2 className="h-3 w-3 animate-spin" /> Estampando visado…
            </span>
          )}
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-2.5 text-sm text-muted-foreground hover:bg-module-soft">
            <Upload className="h-4 w-4 text-module" />
            Subir archivo
            <input
              type="file"
              accept="image/*,video/*"
              capture="environment"
              className="hidden"
              disabled={visando}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const type: LogbookEvidenceType = file.type.startsWith("video/") ? "video" : "foto";
                void handleFile(file, type);
              }}
            />
          </label>
          <CameraCaptureButton onCapture={(f) => void handleFile(f, "foto")} label="Foto" />
          <VideoCaptureButton onCapture={(f) => void handleFile(f, "video")} label="Video" />
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Captura una foto o un video corto como evidencia. Se puede subir un archivo existente o
        usar la cámara del dispositivo. Las fotos se estampan con visado (fecha, hora, GPS).
      </p>
    </div>
  );
}
