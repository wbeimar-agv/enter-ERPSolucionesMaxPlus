import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Camera, Loader2, SwitchCamera } from "lucide-react";

interface CameraCaptureButtonProps {
  /** Receives the captured frame as a File (JPEG), ready to drop into existing upload flows. */
  onCapture: (file: File) => void;
  label?: string;
  disabled?: boolean;
}

/**
 * Opens the device camera (getUserMedia) inside a dialog, lets the user frame and capture a
 * single still frame, and returns it as a JPEG File. Sits next to the existing file selector
 * in approval/signature flows so the contraparte can be photographed live without leaving the app.
 *
 * Includes a camera flip toggle (front/back) for mobile and tablet devices.
 */
export function CameraCaptureButton({
  onCapture,
  label = "Usar cámara",
  disabled,
}: CameraCaptureButtonProps) {
  const [open, setOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreaming(false);
  }, []);

  const startStream = useCallback((mode: "user" | "environment") => {
    stopStream();
    setError(null);
    setStreaming(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Tu navegador no soporta la captura con cámara.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: mode } })
      .then((stream) => {
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
        setStreaming(true);
      })
      .catch((err: unknown) => {
        const name = (err as { name?: string })?.name ?? "";
        if (name === "NotAllowedError" || name === "SecurityError") {
          setError("No se concedió permiso para usar la cámara. Habilita el acceso en tu navegador.");
        } else if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") {
          setError("No se encontró ninguna cámara disponible en este dispositivo.");
        } else {
          setError("No se pudo acceder a la cámara del dispositivo.");
        }
      });
  }, [stopStream]);

  useEffect(() => {
    if (!open) {
      stopStream();
      setError(null);
      return;
    }
    startStream(facingMode);
    return () => {
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handleFlip = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    startStream(next);
  };

  const handleCapture = () => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;
    const width = video.videoWidth || 640;
    const height = video.videoHeight || 480;
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    // Mirror the image if using front camera for natural preview.
    if (facingMode === "user") {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, width, height);
    canvas.toBlob(
      (blob) => {
        if (!blob) {
          toast.error("No se pudo capturar la imagen");
          return;
        }
        const file = new File([blob], `captura-${Date.now()}.jpg`, { type: "image/jpeg" });
        onCapture(file);
        setOpen(false);
      },
      "image/jpeg",
      0.92
    );
  };

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={disabled}
        onClick={() => setOpen(true)}
      >
        <Camera className="h-4 w-4" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Camera className="h-4 w-4" />
              Capturar con la cámara
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : (
              <div className="relative overflow-hidden rounded-md border border-border bg-black">
                <video
                  ref={videoRef}
                  className="h-auto w-full"
                  playsInline
                  muted
                  style={{ transform: facingMode === "user" ? "scaleX(-1)" : "none" }}
                />
                {!streaming && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Iniciando cámara...
                  </div>
                )}
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
          </div>
          <DialogFooter className="flex-row justify-between sm:flex-row sm:justify-between">
            <Button type="button" variant="outline" size="sm" onClick={handleFlip} disabled={!!error}>
              <SwitchCamera className="h-4 w-4" />
              Girar cámara
            </Button>
            <div className="flex gap-2">
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancelar
              </Button>
              <Button type="button" disabled={!!error || !streaming} onClick={handleCapture}>
                <Camera className="h-4 w-4" />
                Capturar
              </Button>
            </div>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
