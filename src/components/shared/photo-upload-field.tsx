import { useEffect, useRef, useState } from "react";
import { Camera, X, Loader2 } from "lucide-react";
import { Label } from "@/components/ui/label";
import { usePhotoVisado } from "@/hooks/use-photo-visado";

interface PhotoUploadFieldProps {
  /** Field label rendered above the preview/picker. */
  label?: string;
  /** Currently saved photo URL (shown when no new file has been picked). */
  value: string | null;
  /**
   * Fired whenever the user picks a new file or removes the current one.
   * - `File` → a new photo was chosen (upload it on save).
   * - `null` → the user removed the photo (clear `photo_url` on save).
   * Not fired when the field is left untouched, so the caller can keep `value`.
   */
  onFileSelected: (file: File | null) => void;
  /** Tailwind height class for the preview, e.g. "h-32". */
  previewHeightClass?: string;
  disabled?: boolean;
  /** Si se provee, estampa el visado (logo + fecha/hora + GPS + contexto) en la foto. */
  visadoContext?: string[];
}

/**
 * Reusable photo capture/upload field with preview + remove, mirroring the
 * markup used by the sign/evidence dialogs: a dashed "Tomar o subir foto" picker
 * (with `capture="environment"` so mobile opens the camera), a rounded preview
 * with a destructive remove button, and the Camera icon.
 *
 * Si `visadoContext` está definido, las fotos se estampan con el visado
 * (marca de agua con logo, fecha/hora, coordenadas e información de contexto)
 * antes de entregarlas al caller.
 *
 * Controlled: the caller passes the saved `value` and listens to `onFileSelected`.
 * Internal state only tracks the locally-selected file's preview; reset it by
 * remounting (a `key` that changes per dialog open) or by changing `value`.
 */
export function PhotoUploadField({
  label = "Foto",
  value,
  onFileSelected,
  previewHeightClass = "h-32",
  disabled = false,
  visadoContext,
}: PhotoUploadFieldProps) {
  const { visarPhoto } = usePhotoVisado();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [removed, setRemoved] = useState(false);
  const [visando, setVisando] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  // Reset local selection whenever the saved value changes (e.g. the dialog is
  // reopened with a different record). Callers should also remount via `key`
  // when reopening the same record.
  useEffect(() => {
    setSelectedFile(null);
    setPreview(null);
    setRemoved(false);
  }, [value]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setRemoved(false);

    if (visadoContext) {
      setVisando(true);
      try {
        const blob = await visarPhoto(file, { contextLines: visadoContext });
        const visadoFile = new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
        setSelectedFile(visadoFile);
        setPreview(URL.createObjectURL(visadoFile));
        onFileSelected(visadoFile);
      } catch {
        setSelectedFile(file);
        setPreview(URL.createObjectURL(file));
        onFileSelected(file);
      } finally {
        setVisando(false);
      }
    } else {
      setSelectedFile(file);
      setPreview(URL.createObjectURL(file));
      onFileSelected(file);
    }
    // Allow re-selecting the same file (the change event won't fire otherwise).
    if (inputRef.current) inputRef.current.value = "";
  };

  const handleRemove = () => {
    setSelectedFile(null);
    setPreview(null);
    setRemoved(true);
    onFileSelected(null);
  };

  const showPreview = preview ?? (!removed && value ? value : null);

  return (
    <div className="space-y-2">
      <Label>{label}</Label>
      {showPreview ? (
        <div className="relative w-fit">
          <img
            src={showPreview}
            alt={label}
            className={`${previewHeightClass} rounded-lg border border-module-border object-cover`}
          />
          {!disabled && (
            <button
              type="button"
              onClick={handleRemove}
              className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
              aria-label="Quitar foto"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      ) : (
        <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-3 text-sm text-muted-foreground hover:bg-module-soft">
          {visando ? <Loader2 className="h-4 w-4 animate-spin text-module" /> : <Camera className="h-4 w-4 text-module" />}
          {visando ? "Estampando visado…" : "Tomar o subir foto"}
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            capture="environment"
            className="hidden"
            onChange={handleFileChange}
            disabled={disabled || visando}
          />
        </label>
      )}
    </div>
  );
}
