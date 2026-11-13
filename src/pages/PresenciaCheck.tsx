import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, CheckCircle2, AlertTriangle, MapPin } from "lucide-react";
import { requestGps, speak } from "@/lib/marcacion";

type Phase = "loading" | "ready" | "working" | "success" | "error";

export default function PresenciaCheck() {
  const { token } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<Phase>("ready");
  const [msg, setMsg] = useState("");
  const [inside, setInside] = useState<boolean | null>(null);

  useEffect(() => {
    speak("Confirma tu presencia tocando el botón verde.");
  }, []);

  const confirm = async () => {
    if (!token) return;
    setPhase("working");
    setMsg("Obteniendo tu ubicación…");
    try {
      const pos = await requestGps();
      setMsg("Confirmando…");
      const { data, error } = await supabase.functions.invoke("verify-presence", {
        body: { verificationToken: token, latitude: pos.latitude, longitude: pos.longitude, accuracy: pos.accuracy },
      });
      if (error || (data as { error?: string })?.error) {
        setMsg((data as { error?: string })?.error ?? "No se pudo confirmar.");
        setPhase("error");
        speak("No se pudo confirmar tu presencia.");
        return;
      }
      setInside((data as { insideGeofence?: boolean | null }).insideGeofence ?? null);
      setPhase("success");
      speak("Presencia confirmada. Gracias.");
    } catch (e) {
      setMsg("No se pudo obtener tu ubicación. Activa el GPS e intenta de nuevo.");
      setPhase("error");
    }
  };

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-5 bg-background p-4">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        {phase === "working" && (
          <>
            <Loader2 className="h-10 w-10 animate-spin text-primary" />
            <p className="text-lg font-semibold text-foreground">{msg}</p>
          </>
        )}
        {phase === "ready" && (
          <>
            <MapPin className="h-14 w-14 text-primary" />
            <p className="text-xl font-bold text-foreground">Verificación de presencia</p>
            <p className="text-sm text-muted-foreground">Tu supervisor solicitó confirmar que estás en tu puesto.</p>
            <button
              type="button"
              onClick={confirm}
              className="flex w-full items-center justify-center gap-2 rounded-3xl bg-success px-6 py-8 text-2xl font-bold text-success-foreground shadow-lg"
              style={{ minHeight: 120 }}
            >
              <CheckCircle2 className="h-9 w-9" /> Estoy aquí
            </button>
          </>
        )}
        {phase === "success" && (
          <>
            <CheckCircle2 className="h-24 w-24 text-success" />
            <p className="text-2xl font-bold text-foreground">¡Presencia confirmada!</p>
            <p className="text-sm text-muted-foreground">
              {inside === false ? "Verificada fuera de la geocerca — se registrará para revisión." : "Gracias por confirmar."}
            </p>
          </>
        )}
        {phase === "error" && (
          <>
            <AlertTriangle className="h-12 w-12 text-destructive" />
            <p className="text-lg font-bold text-foreground">No se pudo confirmar</p>
            <p className="text-sm text-muted-foreground">{msg}</p>
            <button
              type="button"
              onClick={() => setPhase("ready")}
              className="rounded-2xl bg-primary px-6 py-4 text-lg font-bold text-primary-foreground"
              style={{ minHeight: 56 }}
            >
              Intentar de nuevo
            </button>
          </>
        )}
      </div>
    </div>
  );
}
