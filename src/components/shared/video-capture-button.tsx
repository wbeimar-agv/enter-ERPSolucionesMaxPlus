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
import { Video, Loader2, Square } from "lucide-react";

interface VideoCaptureButtonProps {
  /** Receives the recorded clip as a File (video/webm), ready to upload as evidence. */
  onCapture: (file: File) => void;
  label?: string;
  disabled?: boolean;
}

/**
 * Opens the device camera (getUserMedia) inside a dialog and records a clip with
 * MediaRecorder until the user stops it, returning a video/webm File. Mirrors the
 * permission/error handling of CameraCaptureButton so it drops into the same
 * evidence flows that previously only accepted photos.
 */
export function VideoCaptureButton({
  onCapture,
  label = "Grabar video",
  disabled,
}: VideoCaptureButtonProps) {
  const [open, setOpen] = useState(false);
  const [streaming, setStreaming] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  // True only when the user explicitly pressed "Detener"; the onstop handler uses it
  // to decide whether to deliver the file or discard it (e.g. on dialog close mid-record).
  const deliverRef = useRef(false);

  const stopStream = useCallback(() => {
    deliverRef.current = false;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.stop();
    }
    recorderRef.current = null;
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setStreaming(false);
    setRecording(false);
  }, []);

  useEffect(() => {
    if (!open) {
      stopStream();
      setError(null);
      return;
    }
    let active = true;
    setError(null);
    setStreaming(false);
    setRecording(false);
    chunksRef.current = [];

    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      setError("Tu navegador no soporta la grabación de video.");
      return;
    }

    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: "environment" }, audio: true })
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

    return () => {
      active = false;
      stopStream();
    };
  }, [open, stopStream]);

  const startRecording = () => {
    const stream = streamRef.current;
    if (!stream) return;
    chunksRef.current = [];
    const mimeType = MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : "video/webm";
    try {
      const recorder = new MediaRecorder(stream, { mimeType });
      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      recorder.onstop = () => {
        if (!deliverRef.current) {
          chunksRef.current = [];
          return;
        }
        const blob = new Blob(chunksRef.current, { type: "video/webm" });
        if (blob.size === 0) {
          toast.error("La grabación quedó vacía");
          return;
        }
        const file = new File([blob], `video-${Date.now()}.webm`, { type: "video/webm" });
        onCapture(file);
        setOpen(false);
      };
      recorder.start();
      recorderRef.current = recorder;
      setRecording(true);
    } catch {
      toast.error("No se pudo iniciar la grabación en este navegador");
    }
  };

  const stopRecording = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      deliverRef.current = true;
      recorder.stop();
    }
    setRecording(false);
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
        <Video className="h-4 w-4" />
        {label}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Video className="h-4 w-4" />
              Grabar video de evidencia
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            {error ? (
              <p className="text-sm text-destructive">{error}</p>
            ) : (
              <div className="relative overflow-hidden rounded-md border border-border bg-black">
                <video ref={videoRef} className="h-auto w-full" playsInline muted />
                {!streaming && (
                  <div className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    Iniciando cámara...
                  </div>
                )}
                {recording && (
                  <div className="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-destructive/90 px-2 py-0.5 text-[11px] font-medium text-destructive-foreground">
                    <span className="h-2 w-2 rounded-full bg-white" />
                    REC
                  </div>
                )}
              </div>
            )}
            <p className="text-xs text-muted-foreground">
              {recording
                ? "Grabando… presiona Detener para finalizar y usar el video."
                : "Presiona Grabar para comenzar; el audio del micrófono también se captura."}
            </p>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            {recording ? (
              <Button type="button" variant="destructive" onClick={stopRecording}>
                <Square className="h-4 w-4" />
                Detener
              </Button>
            ) : (
              <Button type="button" disabled={!!error || !streaming} onClick={startRecording}>
                <Video className="h-4 w-4" />
                Grabar
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
