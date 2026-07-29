import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { VideoCaptureButton } from "@/components/shared/video-capture-button";
import { Video, X, Upload } from "lucide-react";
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
}

/**
 * Lets the user attach an evidence file for a logbook entry, either as a photo
 * (file upload or live camera capture) or as a video (MediaRecorder). Produces a
 * File plus its kind ('foto' | 'video') and an object-URL preview; the caller is
 * responsible for uploading the File to the logbook-evidence bucket.
 */
export function EvidenceCaptureField({
  label,
  existingUrl,
  existingType,
  value,
  onChange,
}: EvidenceCaptureFieldProps) {
  const [keptExisting, setKeptExisting] = useState<boolean>(!!existingUrl && !value);

  useEffect(() => {
    setKeptExisting(!!existingUrl && !value);
  }, [existingUrl, value]);

  const handleFile = (file: File, type: LogbookEvidenceType) => {
    onChange({ file, type, previewUrl: URL.createObjectURL(file) });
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
          <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-2.5 text-sm text-muted-foreground hover:bg-module-soft">
            <Upload className="h-4 w-4 text-module" />
            Subir archivo
            <input
              type="file"
              accept="image/*,video/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                const type: LogbookEvidenceType = file.type.startsWith("video/") ? "video" : "foto";
                handleFile(file, type);
              }}
            />
          </label>
          <CameraCaptureButton onCapture={(f) => handleFile(f, "foto")} label="Foto" />
          <VideoCaptureButton onCapture={(f) => handleFile(f, "video")} label="Video" />
        </div>
      )}
      <p className="text-xs text-muted-foreground">
        Captura una foto o un video corto como evidencia. Se puede subir un archivo existente o
        usar la cámara del dispositivo.
      </p>
    </div>
  );
}
