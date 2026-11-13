import { useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, Camera, CheckCircle2 } from "lucide-react";

const CONSENT_TEXT =
  "Te pedimos autorización para tratar tus datos personales y tomar tu ubicación solo cuando marques tu ingreso y tu salida, según nuestra política de protección de datos. Si estás de acuerdo, toca el botón verde Acepto.";

type Phase = "loading" | "ready" | "capturing" | "done" | "error";

export default function RegisterEmployeeDevice() {
  const { token } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<Phase>("loading");
  const [employeeName, setEmployeeName] = useState("");
  const [employeePhoto, setEmployeePhoto] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    (async () => {
      const { data, error } = await supabase.functions.invoke("register-employee-device", {
        body: { regToken: token, step: "init" },
      });
      if (cancelled) return;
      if (error || (data as { error?: string })?.error) {
        setErrorMsg((data as { error?: string })?.error ?? "No se pudo validar el enlace.");
        setPhase("error");
        return;
      }
      const d = data as { employeeName: string; employeePhoto: string | null };
      setEmployeeName(d.employeeName);
      setEmployeePhoto(d.employeePhoto);
      setPhase("ready");
      // Reproduce el audio del consentimiento.
      try {
        const u = new SpeechSynthesisUtterance(CONSENT_TEXT);
        u.lang = "es-ES";
        u.rate = 0.95;
        window.speechSynthesis.speak(u);
      } catch {
        // ignore si no hay voz
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
  };

  const captureSelfie = async (): Promise<string | null> => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "user" } });
      streamRef.current = stream;
      const video = videoRef.current;
      if (!video) return null;
      video.srcObject = stream;
      await video.play();
      await new Promise((r) => setTimeout(r, 800));
      const canvas = document.createElement("canvas");
      canvas.width = video.videoWidth || 480;
      canvas.height = video.videoHeight || 640;
      const ctx = canvas.getContext("2d");
      if (!ctx) return null;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const blob: Blob = await new Promise((resolve) =>
        canvas.toBlob((b) => resolve(b as Blob), "image/jpeg", 0.8)
      );
      stopCamera();
      const path = `device-${token}-${Date.now()}.jpg`;
      const { data, error } = await supabase.storage
        .from("profile-photos")
        .upload(path, blob, { contentType: "image/jpeg" });
      if (error) return null;
      return supabase.storage.from("profile-photos").getPublicUrl(data.path).data.publicUrl;
    } catch {
      stopCamera();
      return null;
    }
  };

  const handleAccept = async () => {
    if (!token) return;
    setPhase("capturing");
    try {
      window.speechSynthesis.cancel();
      const photoUrl = await captureSelfie();
      const { data, error } = await supabase.functions.invoke("register-employee-device", {
        body: { regToken: token, step: "complete", photoUrl },
      });
      if (error || (data as { error?: string })?.error) {
        setErrorMsg((data as { error?: string })?.error ?? "No se pudo completar el registro.");
        setPhase("error");
        return;
      }
      const d = data as { deviceToken: string; employeeName: string };
      localStorage.setItem("attendance_device_token", d.deviceToken);
      localStorage.setItem("attendance_device_name", d.employeeName);
      // Cookie de respaldo (no HttpOnly: la define el cliente; la función de marcación la usa como respaldo).
      document.cookie = `attendance_device_token=${d.deviceToken}; max-age=63072000; path=/; samesite=lax`;
      setEmployeeName(d.employeeName);
      setPhase("done");
      try {
        const u = new SpeechSynthesisUtterance(`Listo, ${d.employeeName}, ya puedes marcar.`);
        u.lang = "es-ES";
        window.speechSynthesis.speak(u);
      } catch {
        // ignore
      }
    } catch {
      setErrorMsg("No se pudo completar el registro.");
      setPhase("error");
    }
  };

  useEffect(() => () => stopCamera(), []);

  return (
    <div className="flex min-h-screen w-full items-center justify-center bg-background p-4">
      <div className="w-full max-w-sm space-y-6 text-center">
        {phase === "loading" && (
          <div className="flex flex-col items-center gap-3 py-10">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">Validando enlace…</p>
          </div>
        )}

        {phase === "error" && (
          <div className="space-y-3 py-6">
            <p className="text-lg font-semibold text-destructive">No se pudo registrar</p>
            <p className="text-sm text-muted-foreground">{errorMsg}</p>
          </div>
        )}

        {(phase === "ready" || phase === "capturing") && (
          <div className="space-y-5">
            {employeePhoto && (
              <img
                src={employeePhoto}
                alt={employeeName}
                className="mx-auto h-24 w-24 rounded-full border-4 border-primary object-cover"
              />
            )}
            <p className="text-xl font-bold text-foreground">{employeeName}</p>
            <p className="text-base text-muted-foreground">{CONSENT_TEXT}</p>
            <video ref={videoRef} className={phase === "capturing" ? "mx-auto h-40 w-32 rounded-md border border-border object-cover" : "hidden"} playsInline muted />
            <button
              type="button"
              onClick={handleAccept}
              disabled={phase === "capturing"}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-5 text-lg font-bold text-primary-foreground shadow-lg transition hover:bg-primary/90 disabled:opacity-60"
              style={{ minHeight: 64 }}
            >
              {phase === "capturing" ? <Loader2 className="h-6 w-6 animate-spin" /> : <CheckCircle2 className="h-6 w-6" />}
              {phase === "capturing" ? "Un momento…" : "Acepto"}
            </button>
            <p className="flex items-center justify-center gap-1 text-xs text-muted-foreground">
              <Camera className="h-3.5 w-3.5" /> Se tomará una foto de referencia
            </p>
          </div>
        )}

        {phase === "done" && (
          <div className="space-y-4 py-8">
            <CheckCircle2 className="mx-auto h-20 w-20 text-primary" />
            <p className="text-xl font-bold text-foreground">¡Listo, {employeeName}!</p>
            <p className="text-sm text-muted-foreground">
              Ya puedes marcar tu ingreso y salida escaneando el QR de tu sede.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
