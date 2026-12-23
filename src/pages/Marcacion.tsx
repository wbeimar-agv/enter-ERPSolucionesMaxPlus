import { useCallback, useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { Link } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import {
  Loader2, LogIn, LogOut, Lock, Clock, AlertTriangle, CheckCircle2,
  RefreshCw, UserX, Smartphone, MapPin, X, Info, ClipboardList,
} from "lucide-react";
import {
  getDeviceToken, requestGps, captureSelfie, makeIdempotencyKey,
  formatTime, speak, enqueueOffline, getOfflineQueue, removeFromOfflineQueue, isOnline, postPing,
} from "@/lib/marcacion";

interface MarcacionContext {
  error?: string;
  requiresDevice?: boolean;
  deviceInvalid?: boolean;
  site: {
    id: string; name: string; latitude: number | null; longitude: number | null;
    geofenceRadiusM: number; requiresSelfie: boolean; address: string | null;
  } | null;
  checkpointId: string;
  clientId: string;
  serverTime: string;
  bogotaDate: string;
  bogotaTime: string;
  employee?: { id: string; fullName: string; photoUrl: string | null } | null;
  shift?: Record<string, unknown> & { hasShift?: boolean };
}

const EXIT_REASONS = [
  { key: "emergencia_familiar", label: "Emergencia familiar" },
  { key: "cita_medica", label: "Cita médica" },
  { key: "enfermedad", label: "Me siento mal" },
  { key: "tramite_personal", label: "Trámite personal" },
  { key: "otro", label: "Otro motivo" },
];

type Phase = "loading" | "ready" | "working" | "success" | "error";

type DemoScenario = "ontime" | "late" | "too_early" | "locked_exit" | "handover" | "completed";

const DEMO_SCENARIOS: { key: DemoScenario; label: string }[] = [
  { key: "ontime", label: "Ingreso a tiempo" },
  { key: "late", label: "Ingreso tarde" },
  { key: "too_early", label: "Muy temprano" },
  { key: "locked_exit", label: "Salida bloqueada" },
  { key: "handover", label: "Esperando relevo" },
  { key: "completed", label: "Turno completado" },
];

function bogotaNowDate(): Date {
  try {
    return new Date(new Date().toLocaleString("en-US", { timeZone: "America/Bogota" }));
  } catch {
    return new Date();
  }
}

/** Construye contexto de ejemplo (DEMO) según el escenario, para previsualizar la UI. */
function buildDemoCtx(scenario: DemoScenario): MarcacionContext {
  const now = bogotaNowDate();
  const iso = (d: Date) => d.toISOString();
  const shiftBase = {
    hasShift: true,
    shiftName: "Turno demo",
    requiresHandover: false,
    requiresSelfie: true,
  };
  const employee = { id: "demo", fullName: "Lorena Martínez", photoUrl: null };

  const scenarios: Record<DemoScenario, MarcacionContext> = {
    ontime: {
      ...emptyCtx(now),
      employee,
      shift: { ...shiftBase, startTime: iso(new Date(now.getTime() - 2 * 60000)), endTime: iso(new Date(now.getTime() + 8 * 3600000)), hasIngreso: false, hasSalida: false, entryTiming: "ontime", exitLocked: false, exitReason: null, handoverWaiting: false, handoverName: null },
    },
    late: {
      ...emptyCtx(now),
      employee,
      shift: { ...shiftBase, startTime: iso(new Date(now.getTime() - 25 * 60000)), endTime: iso(new Date(now.getTime() + 7 * 3600000)), hasIngreso: false, hasSalida: false, entryTiming: "late", exitLocked: false, exitReason: null, handoverWaiting: false, handoverName: null },
    },
    too_early: {
      ...emptyCtx(now),
      employee,
      shift: { ...shiftBase, startTime: iso(new Date(now.getTime() + 45 * 60000)), endTime: iso(new Date(now.getTime() + 9 * 3600000)), hasIngreso: false, hasSalida: false, entryTiming: "too_early", exitLocked: false, exitReason: null, handoverWaiting: false, handoverName: null },
    },
    locked_exit: {
      ...emptyCtx(now),
      employee,
      shift: { ...shiftBase, startTime: iso(new Date(now.getTime() - 3 * 3600000)), endTime: iso(new Date(now.getTime() + 5 * 3600000)), hasIngreso: true, ingresoTime: iso(new Date(now.getTime() - 3 * 3600000)), hasSalida: false, entryTiming: "ontime", exitLocked: true, exitReason: "before_end", handoverWaiting: false, handoverName: null },
    },
    handover: {
      ...emptyCtx(now),
      employee,
      shift: { ...shiftBase, requiresHandover: true, startTime: iso(new Date(now.getTime() - 7 * 3600000)), endTime: iso(new Date(now.getTime() - 10 * 60000)), hasIngreso: true, ingresoTime: iso(new Date(now.getTime() - 7 * 3600000)), hasSalida: false, entryTiming: "ontime", exitLocked: true, exitReason: "waiting_handover", handoverWaiting: true, handoverName: "Carlos Pérez" },
    },
    completed: {
      ...emptyCtx(now),
      employee,
      shift: { ...shiftBase, startTime: iso(new Date(now.getTime() - 7 * 3600000)), endTime: iso(new Date(now.getTime() - 60 * 60000)), hasIngreso: true, ingresoTime: iso(new Date(now.getTime() - 7 * 3600000)), hasSalida: true, salidaTime: iso(new Date(now.getTime() - 60 * 60000)), entryTiming: "ontime", exitLocked: false, exitReason: null, handoverWaiting: false, handoverName: null },
    },
  };
  return scenarios[scenario];
}

function emptyCtx(now: Date): MarcacionContext {
  return {
    site: { id: "demo", name: "Sede Centro — Cliente demo", latitude: 4.711, longitude: -74.0721, geofenceRadiusM: 100, requiresSelfie: true, address: "Bogotá" },
    checkpointId: "demo", clientId: "demo",
    serverTime: now.toISOString(),
    bogotaDate: now.toISOString().slice(0, 10),
    bogotaTime: now.toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", timeZone: "America/Bogota" }),
    requiresDevice: false,
  };
}

export default function Marcacion() {
  const { token } = useParams<{ token: string }>();
  const [ctx, setCtx] = useState<MarcacionContext | null>(null);
  const [phase, setPhase] = useState<Phase>("loading");
  const [errorMsg, setErrorMsg] = useState("");
  const [workingMsg, setWorkingMsg] = useState("");
  const [result, setResult] = useState<{ type: string; result: string; resultReason: string | null; bogotaTime: string; novelties: string[] } | null>(null);
  const [showExitReasons, setShowExitReasons] = useState(false);
  const [showPlanB, setShowPlanB] = useState(false);
  const [planBCedula, setPlanBCedula] = useState("");
  const [tick, setTick] = useState(0);
  const [demoScenario, setDemoScenario] = useState<DemoScenario>("ontime");

  const deviceToken = getDeviceToken();
  const demoMode = token === "demo";

  const loadContext = useCallback(async () => {
    if (!token) return;
    if (demoMode) {
      setCtx(buildDemoCtx(demoScenario));
      setResult(null);
      setPhase("ready");
      return;
    }
    setPhase("loading");
    try {
      const { data, error } = await supabase.functions.invoke("resolve-marcacion-context", {
        body: { signedToken: token, deviceToken: deviceToken ?? undefined },
      });
      if (error || (data as { error?: string })?.error) {
        setErrorMsg((data as { error?: string })?.error ?? "No se pudo validar el QR.");
        setPhase("error");
        return;
      }
      setCtx(data as MarcacionContext);
      setPhase("ready");
    } catch {
      // Offline: mostrar estado listo con datos mínimos si ya hay contexto, si no, error genérico.
      if (ctx) { setPhase("ready"); return; }
      setErrorMsg("Sin conexión. Revisa tu internet e intenta de nuevo.");
      setPhase("error");
    }
  }, [token, deviceToken, ctx, demoMode, demoScenario]);

  useEffect(() => {
    loadContext();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, demoScenario]);

  // Reloj local (hora de pared Bogota) — refresca cada segundo.
  useEffect(() => {
    const id = window.setInterval(() => setTick((t) => t + 1), 1000);
    return () => window.clearInterval(id);
  }, []);

  // Ping de ubicación cada 3 min mientras el turno está activo (ingreso marcado, sin salida).
  useEffect(() => {
    if (demoMode || !token || !deviceToken) return;
    const s = (ctx?.shift ?? {}) as { hasIngreso?: boolean; hasSalida?: boolean };
    if (!(s.hasIngreso && !s.hasSalida)) return;
    const send = async () => {
      try {
        const pos = await requestGps();
        await postPing(token, deviceToken, pos);
      } catch {
        // sin GPS: no envía (la función maneja ausencia de ping como ausencia)
      }
    };
    const id = window.setInterval(send, 3 * 60 * 1000);
    return () => window.clearInterval(id);
  }, [demoMode, token, deviceToken, ctx]);

  // Reintento de cola offline al volver la conexión.
  useEffect(() => {
    const flush = async () => {
      if (!isOnline()) return;
      const queue = getOfflineQueue();
      for (const item of queue) {
        try {
          const { error } = await supabase.functions.invoke("register-marcacion", { body: item.body });
          if (!error) removeFromOfflineQueue(item.idempotencyKey);
          else break;
        } catch {
          break;
        }
      }
    };
    window.addEventListener("online", flush);
    flush();
    return () => window.removeEventListener("online", flush);
  }, []);

  const bogotaClock = (() => {
    try {
      return new Date().toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: true, timeZone: "America/Bogota" });
    } catch {
      return ctx?.bogotaTime ?? "—";
    }
  })();
  void tick;

  const siteName = ctx?.site?.name ?? "Sede";
  const employee = ctx?.employee ?? null;
  const shift = (ctx?.shift ?? {}) as {
    hasShift?: boolean; shiftName?: string; startTime?: string; endTime?: string;
    hasIngreso?: boolean; ingresoTime?: string; hasSalida?: boolean; salidaTime?: string;
    entryTiming?: string; exitLocked?: boolean; exitReason?: string | null;
    handoverWaiting?: boolean; handoverName?: string | null; requiresHandover?: boolean;
    requiresSelfie?: boolean;
  };

  const submit = async (type: "ingreso" | "salida" | "auto", exitReason?: string, cedula?: string) => {
    if (!token) return;
    const workingText =
      type === "ingreso"
        ? "Registrando tu ingreso…"
        : type === "salida"
        ? "Registrando tu salida…"
        : "Registrando tu marcación…";
    if (demoMode) {
      setPhase("working");
      setWorkingMsg(workingText);
      await new Promise((r) => setTimeout(r, 900));
      setResult({ type, result: "valida", resultReason: null, bogotaTime: bogotaClock.replace(/:\d{2} /, " "), novelties: type === "ingreso" && demoScenario === "late" ? ["tardanza"] : type === "salida" && exitReason ? ["salida_anticipada"] : [] });
      setPhase("success");
      speak(type === "ingreso" ? "Ingreso registrado." : "Salida registrada.");
      return;
    }
    setPhase("working");
    setWorkingMsg(workingText);
    try {
      let selfieUrl: string | null = null;
      const needsSelfie = cedula ? false : (shift.requiresSelfie ?? ctx?.site?.requiresSelfie ?? true);
      if (needsSelfie) {
        setWorkingMsg("Tomando tu foto…");
        selfieUrl = await captureSelfie();
      }
      let gps: { latitude: number; longitude: number; accuracy: number } | null = null;
      if (!cedula) {
        setWorkingMsg("Obteniendo tu ubicación…");
        try {
          gps = await requestGps();
        } catch (e) {
          // Sin GPS: continuar como pendiente (la función lo marca SIN_GPS).
          gps = null;
        }
      }
      const idemDate = ctx?.bogotaDate ?? new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
      const idemKey =
        cedula && type === "auto"
          ? `mk_planb_auto_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
          : makeIdempotencyKey(cedula ? `${type}_planb` : type, idemDate);
      const body: Record<string, unknown> = {
        signedToken: token,
        type,
        idempotencyKey: idemKey,
        latitude: gps?.latitude ?? null,
        longitude: gps?.longitude ?? null,
        accuracy: gps?.accuracy ?? null,
        selfieUrl,
        exitReason: exitReason ?? null,
      };
      if (cedula) body.planBCedula = cedula;
      else if (deviceToken) body.deviceToken = deviceToken;

      let data: { ok?: boolean; error?: string; result?: string; resultReason?: string; bogotaTime?: string; novelties?: string[]; duplicate?: boolean; record?: { type: string; result: string } } | null = null;
      let invokeError: unknown = null;
      try {
        const res = await supabase.functions.invoke("register-marcacion", { body });
        data = res.data as typeof data;
        invokeError = res.error;
      } catch (e) {
        invokeError = e;
      }

      if (invokeError || (data && data.error)) {
        // Offline → encolar.
        if (!isOnline()) {
          enqueueOffline(body, idemKey);
          const offlineType = type === "auto" ? "ingreso" : type;
          setResult({ type: offlineType, result: "pendiente", resultReason: "SIN_CONEXION", bogotaTime: ctx?.bogotaTime ?? "", novelties: [] });
          setPhase("success");
          speak(
            type === "auto"
              ? "Sin conexión. Tu marcación quedó guardada y se enviará cuando vuelva la señal."
              : type === "ingreso"
              ? "Sin conexión. Tu ingreso quedó guardado y se enviará cuando vuelva la señal."
              : "Sin conexión. Tu salida quedó guardada y se enviará cuando vuelva la señal."
          );
          return;
        }
        setErrorMsg((data?.error) ?? "No se pudo registrar. Intenta de nuevo.");
        setPhase("error");
        speak("No se pudo registrar. Intenta de nuevo.");
        return;
      }

      // En Plan B automático el servidor decide si fue ingreso o salida.
      const resolvedType: "ingreso" | "salida" =
        data?.record?.type === "salida"
          ? "salida"
          : data?.record?.type === "ingreso"
          ? "ingreso"
          : type === "auto"
          ? "ingreso"
          : type;
      setResult({
        type: resolvedType,
        result: data?.result ?? data?.record?.result ?? "valida",
        resultReason: data?.resultReason ?? null,
        bogotaTime: data?.bogotaTime ?? ctx?.bogotaTime ?? "",
        novelties: data?.novelties ?? [],
      });
      setPhase("success");
      const ok = (data?.result ?? "valida") === "valida";
      if (resolvedType === "ingreso") {
        speak(ok ? `Ingreso registrado a las ${data?.bogotaTime ?? ""}.` : "Ingreso registrado, pendiente de validación.");
      } else {
        speak(ok ? `Salida registrada a las ${data?.bogotaTime ?? ""}.` : "Salida registrada, pendiente de validación.");
      }
    } catch {
      setErrorMsg("No se pudo completar la marcación.");
      setPhase("error");
      speak("No se pudo completar. Intenta de nuevo.");
    }
  };

  const handleEntrar = () => submit("ingreso");
  const handleSalir = () => submit("salida");
  const handleSalirAntes = (reasonKey: string) => {
    setShowExitReasons(false);
    submit("salida", reasonKey);
  };
  const handlePlanB = () => {
    if (!planBCedula.trim()) return;
    setShowPlanB(false);
    // Plan B: el servidor detecta ingreso o salida según la secuencia del día/turno.
    submit("auto", undefined, planBCedula.trim());
  };

  // ===== Render =====
  if (phase === "loading") {
    return (
      <Shell>
        <Loader2 className="h-9 w-9 animate-spin text-primary" />
        <p className="text-base text-muted-foreground">Validando sede…</p>
      </Shell>
    );
  }

  if (phase === "error") {
    return (
      <Shell>
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-xl font-bold text-foreground">No se pudo marcar</p>
        <p className="px-4 text-center text-sm text-muted-foreground">{errorMsg}</p>
        <button
          type="button"
          onClick={() => loadContext()}
          className="mt-2 flex items-center gap-2 rounded-2xl bg-primary px-6 py-4 text-lg font-bold text-primary-foreground"
          style={{ minHeight: 56 }}
        >
          <RefreshCw className="h-5 w-5" /> Intentar de nuevo
        </button>
      </Shell>
    );
  }

  if (phase === "success" && result) {
    const ok = result.result === "valida";
    return (
      <Shell>
        <CheckCircle2 className={`h-24 w-24 ${ok ? "text-success" : "text-muted-foreground"}`} />
        <p className="text-2xl font-bold text-foreground">
          {result.type === "ingreso" ? "Ingreso registrado" : "Salida registrada"}
        </p>
        <p className="text-3xl font-bold text-primary">{result.bogotaTime || "—"}</p>
        {result.resultReason === "SIN_CONEXION" && (
          <p className="flex items-center gap-2 rounded-lg bg-muted px-4 py-2 text-sm text-muted-foreground">
            <Info className="h-4 w-4" /> Sin conexión: se enviará cuando vuelva la señal.
          </p>
        )}
        {!ok && result.resultReason !== "SIN_CONEXION" && (
          <p className="flex items-center gap-2 rounded-lg bg-muted px-4 py-2 text-sm text-muted-foreground">
            <Info className="h-4 w-4" /> Pendiente de validación por el supervisor.
          </p>
        )}
        {result.novelties.includes("tardanza") && (
          <p className="flex items-center gap-2 text-sm text-destructive">
            <Clock className="h-4 w-4" /> Se registró tardanza.
          </p>
        )}
        {result.novelties.includes("salida_anticipada") && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Info className="h-4 w-4" /> Salida anticipada: queda pendiente de aprobación.
          </p>
        )}
        <button
          type="button"
          onClick={() => loadContext()}
          className="mt-4 flex items-center gap-2 rounded-2xl bg-primary px-6 py-4 text-lg font-bold text-primary-foreground"
          style={{ minHeight: 56 }}
        >
          <CheckCircle2 className="h-5 w-5" /> Listo
        </button>
      </Shell>
    );
  }

  if (phase === "working") {
    return (
      <Shell>
        <Loader2 className="h-12 w-12 animate-spin text-primary" />
        <p className="text-lg font-semibold text-foreground">{workingMsg}</p>
        <p className="text-sm text-muted-foreground">No cierres esta pantalla.</p>
      </Shell>
    );
  }

  // ===== phase ready =====
  const requiresDevice = ctx?.requiresDevice && !employee;

  return (
    <Shell>
      {demoMode && (
        <div className="w-full space-y-2 rounded-2xl border border-primary/30 bg-primary/10 p-3 text-center">
          <p className="text-xs font-bold uppercase tracking-wide text-primary">Demo — datos de ejemplo</p>
          <div className="flex flex-wrap justify-center gap-1">
            {DEMO_SCENARIOS.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setDemoScenario(s.key)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  demoScenario === s.key ? "bg-primary text-primary-foreground" : "bg-background text-muted-foreground border border-border"
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Hora del servidor (Bogotá) */}
      <div className="flex flex-col items-center">
        <p className="text-4xl font-bold tabular-nums text-foreground">{bogotaClock}</p>
        <p className="text-xs text-muted-foreground">Hora oficial (Bogotá)</p>
      </div>

      {/* Sede */}
      <div className="flex items-center gap-2 text-center">
        <MapPin className="h-5 w-5 text-primary" />
        <span className="text-lg font-semibold text-foreground">{siteName}</span>
      </div>

      {/* Empleado o aviso de dispositivo */}
      {employee ? (
        <div className="flex flex-col items-center gap-1">
          {employee.photoUrl && (
            <img src={employee.photoUrl} alt={employee.fullName} className="h-20 w-20 rounded-full border-4 border-primary object-cover" />
          )}
          <p className="text-xl font-bold text-foreground">{employee.fullName}</p>
        </div>
      ) : requiresDevice ? (
        <div className="w-full space-y-3 rounded-2xl border border-border bg-muted/40 p-4 text-center">
          <Smartphone className="mx-auto h-8 w-8 text-primary" />
          <p className="text-sm font-medium text-foreground">
            {ctx?.deviceInvalid ? "Tu celular no está registrado o fue cambiado." : "No tienes un celular registrado."}
          </p>
          <p className="text-xs text-muted-foreground">
            Pide a tu supervisor el enlace para registrar tu celular, o usa Plan B con tu cédula.
          </p>
        </div>
      ) : null}

      {/* Info del turno */}
      {shift.hasShift ? (
        <div className="w-full rounded-2xl border border-border bg-card p-4 text-center">
          <p className="text-sm text-muted-foreground">Tu turno</p>
          <p className="text-lg font-semibold text-foreground">
            {formatTime(shift.startTime ?? null)} — {formatTime(shift.endTime ?? null)}
          </p>
          {shift.requiresHandover && (
            <p className="mt-1 text-xs text-muted-foreground">Turno con relevo</p>
          )}
        </div>
      ) : employee ? (
        <div className="w-full rounded-2xl border border-border bg-muted/40 p-4 text-center">
          <Clock className="mx-auto mb-1 h-6 w-6 text-muted-foreground" />
          <p className="text-sm font-medium text-foreground">No tienes turno programado ahora.</p>
        </div>
      ) : null}

      {/* Estado de marcación */}
      {employee && shift.hasShift && shift.hasIngreso && shift.hasSalida && (
        <div className="flex items-center gap-2 rounded-xl bg-success/10 px-4 py-3 text-sm font-medium text-success">
          <CheckCircle2 className="h-5 w-5" /> Turno completado
        </div>
      )}

      {/* Botones de acción */}
      {employee && shift.hasShift && !shift.hasIngreso && (
        <ActionButton
          variant={shift.entryTiming === "too_early" ? "muted" : "success"}
          disabled={shift.entryTiming === "too_early"}
          onClick={handleEntrar}
          icon={<LogIn className="h-9 w-9" />}
          label="ENTRAR"
        >
          {shift.entryTiming === "too_early" && (
            <span className="flex items-center gap-1 text-sm font-normal opacity-90">
              <Clock className="h-4 w-4" /> Aún no es hora. Inicia a las {formatTime(shift.startTime ?? null)}
            </span>
          )}
          {shift.entryTiming === "late" && (
            <span className="text-sm font-normal opacity-90">Llegaste tarde — igual registra tu ingreso</span>
          )}
        </ActionButton>
      )}

      {employee && shift.hasShift && shift.hasIngreso && !shift.hasSalida && (
        <>
          <ActionButton
            variant={shift.exitLocked ? "muted" : "destructive"}
            disabled={shift.exitLocked}
            onClick={handleSalir}
            icon={shift.exitLocked ? <Lock className="h-9 w-9" /> : <LogOut className="h-9 w-9" />}
            label={shift.exitLocked ? "SALIR BLOQUEADO" : "SALIR"}
          >
            {shift.exitLocked && shift.exitReason === "waiting_handover" && (
              <span className="flex items-center gap-1 text-sm font-normal opacity-90">
                <Clock className="h-4 w-4" /> Esperando al relevo{shift.handoverName ? ` (${shift.handoverName})` : ""}
              </span>
            )}
            {shift.exitLocked && shift.exitReason === "before_end" && (
              <span className="text-sm font-normal opacity-90">Hasta las {formatTime(shift.endTime ?? null)}</span>
            )}
          </ActionButton>
          {shift.exitLocked && shift.exitReason === "before_end" && (
            <button
              type="button"
              onClick={() => setShowExitReasons(true)}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-destructive/40 bg-destructive/10 px-6 py-4 text-base font-bold text-destructive"
              style={{ minHeight: 56 }}
            >
              <AlertTriangle className="h-5 w-5" /> Necesito salir antes
            </button>
          )}
        </>
      )}

      {/* Resumen si ya marcó ingreso */}
      {employee && shift.hasShift && shift.hasIngreso && !shift.hasSalida && !demoMode && (
        <Link
          to={`/checklist/${token}`}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-primary/30 bg-primary/10 px-6 py-4 text-base font-bold text-primary"
          style={{ minHeight: 56 }}
        >
          <ClipboardList className="h-5 w-5" /> Ver checklist del turno
        </Link>
      )}

      {/* Plan B */}
      {!requiresDevice && (
        <button
          type="button"
          onClick={() => setShowPlanB(true)}
          className="flex items-center gap-1 text-xs text-muted-foreground underline"
        >
          <UserX className="h-3.5 w-3.5" /> No tengo celular (Plan B con cédula)
        </button>
      )}

      {requiresDevice && (
        <Link
          to={`/registrar-celular/${""}`}
          className="text-xs text-muted-foreground underline"
          onClick={(e) => {
            e.preventDefault();
            setErrorMsg("Pide a tu supervisor el enlace o QR para registrar tu celular.");
            setPhase("error");
          }}
        >
          Registrar mi celular
        </Link>
      )}

      <button
        type="button"
        onClick={() => loadContext()}
        className="flex items-center gap-1 text-xs text-muted-foreground"
      >
        <RefreshCw className="h-3.5 w-3.5" /> Actualizar
      </button>

      {/* Selector de motivos (salida anticipada) */}
      {showExitReasons && (
        <Overlay onClose={() => setShowExitReasons(false)} title="¿Por qué necesitas salir antes?">
          <div className="grid w-full gap-2">
            {EXIT_REASONS.map((r) => (
              <button
                key={r.key}
                type="button"
                onClick={() => handleSalirAntes(r.key)}
                className="flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-4 text-left text-base font-medium text-foreground"
                style={{ minHeight: 56 }}
              >
                <AlertTriangle className="h-5 w-5 text-destructive" /> {r.label}
              </button>
            ))}
          </div>
        </Overlay>
      )}

      {/* Plan B (cédula) */}
      {showPlanB && (
        <Overlay onClose={() => setShowPlanB(false)} title="Plan B — marca con tu cédula">
          <div className="w-full space-y-3">
            <p className="text-center text-sm text-muted-foreground">
              Ingresa tu número de cédula. El sistema registra tu ingreso en el primer escaneo del
              día y tu salida en el siguiente. La marcación queda pendiente de validación.
            </p>
            <input
              type="text"
              inputMode="numeric"
              value={planBCedula}
              onChange={(e) => setPlanBCedula(e.target.value)}
              placeholder="Cédula"
              className="w-full rounded-xl border border-border bg-background px-4 py-4 text-center text-xl font-semibold text-foreground"
              style={{ minHeight: 56 }}
            />
            <button
              type="button"
              onClick={handlePlanB}
              disabled={!planBCedula.trim()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-primary px-6 py-4 text-lg font-bold text-primary-foreground disabled:opacity-50"
              style={{ minHeight: 56 }}
            >
              <LogIn className="h-6 w-6" /> Registrar marcación
            </button>
          </div>
        </Overlay>
      )}
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center gap-5 bg-background p-4">
      <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center">{children}</div>
    </div>
  );
}

function ActionButton({
  variant, disabled, onClick, icon, label, children,
}: {
  variant: "success" | "destructive" | "muted";
  disabled?: boolean;
  onClick: () => void;
  icon: React.ReactNode;
  label: string;
  children?: React.ReactNode;
}) {
  const cls =
    variant === "success"
      ? "bg-success text-success-foreground"
      : variant === "destructive"
      ? "bg-destructive text-destructive-foreground"
      : "bg-muted text-muted-foreground";
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className={`flex w-full flex-col items-center justify-center gap-1 rounded-3xl px-6 py-8 text-2xl font-bold shadow-lg transition disabled:opacity-70 ${cls}`}
      style={{ minHeight: 120 }}
    >
      <span className="flex items-center gap-3">
        {icon}
        {label}
      </span>
      {children}
    </button>
  );
}

function Overlay({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-background/80 p-4 backdrop-blur-sm">
      <div className="w-full max-w-sm space-y-4 rounded-3xl border border-border bg-card p-6 shadow-xl">
        <div className="flex items-center justify-between">
          <p className="text-lg font-bold text-foreground">{title}</p>
          <button type="button" onClick={onClose} className="rounded-lg p-1 text-muted-foreground">
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
