import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Loader2, CheckCircle2, Circle, Camera, FileText, ChevronRight, RefreshCw,
  AlertTriangle, ClipboardList, TrendingUp,
} from "lucide-react";
import {
  getDeviceToken, requestGps, captureSelfie, resolveChecklist, completeChecklistItem,
  type ChecklistItem,
} from "@/lib/marcacion";

type Phase = "loading" | "ready" | "working" | "success" | "error" | "nodevice";

export default function ChecklistTurno() {
  const { token } = useParams<{ token: string }>();
  const [phase, setPhase] = useState<Phase>("loading");
  const [items, setItems] = useState<ChecklistItem[]>([]);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [pct, setPct] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const [workingId, setWorkingId] = useState<string | null>(null);
  const [expandedItem, setExpandedItem] = useState<string | null>(null);

  const deviceToken = getDeviceToken();

  const load = useCallback(async () => {
    if (!token || !deviceToken) {
      if (!deviceToken) { setPhase("nodevice"); return; }
      return;
    }
    setPhase("loading");
    const res = await resolveChecklist(token, deviceToken);
    if (!res) { setErrorMsg("Sin conexión. Intenta de nuevo."); setPhase("error"); return; }
    if (res.error) { setErrorMsg(res.error); setPhase("error"); return; }
    setItems(res.items);
    setDone(res.done);
    setTotal(res.total);
    setPct(res.pct);
    setPhase("ready");
  }, [token, deviceToken]);

  useEffect(() => { load(); }, [load]);

  const complete = async (item: ChecklistItem) => {
    if (!token || !deviceToken) return;
    setWorkingId(item.activityId);
    setPhase("working");
    try {
      // Foto opcional (tomar selfie de la actividad).
      let photoUrl: string | null = null;
      try { photoUrl = await captureSelfie(); } catch { /* sin cámara → sin foto */ }
      // GPS.
      let lat: number | null = null, lng: number | null = null;
      try { const pos = await requestGps(); lat = pos.latitude; lng = pos.longitude; } catch { /* sin gps */ }
      const ok = await completeChecklistItem(token, deviceToken, item.activityId, item.name, photoUrl, null, lat, lng);
      if (!ok) { setErrorMsg("No se pudo registrar. Intenta de nuevo."); setPhase("error"); return; }
      // Actualizar localmente.
      setItems((prev) => prev.map((it) => it.activityId === item.activityId
        ? { ...it, status: "completado", completedAt: new Date().toISOString(), photoUrl }
        : it));
      setDone((d) => d + 1);
      setPct(total > 0 ? Math.round(((done + 1) / total) * 100) : 0);
      setPhase("ready");
    } catch {
      setErrorMsg("No se pudo completar la actividad.");
      setPhase("error");
    } finally {
      setWorkingId(null);
    }
  };

  if (phase === "loading") {
    return (
      <Shell>
        <Loader2 className="h-9 w-9 animate-spin text-primary" />
        <p className="text-base text-muted-foreground">Cargando tu checklist…</p>
      </Shell>
    );
  }

  if (phase === "nodevice") {
    return (
      <Shell>
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-xl font-bold text-foreground">Sin celular registrado</p>
        <p className="px-4 text-center text-sm text-muted-foreground">
          Necesitas registrar tu celular para usar el checklist. Pide a tu supervisor el enlace de registro.
        </p>
      </Shell>
    );
  }

  if (phase === "error") {
    return (
      <Shell>
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-xl font-bold text-foreground">No se pudo cargar</p>
        <p className="px-4 text-center text-sm text-muted-foreground">{errorMsg}</p>
        <button
          type="button"
          onClick={load}
          className="mt-2 flex items-center gap-2 rounded-2xl bg-primary px-6 py-4 text-lg font-bold text-primary-foreground"
          style={{ minHeight: 56 }}
        >
          <RefreshCw className="h-5 w-5" /> Intentar de nuevo
        </button>
      </Shell>
    );
  }

  if (phase === "working") {
    return (
      <Shell>
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="text-lg font-semibold text-foreground">Registrando actividad…</p>
        <p className="text-sm text-muted-foreground">Tomando foto y ubicación.</p>
      </Shell>
    );
  }

  // ===== ready =====
  const allDone = total > 0 && done === total;

  return (
    <Shell>
      <div className="flex w-full items-center gap-2">
        <ClipboardList className="h-6 w-6 text-primary" />
        <h1 className="font-display text-xl font-bold text-foreground">Checklist del turno</h1>
      </div>

      {/* Progreso */}
      <div className="w-full space-y-2">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-sm font-medium text-foreground">
            <TrendingUp className="h-4 w-4 text-primary" /> {done} de {total} completadas
          </span>
          <span className="text-2xl font-bold text-primary">{pct}%</span>
        </div>
        <div className="h-3 w-full overflow-hidden rounded-full bg-muted">
          <div
            className="h-full rounded-full bg-success transition-all"
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {allDone && (
        <div className="flex w-full items-center gap-2 rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success">
          <CheckCircle2 className="h-5 w-5" /> ¡Checklist completo! Buen trabajo.
        </div>
      )}

      {/* Lista de actividades (íconos grandes, cero texto innecesario) */}
      <div className="w-full space-y-2">
        {items.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            No hay actividades asignadas para tu turno hoy.
          </p>
        ) : (
          items.map((item) => {
            const isDone = item.status === "completado";
            const expanded = expandedItem === item.activityId;
            return (
              <div key={item.activityId} className="overflow-hidden rounded-2xl border border-border bg-card">
                <button
                  type="button"
                  onClick={() => isDone ? setExpandedItem(expanded ? null : item.activityId) : complete(item)}
                  disabled={isDone || workingId === item.activityId}
                  className="flex w-full items-center gap-3 p-4 text-left disabled:cursor-default"
                  style={{ minHeight: 72 }}
                >
                  {/* Ícono de estado */}
                  {isDone ? (
                    <CheckCircle2 className="h-10 w-10 shrink-0 text-success" />
                  ) : workingId === item.activityId ? (
                    <Loader2 className="h-10 w-10 shrink-0 animate-spin text-primary" />
                  ) : (
                    <Circle className="h-10 w-10 shrink-0 text-muted-foreground" />
                  )}

                  <div className="min-w-0 flex-1">
                    <p className={`text-base font-semibold ${isDone ? "text-muted-foreground line-through" : "text-foreground"}`}>
                      {item.name}
                    </p>
                    {item.startTime && (
                      <p className="text-xs text-muted-foreground">
                        {fmtShift(item.startTime)}{item.endTime ? ` – ${fmtShift(item.endTime)}` : ""}
                      </p>
                    )}
                  </div>

                  {!isDone && (
                    <span className="flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
                      <Camera className="h-4 w-4" /> Marcar
                    </span>
                  )}
                  {isDone && (
                    <ChevronRight className={`h-5 w-5 text-muted-foreground transition-transform ${expanded ? "rotate-90" : ""}`} />
                  )}
                </button>

                {/* Detalle al expandir (actividad completada) */}
                {expanded && isDone && (
                  <div className="space-y-2 border-t border-border p-4">
                    {item.description && (
                      <p className="text-sm text-muted-foreground">{item.description}</p>
                    )}
                    {item.photoUrl && (
                      <img
                        src={item.photoUrl}
                        alt={item.name}
                        className="h-32 w-full rounded-lg object-cover"
                        crossOrigin="anonymous"
                      />
                    )}
                    {item.completedAt && (
                      <p className="text-xs text-muted-foreground">
                        Completada a las {new Date(item.completedAt).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", hour12: true, timeZone: "America/Bogota" })}
                      </p>
                    )}
                    {item.instructionsUrl && (
                      <a
                        href={item.instructionsUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1 text-sm text-primary underline"
                      >
                        <FileText className="h-4 w-4" /> Ver instrucciones
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      <button
        type="button"
        onClick={load}
        className="flex items-center gap-1 text-xs text-muted-foreground"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Actualizar
      </button>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-start gap-4 bg-background p-4 pt-8">
      <div className="flex w-full max-w-md flex-col items-stretch gap-4">{children}</div>
    </div>
  );
}

function fmtShift(value: string): string {
  const parts = value.split(":");
  if (parts.length < 2) return value;
  let h = Number(parts[0]);
  const m = parts[1];
  const ampm = h >= 12 ? "p.m." : "a.m.";
  h = h % 12 || 12;
  return `${h}:${m} ${ampm}`;
}
