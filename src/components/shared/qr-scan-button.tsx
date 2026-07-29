import { useCallback, useEffect, useRef, useState } from "react";
import jsQR from "jsqr";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ScanLine, Loader2 } from "lucide-react";

interface QrScanButtonProps {
  /** Receives the decoded QR value (the raw string payload). */
  onScan: (value: string) => void;
  label?: string;
  disabled?: boolean;
  /** When true, keeps the dialog open after a successful scan (useful when the caller needs to validate first). */
  keepOpen?: boolean;
}

/**
 * Opens the device camera (getUserMedia) inside a dialog and continuously samples
 * frames with jsQR until a QR is decoded, then returns the raw payload string.
 * Mirrors the permission/error handling of {@link CameraCaptureButton} but decodes
 * instead of capturing a still.
 */
export function QrScanButton({
  onScan,
  label = "Escanear QR",
  disabled,
  keepOpen = false,
}: QrScanButtonProps) {
  const [open, setOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const scanTimer = useRef<number | null>(null);
  const settledRef = useRef(false);

  const stopStream = useCallback(() => {
    if (scanTimer.current !== null) {
      window.clearInterval(scanTimer.current);
      scanTimer.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreaming(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      setError(null);
      return;
    }
    let active = true;
    settledRef.current = false;
    setError(null);
    setStreaming(false);

    if (!navigator.mediaDevices?.getUserMedia) {
      setError("Tu navegador no soporta el acceso a la cámara.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" } })
      .then((stream) => {
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {
            // autoplay can be blocked; the user can press play manually if needed
          });
        }
        setStreaming(true);
        scanTimer.current = window.setInterval(tick, 300);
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

    function tick() {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video || !canvas || video.readyState !== video.HAVE_ENOUGH_DATA) return;
      if (settledRef.current) return;
      const width = video.videoWidth || 640;
      const height = video.videoHeight || 480;
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, width, height);
      const imageData = ctx.getImageData(0, 0, width, height);
      const decoded = jsQR(imageData.data, width, height, { inversionAttempts: "dontInvert" });
      if (decoded && decoded.data) {
        settledRef.current = true;
        stopStream();
        onScan(decoded.data);
        if (!keepOpen) setOpen(false);
      }
    }

    return () => {
      active = false;
      stopStream();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, stopStream]);

  return (
    <>
      <Button type="button" disabled={disabled} onClick={() => setOpen(true)}>
        <ScanLine className="h-4 w-4" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <ScanLine className="h-4 w-4" />
              Escanear código QR
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : (
              <div className="relative overflow-hidden rounded-md border border-border bg-black">
                <video ref={videoRef} className="h-auto w-full" playsInline muted />
                <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                  <div className="h-2/3 w-2/3 rounded-md border-2 border-white/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.35)]" />
                </div>
                {!streaming && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm text-white/90">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Iniciando cámara...
                  </div>
                )}
              </div>
            )}
            <canvas ref={canvasRef} className="hidden" />
            {!error && (
              <p className="text-center text-xs text-muted-foreground">
                Apunta la cámara al QR pegado en la entrada del sitio.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
