import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Camera, Loader2, RotateCcw, SwitchCamera } from "lucide-react";

interface CameraCaptureDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCapture: (dataUrl: string) => void;
  title?: string;
}

/**
 * Activa la cámara del equipo (webcam, celular o tablet) y permite tomar
 * una foto que se devuelve como dataURL PNG. Requiere HTTPS en móvil.
 */
export function CameraCaptureDialog({
  open,
  onOpenChange,
  onCapture,
  title = "Tomar foto",
}: CameraCaptureDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [streaming, setStreaming] = useState(false);
  const [starting, setStarting] = useState(false);
  const [snapshot, setSnapshot] = useState<string | null>(null);
  const [supported, setSupported] = useState(true);
  const [facingMode, setFacingMode] = useState<"user" | "environment">("environment");

  const stopStream = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setStreaming(false);
  };

  const startCamera = async (mode: "user" | "environment" = facingMode) => {
    setStarting(true);
    setSnapshot(null);
    stopStream();
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        setSupported(false);
        toast.error("La cámara no está disponible en este navegador");
        return;
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: mode } },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => undefined);
      }
      setStreaming(true);
    } catch {
      toast.error("No se pudo activar la cámara", {
        description: "Revisa los permisos del navegador o usa \"Subir archivo\".",
      });
    } finally {
      setStarting(false);
    }
  };

  const handleFlip = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
    startCamera(next);
  };

  useEffect(() => {
    if (open) {
      startCamera();
    } else {
      stopStream();
      setSnapshot(null);
    }
    return () => stopStream();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const capture = () => {
    const video = videoRef.current;
    if (!video) return;
    const w = video.videoWidth || 640;
    const h = video.videoHeight || 480;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    if (facingMode === "user") {
      ctx.translate(w, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, 0, 0, w, h);
    setSnapshot(canvas.toDataURL("image/png"));
    stopStream();
  };

  const accept = () => {
    if (snapshot) onCapture(snapshot);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>
            Permite el acceso a la cámara para tomar la foto desde este equipo, celular o tablet.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="flex aspect-[4/3] w-full items-center justify-center overflow-hidden rounded-md border border-input bg-black">
            {snapshot ? (
              <img src={snapshot} alt="Captura" className="h-full w-full object-contain" />
            ) : (
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="h-full w-full object-contain"
                style={{ transform: facingMode === "user" ? "scaleX(-1)" : "none" }}
              />
            )}
          </div>
          {starting && !streaming && !snapshot && (
            <p className="text-center text-xs text-muted-foreground">Iniciando cámara…</p>
          )}
          {!supported && (
            <p className="text-center text-xs text-muted-foreground">
              Tu navegador no soporta acceso a la cámara. Usa &quot;Subir archivo&quot;.
            </p>
          )}
        </div>
        <DialogFooter className="gap-2 sm:gap-2">
          {snapshot ? (
            <>
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSnapshot(null);
                  startCamera();
                }}
              >
                <RotateCcw className="h-4 w-4" />
                Tomar otra
              </Button>
              <Button type="button" onClick={accept}>
                Usar foto
              </Button>
            </>
          ) : (
            <div className="flex w-full items-center justify-between gap-2">
              <Button type="button" variant="outline" onClick={handleFlip} disabled={starting || !supported}>
                <SwitchCamera className="h-4 w-4" />
                Girar cámara
              </Button>
              <Button type="button" onClick={capture} disabled={!streaming || starting}>
                {starting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
                Capturar
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
