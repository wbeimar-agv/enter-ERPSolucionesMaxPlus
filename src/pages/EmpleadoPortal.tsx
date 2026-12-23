import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import {
  Loader2, User, ClipboardList, FileText, Shirt, ScrollText, FileSignature,
  Plus, CheckCircle2, Clock, XCircle, AlertTriangle, RefreshCw, Camera, Download, Calendar, ScanLine, Eye, BookOpen, CalendarClock, Info,
} from "lucide-react";
import { getDeviceToken, makeIdempotencyKey, requestGps, speak } from "@/lib/marcacion";
import { QrScanButton } from "@/components/shared/qr-scan-button";

interface PortalData {
  error?: string;
  empleado: {
    nombre: string; cedula: string; foto: string | null; telefono: string | null;
    correo: string | null; direccion: string | null; fechaNacimiento: string | null;
    fechaIngreso: string | null; salarioBase: number | null; nivelEducativo: string | null;
    cargo: string | null;
  };
  novedades: { id: string; type: string; start_date: string; end_date: string | null; hours: number | null; amount: number | null; description: string | null; status: string; support_url: string | null; created_at: string }[];
  planTrabajo: { id: string; recommendations: string | null; work_plan_activities: { id: string; days_of_week: string[]; start_time: string | null; end_time: string | null; activities: { name: string; description: string | null } | null }[] }[];
  dotacion: { id: string; period_label: string; status: string; scheduled_date: string; delivered_date: string | null; items_description: string | null; quantity: number; signed_by_name: string | null; signed_at: string | null }[];
  memorandos: { id: string; subject: string; issued_at: string; status: string; body: string }[];
  contratos: { id: string; contract_number: string | null; start_date: string; end_date: string | null; status: string; position_title: string | null; is_indefinite: boolean; uploaded_pdf_url: string | null }[];
  colillas: { lineId: string; runId: string; period: string; quincena: string; mes: string; year: number | null; month: number | null; netTotal: number; grossTotal: number; workedDays: number; detail: Record<string, unknown> }[];
  marcaciones: { day: string; sede: string; turno: string; inicio: string | null; fin: string | null; ingreso: string | null; salida: string | null; estado: string; indicador: string; detalle: string }[];
  marcKpis: { total: number; tardanzas: number; noMarcados: number; salidasTemprano: number; salidasNoMarcadas: number; cumplidos: number };
  bitacoraClient: { id: string; name: string | null } | null;
  bitacoras: { id: string; title: string | null; description: string | null; status: string; evidenceUrl: string | null; reportedAt: string; clientName: string | null; typeName: string | null }[];
}

const TABS = [
  { key: "marcaciones", label: "Marcaciones", icon: ScanLine },
  { key: "bitacora", label: "Bitácora", icon: BookOpen },
  { key: "novedades", label: "Novedades", icon: FileText },
  { key: "colillas", label: "Colillas", icon: Calendar },
  { key: "turnos", label: "Turnos", icon: CalendarClock },
  { key: "memorandos", label: "Memorandos", icon: ScrollText },
  { key: "dotacion", label: "Dotación", icon: Shirt },
  { key: "contratos", label: "Contratos", icon: FileSignature },
  { key: "datos", label: "Mis datos", icon: User },
  { key: "plan", label: "Plan de trabajo", icon: ClipboardList },
] as const;
type TabKey = (typeof TABS)[number]["key"];

const NOVEDAD_TYPES: { value: string; label: string }[] = [
  { value: "incapacidad", label: "Incapacidad (EPS/ARL)" },
  { value: "permiso_remunerado", label: "Permiso remunerado" },
  { value: "permiso_no_remunerado", label: "Permiso no remunerado (PNR)" },
  { value: "vacaciones", label: "Vacaciones" },
  { value: "horas_extra", label: "Horas extra" },
];

const STATUS_LABEL: Record<string, string> = { pendiente: "Pendiente", aprobada: "Aprobada", rechazada: "Rechazada" };
const STATUS_BADGE: Record<string, "warning" | "success" | "destructive"> = { pendiente: "warning", aprobada: "success", rechazada: "destructive" };
const LOGBOOK_STATUS_LABEL: Record<string, string> = { pendiente: "Pendiente", resuelta: "Resuelta", validada: "Validada", rechazada: "Rechazada" };

function money(n: number | null): string {
  if (n == null) return "—";
  return `$ ${Number(n).toLocaleString("es-CO")}`;
}
function fmtDate(d: string | null): string {
  if (!d) return "—";
  try { return new Date(d + "T00:00:00").toLocaleDateString("es-CO", { day: "2-digit", month: "short", year: "numeric" }); }
  catch { return d; }
}
function fmtWeekdays(arr: string[]): string {
  const map: Record<string, string> = { lunes: "L", martes: "M", miercoles: "X", jueves: "J", viernes: "V", sabado: "S", domingo: "D" };
  return arr.map((d) => map[d] ?? d[0]?.toUpperCase()).join(" ") || "Todos";
}

const PDF_ACCENT: [number, number, number] = [22, 110, 90];

function pdfHeader(doc: jsPDF, title: string, emp: PortalData["empleado"]): number {
  doc.setFontSize(15);
  doc.setTextColor(20, 20, 20);
  doc.text(title, 105, 18, { align: "center" });
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(`${emp.nombre} · C.C. ${emp.cedula}${emp.cargo ? " · " + emp.cargo : ""}`, 105, 25, { align: "center" });
  doc.setTextColor(20, 20, 20);
  return 32;
}

function downloadPlanPdf(p: PortalData["planTrabajo"][number], emp: PortalData["empleado"]) {
  const doc = new jsPDF();
  let y = pdfHeader(doc, "Plan de trabajo", emp);
  if (p.recommendations) {
    doc.setFontSize(9);
    const lines = doc.splitTextToSize(p.recommendations, 180);
    doc.text(lines, 14, y);
    y += lines.length * 4.5 + 4;
  }
  const acts = p.work_plan_activities ?? [];
  autoTable(doc, {
    startY: y,
    head: [["Actividad", "Días", "Horario", "Descripción"]],
    body: acts.map((a) => [
      a.activities?.name ?? "—",
      fmtWeekdays(a.days_of_week),
      [a.start_time, a.end_time].filter(Boolean).join(" – ") || "—",
      a.activities?.description ?? "—",
    ]),
    styles: { fontSize: 8, cellPadding: 2 },
    headStyles: { fillColor: PDF_ACCENT },
  });
  doc.save("plan-de-trabajo.pdf");
}

function downloadMemoPdf(m: PortalData["memorandos"][number], emp: PortalData["empleado"]) {
  const doc = new jsPDF();
  let y = pdfHeader(doc, "Memorando", emp);
  doc.setFontSize(11);
  doc.text(m.subject, 14, y);
  y += 6;
  doc.setFontSize(9);
  doc.setTextColor(90, 90, 90);
  doc.text(`Fecha: ${fmtDate(m.issued_at)}   Estado: ${m.status}`, 14, y);
  y += 8;
  doc.setTextColor(20, 20, 20);
  const lines = doc.splitTextToSize(m.body || "", 180);
  doc.text(lines, 14, y);
  doc.save(`memorando.pdf`);
}

function downloadDotacionPdf(i: PortalData["dotacion"][number], emp: PortalData["empleado"]) {
  const doc = new jsPDF();
  const y = pdfHeader(doc, "Constancia de dotación", emp);
  autoTable(doc, {
    startY: y,
    head: [["Campo", "Detalle"]],
    body: [
      ["Periodo", i.period_label],
      ["Estado", i.status === "entregada" ? "Entregada" : "Pendiente"],
      ["Fecha programada", fmtDate(i.scheduled_date)],
      ["Fecha entregada", fmtDate(i.delivered_date)],
      ["Cantidad", String(i.quantity ?? "—")],
      ["Elementos", i.items_description ?? "—"],
      ["Recibido por", i.signed_by_name ?? "—"],
    ],
    styles: { fontSize: 9, cellPadding: 2 },
    headStyles: { fillColor: PDF_ACCENT },
  });
  doc.save("dotacion.pdf");
}

async function downloadContractPdf(c: PortalData["contratos"][number]) {
  if (!c.uploaded_pdf_url) return;
  try {
    const res = await fetch(c.uploaded_pdf_url);
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = c.contract_number ? `contrato-${c.contract_number}.pdf` : "contrato.pdf";
    a.click();
    URL.revokeObjectURL(url);
  } catch {
    window.open(c.uploaded_pdf_url, "_blank");
  }
}

export default function EmpleadoPortal() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<PortalData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [tab, setTab] = useState<TabKey>("marcaciones");
  const [showNovedadForm, setShowNovedadForm] = useState(false);
  const [selectedColilla, setSelectedColilla] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const { data: res, error: invokeErr } = await supabase.functions.invoke("resolve-employee-portal", {
        body: { portalToken: token, action: "init" },
      });
      if (invokeErr || (res as { error?: string })?.error) {
        setError((res as { error?: string })?.error ?? "No se pudo cargar el portal.");
        setData(null);
      } else {
        setData(res as PortalData);
        setError("");
      }
    } catch {
      setError("Sin conexión. Intenta de nuevo.");
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => { load(); }, [load]);

  const colillaDetail = useMemo(() => data?.colillas.find((c) => c.lineId === selectedColilla) ?? null, [data, selectedColilla]);

  if (loading && !data) {
    return <Centered><Loader2 className="h-8 w-8 animate-spin text-primary" /></Centered>;
  }
  if (error && !data) {
    return (
      <Centered>
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-xl font-bold text-foreground">Portal no disponible</p>
        <p className="max-w-sm text-center text-sm text-muted-foreground">{error}</p>
        <button type="button" onClick={load} className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-bold text-primary-foreground">
          <RefreshCw className="h-4 w-4" /> Reintentar
        </button>
      </Centered>
    );
  }
  if (!data) return null;

  return (
    <div className="min-h-screen bg-background">
      {/* Encabezado */}
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-3xl items-center gap-3 px-4 py-4">
          {data.empleado.foto ? (
            <img src={data.empleado.foto} alt={data.empleado.nombre} className="h-12 w-12 rounded-full object-cover" crossOrigin="anonymous" />
          ) : (
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-primary text-primary-foreground">
              <User className="h-6 w-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate font-display text-lg font-bold text-foreground">{data.empleado.nombre}</p>
            <p className="truncate text-xs text-muted-foreground">{data.empleado.cargo ?? "—"} · C.C. {data.empleado.cedula}</p>
          </div>
          <button type="button" onClick={load} className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted" title="Actualizar">
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
        {/* Botones de opciones en cuadrícula (estilo calculadora, 2 por fila, sin scroll) */}
        <div className="mx-auto max-w-md px-4 pb-4">
          <div className="grid grid-cols-2 gap-2.5">
            {TABS.map((t) => {
              const Icon = t.icon;
              const active = tab === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => { setTab(t.key); setShowNovedadForm(false); setSelectedColilla(null); }}
                  className={`flex h-24 flex-col items-center justify-center gap-1.5 rounded-2xl border p-2 text-center transition active:scale-95 ${
                    active
                      ? "border-primary bg-primary text-primary-foreground shadow"
                      : "border-border bg-card text-foreground hover:border-primary/40 hover:bg-muted"
                  }`}
                >
                  <Icon className="h-7 w-7 shrink-0" />
                  <span className="text-xs font-semibold leading-tight sm:text-[13px]">{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-4 p-4 md:p-6">
        {tab === "bitacora" && <BitacoraTab ctx={data.bitacoraClient} cargo={data.empleado.cargo} items={data.bitacoras} token={token!} onCreated={load} />}
        {tab === "datos" && <MisDatosTab emp={data.empleado} />}
        {tab === "plan" && <PlanTrabajoTab planes={data.planTrabajo} emp={data.empleado} />}
        {tab === "novedades" && (
          <NovedadesTab novedades={data.novedades} token={token!} onCreated={load} showForm={showNovedadForm} setShowForm={setShowNovedadForm} />
        )}
        {tab === "marcaciones" && <MarcacionScanTab cedula={data.empleado.cedula} marcaciones={data.marcaciones} onDone={load} />}
        {tab === "colillas" && (
          <ColillasTab colillas={data.colillas} selected={selectedColilla} onSelect={setSelectedColilla} detail={colillaDetail} emp={data.empleado} />
        )}
        {tab === "turnos" && <TurnosTab token={token!} emp={data.empleado} />}
        {tab === "dotacion" && <DotacionTab items={data.dotacion} emp={data.empleado} />}
        {tab === "memorandos" && <MemorandosTab items={data.memorandos} emp={data.empleado} />}
        {tab === "contratos" && <ContratosTab items={data.contratos} />}
      </main>
    </div>
  );
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background p-6 text-center">{children}</div>;
}

function Card({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return <div className={`rounded-xl border border-border bg-card p-4 ${className}`}>{children}</div>;
}
function Field({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="text-sm font-medium text-foreground">{value || "—"}</p>
    </div>
  );
}

function MisDatosTab({ emp }: { emp: PortalData["empleado"] }) {
  return (
    <Card>
      <div className="grid grid-cols-2 gap-4">
        <Field label="Nombre completo" value={emp.nombre} />
        <Field label="Cédula" value={emp.cedula} />
        <Field label="Cargo" value={emp.cargo} />
        <Field label="Salario base" value={money(emp.salarioBase)} />
        <Field label="Fecha de ingreso" value={fmtDate(emp.fechaIngreso)} />
        <Field label="Fecha de nacimiento" value={fmtDate(emp.fechaNacimiento)} />
        <Field label="Teléfono" value={emp.telefono} />
        <Field label="Correo" value={emp.correo} />
        <Field label="Dirección" value={emp.direccion} />
        <Field label="Nivel educativo" value={emp.nivelEducativo} />
      </div>
    </Card>
  );
}

function BitacoraTab({ ctx, cargo, items, token, onCreated }: {
  ctx: PortalData["bitacoraClient"]; cargo: string | null; items: PortalData["bitacoras"]; token: string; onCreated: () => void;
}) {
  const [showForm, setShowForm] = useState(false);
  if (!ctx) {
    return (
      <Card>
        <div className="flex items-start gap-3">
          <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          <p className="text-sm text-muted-foreground">No tienes un cliente asignado actualmente. Pide a tu supervisor que te asigne a un cliente para poder registrar bitácoras.</p>
        </div>
      </Card>
    );
  }
  return (
    <div className="space-y-4">
      {!showForm ? (
        <button type="button" onClick={() => setShowForm(true)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-4 text-base font-bold text-primary-foreground shadow-sm">
          <Plus className="h-5 w-5" /> Registrar bitácora
        </button>
      ) : (
        <BitacoraForm ctx={ctx} cargo={cargo} token={token} onCancel={() => setShowForm(false)} onCreated={() => { setShowForm(false); onCreated(); }} />
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Mis bitácoras ({items.length})</p>
        {items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Sin bitácoras registradas.</p>
        ) : items.map((b) => (
          <Card key={b.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{b.typeName ?? "Bitácora"} · {b.clientName ?? "Cliente"}</p>
                <p className="text-xs text-muted-foreground">{fmtDate(b.reportedAt)}</p>
                {b.description && <p className="mt-1 text-xs text-muted-foreground">{b.description}</p>}
                {b.evidenceUrl && (
                  <a href={b.evidenceUrl} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs text-primary underline">
                    <Camera className="h-3 w-3" /> Ver evidencia
                  </a>
                )}
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                b.status === "validada" ? "bg-success/15 text-success"
                  : b.status === "rechazada" ? "bg-destructive/15 text-destructive"
                  : b.status === "resuelta" ? "bg-primary/15 text-primary"
                  : "bg-muted text-muted-foreground"
              }`}>
                {LOGBOOK_STATUS_LABEL[b.status] ?? b.status}
              </span>
            </div>
          </Card>
        ))}
      </div>
      <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Las bitácoras quedan pendientes hasta que el supervisor las valide.</p>
    </div>
  );
}

function BitacoraForm({ ctx, cargo, token, onCancel, onCreated }: {
  ctx: PortalData["bitacoraClient"]; cargo: string | null; token: string; onCancel: () => void; onCreated: () => void;
}) {
  const [description, setDescription] = useState("");
  const [evidenceUrl, setEvidenceUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const uploadEvidence = async (file: File) => {
    setUploading(true);
    try {
      const path = `bitacora-${token}-${Date.now()}.jpg`;
      const blob: Blob = file.type === "image/jpeg" ? file : await new Promise((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => {
          URL.revokeObjectURL(url);
          const c = document.createElement("canvas");
          const w = Math.min(img.width, 1600);
          c.width = w;
          c.height = Math.round(img.height * w / img.width);
          c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
          c.toBlob((b) => resolve(b as Blob), "image/jpeg", 0.8);
        };
        img.src = url;
      });
      const { data, error } = await supabase.storage.from("profile-photos").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      setEvidenceUrl(supabase.storage.from("profile-photos").getPublicUrl(data.path).data.publicUrl);
    } catch {
      // evidencia opcional: si falla, el empleado aún puede registrar con el texto
    } finally { setUploading(false); }
  };

  const submit = async () => {
    if (!description.trim()) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("resolve-employee-portal", {
        body: { portalToken: token, action: "create_bitacora", description: description.trim(), evidenceUrl },
      });
      if (error || (data as { error?: string })?.error) {
        alert((data as { error?: string })?.error ?? "No se pudo registrar la bitácora");
        return;
      }
      onCreated();
    } catch {
      alert("No se pudo registrar la bitácora");
    } finally { setSubmitting(false); }
  };

  return (
    <Card>
      <div className="space-y-3">
        <p className="text-sm font-bold text-foreground">Nueva bitácora</p>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cliente" value={ctx.name ?? "—"} />
          <Field label="Cargo" value={cargo ?? "—"} />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Descripción</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={3} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" placeholder="Describe la novedad o necesidad..." />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Evidencia (foto)</label>
          <div className="mt-1 flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground hover:bg-muted">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              {evidenceUrl ? "Cambiar" : "Subir foto"}
              <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadEvidence(f); }} />
            </label>
            {evidenceUrl && <span className="flex items-center gap-1 text-xs text-success"><CheckCircle2 className="h-3 w-3" /> Cargada</span>}
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onCancel} className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground">Cancelar</button>
          <button type="button" onClick={submit} disabled={!description.trim() || submitting} className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Registrar"}
          </button>
        </div>
      </div>
    </Card>
  );
}

function PlanTrabajoTab({ planes, emp }: { planes: PortalData["planTrabajo"]; emp: PortalData["empleado"] }) {
  if (planes.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No tienes instructivo de trabajo asignado.</p>;
  return (
    <div className="space-y-3">
      <div className="rounded-lg bg-primary/10 p-3 text-center">
        <p className="text-sm font-bold text-foreground">Instructivo de trabajo</p>
        <p className="text-xs text-muted-foreground">Cargo: {emp.cargo ?? "—"}</p>
      </div>
      {planes.map((p) => (
        <Card key={p.id}>
          <div className="mb-3 flex items-start justify-between gap-2">
            {p.recommendations ? (
              <p className="text-sm text-muted-foreground">{p.recommendations}</p>
            ) : (
              <span />
            )}
            <button type="button" onClick={() => downloadPlanPdf(p, emp)} className="flex shrink-0 items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
              <Download className="h-3.5 w-3.5" /> PDF
            </button>
          </div>
          <div className="space-y-2">
            {(p.work_plan_activities ?? []).map((a) => (
              <div key={a.id} className="flex items-start gap-3 rounded-lg bg-muted/40 p-3">
                <ClipboardList className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-medium text-foreground">{a.activities?.name ?? "Actividad"}</p>
                  {a.activities?.description && <p className="text-xs text-muted-foreground">{a.activities.description}</p>}
                  <div className="mt-1 flex flex-wrap gap-2 text-xs text-muted-foreground">
                    <span>Días: {fmtWeekdays(a.days_of_week)}</span>
                    {a.start_time && <span>{a.start_time}{a.end_time ? ` – ${a.end_time}` : ""}</span>}
                  </div>
                </div>
              </div>
            ))}
            {(!p.work_plan_activities || p.work_plan_activities.length === 0) && (
              <p className="text-sm text-muted-foreground">Sin actividades detalladas.</p>
            )}
          </div>
        </Card>
      ))}
    </div>
  );
}

function NovedadesTab({ novedades, token, onCreated, showForm, setShowForm }: {
  novedades: PortalData["novedades"]; token: string; onCreated: () => void; showForm: boolean; setShowForm: (v: boolean) => void;
}) {
  return (
    <div className="space-y-4">
      {!showForm ? (
        <button type="button" onClick={() => setShowForm(true)} className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">
          <Plus className="h-4 w-4" /> Generar novedad
        </button>
      ) : (
        <NovedadForm token={token} onCancel={() => setShowForm(false)} onCreated={() => { setShowForm(false); onCreated(); }} />
      )}

      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Mis novedades ({novedades.length})</p>
        {novedades.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Sin novedades registradas.</p>
        ) : novedades.map((n) => (
          <Card key={n.id}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-foreground">{NOVEDAD_TYPES.find((t) => t.value === n.type)?.label ?? n.type}</p>
                <p className="text-xs text-muted-foreground">{fmtDate(n.start_date)}{n.end_date ? ` → ${fmtDate(n.end_date)}` : ""}</p>
                {n.hours != null && <p className="text-xs text-muted-foreground">{n.hours} horas</p>}
                {n.amount != null && <p className="text-xs text-muted-foreground">{money(n.amount)}</p>}
                {n.description && <p className="mt-1 text-xs text-muted-foreground">{n.description}</p>}
                {n.support_url && <a href={n.support_url} target="_blank" rel="noreferrer" className="mt-1 flex items-center gap-1 text-xs text-primary underline"><FileText className="h-3 w-3" /> Ver soporte</a>}
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${
                n.status === "aprobada" ? "bg-success/15 text-success" : n.status === "rechazada" ? "bg-destructive/15 text-destructive" : "bg-primary/15 text-primary"
              }`}>
                {STATUS_LABEL[n.status] ?? n.status}
              </span>
            </div>
          </Card>
        ))}
      </div>
      <p className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="h-3 w-3" /> Las novedades quedan pendientes hasta que Recursos Humanos las valide.</p>
    </div>
  );
}

function NovedadForm({ token, onCancel, onCreated }: { token: string; onCancel: () => void; onCreated: () => void }) {
  const [type, setType] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [hours, setHours] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [supportUrl, setSupportUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const uploadSupport = async (file: File) => {
    setUploading(true);
    try {
      const path = `novedad-${token}-${Date.now()}.jpg`;
      // Re-encode as JPEG to keep size small.
      const blob: Blob = file.type === "image/jpeg" ? file : await new Promise((resolve) => {
        const img = new Image();
        const url = URL.createObjectURL(file);
        img.onload = () => { URL.revokeObjectURL(url); const c = document.createElement("canvas"); const w = Math.min(img.width, 1600); c.width = w; c.height = Math.round(img.height * w / img.width); c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height); c.toBlob((b) => resolve(b as Blob), "image/jpeg", 0.8); };
        img.src = url;
      });
      const { data, error } = await supabase.storage.from("profile-photos").upload(path, blob, { contentType: "image/jpeg" });
      if (error) throw error;
      setSupportUrl(supabase.storage.from("profile-photos").getPublicUrl(data.path).data.publicUrl);
    } catch {
      // ignore — soporte opcional
    } finally { setUploading(false); }
  };

  const submit = async () => {
    if (!type || !startDate) return;
    setSubmitting(true);
    try {
      const { data, error } = await supabase.functions.invoke("resolve-employee-portal", {
        body: { portalToken: token, action: "create_novedad", type, startDate, endDate: endDate || null, hours: hours ? Number(hours) : null, amount: amount ? Number(amount) : null, description: description || null, supportUrl },
      });
      if (error || (data as { error?: string })?.error) {
        alert((data as { error?: string })?.error ?? "No se pudo crear la novedad");
        return;
      }
      onCreated();
    } catch {
      alert("No se pudo crear la novedad");
    } finally { setSubmitting(false); }
  };

  return (
    <Card>
      <div className="space-y-3">
        <p className="text-sm font-bold text-foreground">Nueva novedad</p>
        <div>
          <label className="text-xs text-muted-foreground">Tipo</label>
          <select value={type} onChange={(e) => setType(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground">
            <option value="">Selecciona…</option>
            {NOVEDAD_TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">Fecha inicio</label>
            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Fecha fin</label>
            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
          </div>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="text-xs text-muted-foreground">Horas</label>
            <input type="number" value={hours} onChange={(e) => setHours(e.target.value)} placeholder="0" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
          </div>
          <div>
            <label className="text-xs text-muted-foreground">Monto</label>
            <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
          </div>
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Descripción</label>
          <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} className="mt-1 w-full rounded-lg border border-border bg-background px-3 py-2.5 text-sm text-foreground" />
        </div>
        <div>
          <label className="text-xs text-muted-foreground">Soporte (foto/documento)</label>
          <div className="mt-1 flex items-center gap-2">
            <label className="flex cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-sm text-foreground hover:bg-muted">
              {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Camera className="h-4 w-4" />}
              {supportUrl ? "Cambiar" : "Subir"}
              <input type="file" accept="image/*,.pdf" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) uploadSupport(f); }} />
            </label>
            {supportUrl && <span className="flex items-center gap-1 text-xs text-success"><CheckCircle2 className="h-3 w-3" /> Cargado</span>}
          </div>
        </div>
        <div className="flex gap-2 pt-2">
          <button type="button" onClick={onCancel} className="flex-1 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground">Cancelar</button>
          <button type="button" onClick={submit} disabled={!type || !startDate || submitting} className="flex-1 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground disabled:opacity-50">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Enviar"}
          </button>
        </div>
      </div>
    </Card>
  );
}

function ColillasTab({ colillas, selected, onSelect, detail, emp }: {
  colillas: PortalData["colillas"]; selected: string | null; onSelect: (id: string) => void; detail: PortalData["colillas"][number] | null; emp: PortalData["empleado"];
}) {
  if (colillas.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">No hay colillas de pago disponibles.</p>;

  const downloadPdf = (c: PortalData["colillas"][number]) => {
    const d = c.detail ?? {};
    const rows: [string, number | null][] = [
      ["Días trabajados", c.workedDays],
      ["Salario ordinario", (d.ordinary_pay as number) ?? null],
      ["Extras diurnas", (d.extra_diurna_pay as number) ?? null],
      ["Extras nocturnas", (d.extra_nocturna_pay as number) ?? null],
      ["Recargo nocturno", (d.recargo_nocturno_pay as number) ?? null],
      ["Dominical/festivo", (d.dominical_festivo_pay as number) ?? null],
      ["Auxilio transporte", (d.transport_allowance as number) ?? null],
      ["Salud", d.health_deduction != null ? -(d.health_deduction as number) : null],
      ["Pensión", d.pension_deduction != null ? -(d.pension_deduction as number) : null],
    ];
    const doc = new jsPDF();
    doc.setFontSize(15);
    doc.text("Comprobante de pago", 105, 18, { align: "center" });
    doc.setFontSize(10);
    doc.text(`${c.mes}${c.year ? " " + c.year : ""} · ${c.quincena}`, 105, 25, { align: "center" });
    doc.setFontSize(9);
    doc.text(`Empleado: ${emp.nombre}`, 14, 34);
    doc.text(`C.C.: ${emp.cedula}   Cargo: ${emp.cargo ?? "—"}`, 14, 39);
    autoTable(doc, {
      startY: 44,
      head: [["Concepto", "Valor"]],
      body: rows.filter(([, v]) => v != null && v !== 0).map(([l, v]) => [l, money(v)]),
      foot: [["Total devengado", money(c.grossTotal)], ["Neto a pagar", money(c.netTotal)]],
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: [22, 110, 90] },
      footStyles: { fillColor: [240, 240, 238], textColor: [22, 110, 90], fontStyle: "bold" },
    });
    doc.save(`colilla-${c.mes}-${c.quincena.replace(/\s+/g, "-")}.pdf`);
  };

  if (detail) {
    const d = detail.detail ?? {};
    const rows: { label: string; value: number | null }[] = [
      { label: "Días trabajados", value: detail.workedDays },
      { label: "Salario ordinario", value: (d.ordinary_pay as number) ?? null },
      { label: "Horas ordinarias", value: (d.ordinary_hours as number) ?? null },
      { label: "Extras diurnas", value: (d.extra_diurna_pay as number) ?? null },
      { label: "Extras nocturnas", value: (d.extra_nocturna_pay as number) ?? null },
      { label: "Recargo nocturno", value: (d.recargo_nocturno_pay as number) ?? null },
      { label: "Dominical/festivo", value: (d.dominical_festivo_pay as number) ?? null },
      { label: "Auxilio transporte", value: (d.transport_allowance as number) ?? null },
      { label: "Novedades (bonos)", value: (d.novedades_bonuses as number) ?? null },
      { label: "Salud", value: d.health_deduction != null ? -(d.health_deduction as number) : null },
      { label: "Pensión", value: d.pension_deduction != null ? -(d.pension_deduction as number) : null },
      { label: "Novedades (descuentos)", value: d.novedades_deductions != null ? -(d.novedades_deductions as number) : null },
    ];
    return (
      <div className="space-y-3">
        <button type="button" onClick={() => onSelect("")} className="flex items-center gap-1 text-sm text-primary">
          ← Volver a las colillas
        </button>
        <Card>
          <div className="mb-3 text-center">
            <p className="text-xs text-muted-foreground">Colilla de pago</p>
            <p className="text-lg font-bold text-foreground">{detail.mes}{detail.year ? " " + detail.year : ""}</p>
            <p className="text-sm font-medium text-primary">{detail.quincena}</p>
          </div>
          <div className="space-y-1.5">
            {rows.filter((r) => r.value != null && r.value !== 0).map((r, i) => (
              <div key={i} className="flex justify-between text-sm">
                <span className="text-muted-foreground">{r.label}</span>
                <span className={`font-medium ${r.value < 0 ? "text-destructive" : "text-foreground"}`}>{money(r.value)}</span>
              </div>
            ))}
          </div>
          <div className="mt-3 flex justify-between border-t border-border pt-3">
            <span className="text-sm font-bold text-foreground">Total devengado</span>
            <span className="text-sm font-bold text-foreground">{money(detail.grossTotal)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-base font-bold text-primary">Neto a pagar</span>
            <span className="text-base font-bold text-primary">{money(detail.netTotal)}</span>
          </div>
          <button type="button" onClick={() => downloadPdf(detail)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-3 text-sm font-bold text-primary-foreground">
            <Download className="h-4 w-4" /> Descargar colilla
          </button>
        </Card>
      </div>
    );
  }
  return (
    <div className="space-y-2">
      <p className="text-xs font-medium text-muted-foreground">Selecciona un mes / quincena</p>
      {colillas.map((c) => (
        <div key={c.lineId} className="flex items-center justify-between rounded-xl border border-border bg-card p-4">
          <button type="button" onClick={() => onSelect(c.lineId)} className="flex-1 text-left">
            <p className="text-sm font-semibold text-foreground">{c.mes}{c.year ? " " + c.year : ""}</p>
            <p className="text-xs text-muted-foreground">{c.quincena} · {c.workedDays} días</p>
          </button>
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-xs text-muted-foreground">Neto</p>
              <p className="text-lg font-bold text-primary">{money(c.netTotal)}</p>
            </div>
            <button type="button" onClick={() => downloadPdf(c)} className="rounded-lg border border-border p-2 text-muted-foreground hover:bg-muted" title="Descargar colilla">
              <Download className="h-4 w-4" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

const MONTHS_ES = ["Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio", "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre"];

interface ShiftCell { turno: string; inicio: string | null; fin: string | null; sede: string; }

function TurnosTab({ token, emp }: { token: string; emp: PortalData["empleado"] }) {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth()); // 0-based
  const [byDay, setByDay] = useState<Map<string, ShiftCell>>(new Map());
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    (async () => {
      const { data, error } = await supabase.functions.invoke("resolve-employee-portal", {
        body: { portalToken: token, action: "get_turnos", year, month: month + 1 },
      });
      if (!active) return;
      if (error || !data) { setByDay(new Map()); setLoading(false); return; }
      const entries = ((data as { entries?: Array<{ day: string; shiftName: string | null; shiftCode: string | null; startTime: string | null; endTime: string | null; siteName: string | null }> }).entries) ?? [];
      const m = new Map<string, ShiftCell>();
      for (const e of entries) m.set(e.day, { turno: e.shiftName ?? e.shiftCode ?? "—", inicio: e.startTime, fin: e.endTime, sede: e.siteName ?? "—" });
      setByDay(m);
      setLoading(false);
    })();
    return () => { active = false; };
  }, [token, year, month]);

  const prevMonth = () => { if (month === 0) { setMonth(11); setYear((y) => y - 1); } else setMonth((m) => m - 1); };
  const nextMonth = () => { if (month === 11) { setMonth(0); setYear((y) => y + 1); } else setMonth((m) => m + 1); };

  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = new Date(year, month, 1).getDay(); // 0 = domingo
  const cells: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);
  const DOW = ["Do", "Lu", "Ma", "Mi", "Ju", "Vi", "Sá"];
  const pad = (n: number) => String(n).padStart(2, "0");
  const shiftFor = (d: number) => byDay.get(`${year}-${pad(month + 1)}-${pad(d)}`);
  const todayISO = new Date().toISOString().slice(0, 10);

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1">
          <button type="button" onClick={prevMonth} className="rounded-md border border-border px-2 py-1 text-sm text-muted-foreground hover:bg-muted" aria-label="Mes anterior">‹</button>
          <div className="min-w-[7rem] text-center">
            <p className="text-sm font-bold text-foreground">{MONTHS_ES[month]} {year}</p>
            <p className="text-[10px] text-muted-foreground">{emp.cargo ?? "—"}</p>
          </div>
          <button type="button" onClick={nextMonth} className="rounded-md border border-border px-2 py-1 text-sm text-muted-foreground hover:bg-muted" aria-label="Mes siguiente">›</button>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => downloadShiftCalendarPdf(year, month, byDay, emp)} className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
            <Download className="h-3.5 w-3.5" /> Mes
          </button>
          <button type="button" disabled={exporting} onClick={async () => { setExporting(true); try { await downloadShiftYearPdf(token, year, emp); } finally { setExporting(false); } }} className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs font-medium text-foreground hover:bg-muted disabled:opacity-50">
            {exporting ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Download className="h-3.5 w-3.5" />} Año {year}
          </button>
        </div>
      </div>
      <div className="overflow-hidden rounded-lg border border-border">
        <div className="grid grid-cols-7 bg-muted text-center text-[11px] font-semibold text-muted-foreground">
          {DOW.map((d) => <div key={d} className="py-1.5">{d}</div>)}
        </div>
        <div className="grid grid-cols-7">
          {cells.map((d, i) => {
            const sh = d != null ? shiftFor(d) : null;
            const isToday = d != null && `${year}-${pad(month + 1)}-${pad(d)}` === todayISO;
            return (
              <div key={i} className={`min-h-[56px] border-b border-r border-border p-1 ${isToday ? "bg-primary/10" : ""}`}>
                {d != null && (
                  <>
                    <p className={`text-[11px] font-semibold ${isToday ? "text-primary" : "text-foreground"}`}>{d}</p>
                    {sh && <p className="mt-0.5 text-[10px] leading-tight text-foreground">{sh.turno}</p>}
                    {sh?.sede && <p className="truncate text-[9px] text-muted-foreground">{sh.sede}</p>}
                  </>
                )}
              </div>
            );
          })}
        </div>
      </div>
      {loading && <p className="flex items-center justify-center gap-1.5 text-center text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" /> Cargando turnos…</p>}
      {!loading && byDay.size === 0 && <p className="text-center text-xs text-muted-foreground">Sin turnos asignados en {MONTHS_ES[month]} {year}.</p>}
    </div>
  );
}

function drawCalendarPage(doc: jsPDF, year: number, month: number, byDay: Map<string, ShiftCell>, emp: PortalData["empleado"]) {
  const pageW = doc.internal.pageSize.getWidth();
  doc.setFontSize(14);
  doc.text(`Cuadro de turnos — ${MONTHS_ES[month]} ${year}`, 40, 40);
  doc.setFontSize(10);
  doc.text(`${emp.nombre} · ${emp.cargo ?? "—"}`, 40, 58);
  const DOW = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = new Date(year, month, 1).getDay();
  const cols = 7;
  const gridX = 40, gridY = 78;
  const cellW = (pageW - 80) / cols;
  const cellH = 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  doc.setFontSize(9);
  for (let c = 0; c < cols; c++) doc.text(DOW[c], gridX + c * cellW + 4, gridY);
  const cells: (number | null)[] = [];
  for (let i = 0; i < startOffset; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % cols !== 0) cells.push(null);
  const rows = cells.length / cols;
  doc.setDrawColor(220);
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const d = cells[r * cols + c];
      const x = gridX + c * cellW, y = gridY + 10 + r * cellH;
      doc.rect(x, y, cellW, cellH);
      if (d != null) {
        doc.setFontSize(9);
        doc.text(String(d), x + 4, y + 12);
        const sh = byDay.get(`${year}-${pad(month + 1)}-${pad(d)}`);
        if (sh) {
          doc.setFontSize(7);
          doc.text(sh.turno, x + 4, y + 22, { maxWidth: cellW - 8 });
        }
      }
    }
  }
}

function downloadShiftCalendarPdf(year: number, month: number, byDay: Map<string, ShiftCell>, emp: PortalData["empleado"]) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  drawCalendarPage(doc, year, month, byDay, emp);
  doc.save(`turnos-${year}-${String(month + 1).padStart(2, "0")}.pdf`);
}

async function downloadShiftYearPdf(token: string, year: number, emp: PortalData["empleado"]) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  for (let mIdx = 0; mIdx < 12; mIdx++) {
    const { data } = await supabase.functions.invoke("resolve-employee-portal", {
      body: { portalToken: token, action: "get_turnos", year, month: mIdx + 1 },
    });
    const entries = ((data as { entries?: Array<{ day: string; shiftName: string | null; shiftCode: string | null }> })?.entries) ?? [];
    const byDay = new Map<string, ShiftCell>();
    for (const e of entries) byDay.set(e.day, { turno: e.shiftName ?? e.shiftCode ?? "—", inicio: null, fin: null, sede: "—" });
    if (mIdx > 0) doc.addPage();
    drawCalendarPage(doc, year, mIdx, byDay, emp);
  }
  doc.save(`turnos-${year}.pdf`);
}

// El QR de sede codifica una URL "<dominio>/m/<token>"; extraer el token crudo
// que register-marcacion compara contra signed_token/qr_token.
function extractSignedToken(scanned: string): string {
  const m = scanned.match(/\/m\/([^/?#]+)/);
  if (m) return m[1];
  return scanned.trim();
}

function MarcacionScanTab({ cedula, marcaciones, onDone }: { cedula: string; marcaciones: PortalData["marcaciones"]; onDone: () => void }) {
  const [working, setWorking] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; type: "ingreso" | "salida"; time: string; reason: string | null; novelties: string[]; duplicate?: boolean } | null>(null);

  const handleScan = async (scanned: string) => {
    const signedToken = extractSignedToken(scanned);
    if (!signedToken || !cedula) {
      setResult({ ok: false, type: "ingreso", time: "", reason: !cedula ? "No tienes cédula registrada para validar la marcación." : "QR no reconocido.", novelties: [] });
      return;
    }
    setWorking(true);
    setResult(null);
    // Auto-detectar tipo según secuencia del día (independiente de la hora):
    // primer escaneo = ingreso, segundo = salida. Se usa la fecha en hora Bogotá
    // porque marcaciones.day / marked_date se almacenan en zona America/Bogota.
    const today = new Date().toLocaleDateString("en-CA", { timeZone: "America/Bogota" });
    const todays = marcaciones.filter((m) => m.day === today);
    const hasIngreso = todays.some((m) => m.ingreso);
    const hasSalida = todays.some((m) => m.salida);
    const type: "ingreso" | "salida" = hasIngreso && !hasSalida ? "salida" : "ingreso";
    let latitude: number | null = null, longitude: number | null = null, accuracy: number | null = null;
    try { const pos = await requestGps(); latitude = pos.latitude; longitude = pos.longitude; accuracy = pos.accuracy; } catch { /* sin GPS */ }
    const idempotencyKey = makeIdempotencyKey(type, today);
    try {
      const { data, error } = await supabase.functions.invoke("register-marcacion", {
        body: { signedToken, type, idempotencyKey, planBCedula: cedula, latitude, longitude, accuracy },
      });
      const r = (data ?? {}) as { ok?: boolean; error?: string; result?: string; resultReason?: string; bogotaTime?: string; novelties?: string[]; duplicate?: boolean; message?: string };
      if (error || r.error || !r.ok) {
        setResult({ ok: false, type, time: "", reason: r.error ?? error?.message ?? "No se pudo registrar la marcación.", novelties: [] });
        return;
      }
      if (r.duplicate) {
        setResult({ ok: true, duplicate: true, type, time: r.bogotaTime ?? "", reason: r.message ?? r.resultReason ?? "Ya tenías una marcación de este tipo registrada para el turno.", novelties: [] });
        onDone();
        return;
      }
      setResult({ ok: true, type, time: r.bogotaTime ?? "", reason: r.resultReason ?? null, novelties: r.novelties ?? [] });
      speak(type === "ingreso" ? "Ingreso registrado." : "Salida registrada.");
      onDone();
    } catch (err) {
      setResult({ ok: false, type, time: "", reason: String(err), novelties: [] });
    } finally {
      setWorking(false);
    }
  };

  return (
    <div className="space-y-4">
      <Card className="text-center">
        <ScanLine className="mx-auto h-10 w-10 text-primary" />
        <p className="mt-2 text-sm font-bold text-foreground">Marcar ingreso / salida</p>
        <p className="mx-auto mt-1 max-w-xs text-xs text-muted-foreground">Escanea el QR del punto de marcación en tu sitio. El tipo (ingreso o salida) se detecta automáticamente según tu último registro.</p>
        <div className="mt-4 flex justify-center">
          <QrScanButton onScan={handleScan} label="Escanear QR para marcar" disabled={working} />
        </div>
        {working && (
          <p className="mt-3 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
            <Loader2 className="h-3.5 w-3.5 animate-spin" /> Registrando marcación…
          </p>
        )}
      </Card>
      {result && (
        <Card className={result.ok ? (result.duplicate ? "border-warning/50" : "border-success/50") : "border-destructive/50"}>
          <div className="flex items-start gap-2">
            {result.ok ? (
              result.duplicate ? <Info className="mt-0.5 h-5 w-5 shrink-0 text-warning" /> : <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
            ) : <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-destructive" />}
            <div className="min-w-0 flex-1">
              {result.ok ? (
                <>
                  <p className="text-sm font-bold text-foreground">
                    {result.duplicate
                      ? (result.type === "ingreso" ? "Ingreso ya registrado" : "Salida ya registrada")
                      : (result.type === "ingreso" ? "Ingreso registrado" : "Salida registrada")}
                  </p>
                  {result.time && <p className="text-xs text-muted-foreground">Hora: {result.time}</p>}
                  {result.reason && <p className="text-xs text-muted-foreground">{result.reason}</p>}
                  {result.novelties.length > 0 && <p className="text-xs text-primary">Novedades: {result.novelties.join(", ")}</p>}
                </>
              ) : (
                <p className="text-sm text-foreground">{result.reason}</p>
              )}
            </div>
          </div>
        </Card>
      )}
    </div>
  );
}

function DotacionTab({ items, emp }: { items: PortalData["dotacion"]; emp: PortalData["empleado"] }) {
  if (items.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Sin entregas de dotación registradas.</p>;
  return (
    <div className="space-y-2">
      {items.map((i) => (
        <Card key={i.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{i.period_label}</p>
              {i.items_description && <p className="text-xs text-muted-foreground">{i.items_description}</p>}
              <p className="text-xs text-muted-foreground">Programada: {fmtDate(i.scheduled_date)}</p>
              {i.delivered_date && <p className="text-xs text-muted-foreground">Entregada: {fmtDate(i.delivered_date)}</p>}
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${i.status === "entregada" ? "bg-success/15 text-success" : "bg-primary/15 text-primary"}`}>
              {i.status === "entregada" ? "Entregada" : "Pendiente"}
            </span>
          </div>
          <button type="button" onClick={() => downloadDotacionPdf(i, emp)} className="mt-3 flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">
            <Download className="h-4 w-4" /> Descargar PDF
          </button>
        </Card>
      ))}
    </div>
  );
}

function MemorandosTab({ items, emp }: { items: PortalData["memorandos"]; emp: PortalData["empleado"] }) {
  if (items.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Sin memorandos registrados.</p>;
  return (
    <div className="space-y-2">
      {items.map((m) => (
        <Card key={m.id}>
          <p className="text-sm font-medium text-foreground">{m.subject}</p>
          <p className="text-xs text-muted-foreground">{fmtDate(m.issued_at)}</p>
          <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{m.body}</p>
          <div className="mt-2 flex items-center justify-between gap-2">
            <span className="inline-block rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground">{m.status}</span>
            <button type="button" onClick={() => downloadMemoPdf(m, emp)} className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs font-medium text-foreground hover:bg-muted">
              <Download className="h-3.5 w-3.5" /> Descargar PDF
            </button>
          </div>
        </Card>
      ))}
    </div>
  );
}

function ContratosTab({ items }: { items: PortalData["contratos"] }) {
  if (items.length === 0) return <p className="py-8 text-center text-sm text-muted-foreground">Sin contratos registrados.</p>;
  return (
    <div className="space-y-2">
      {items.map((c) => (
        <Card key={c.id}>
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">{c.position_title ?? "Contrato"} {c.contract_number ? `· ${c.contract_number}` : ""}</p>
              <p className="text-xs text-muted-foreground">{fmtDate(c.start_date)}{c.end_date ? ` → ${fmtDate(c.end_date)}` : c.is_indefinite ? " · Indefinido" : ""}</p>
            </div>
            <span className={`shrink-0 rounded-full px-2.5 py-1 text-xs font-medium ${c.status === "vigente" ? "bg-success/15 text-success" : "bg-muted text-muted-foreground"}`}>
              {c.status}
            </span>
          </div>
          {c.uploaded_pdf_url ? (
            <div className="mt-3 flex gap-2">
              <button type="button" onClick={() => window.open(c.uploaded_pdf_url!, "_blank", "noopener,noreferrer")} className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm font-medium text-foreground hover:bg-muted">
                <Eye className="h-4 w-4" /> Ver PDF
              </button>
              <button type="button" onClick={() => downloadContractPdf(c)} className="flex flex-1 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-bold text-primary-foreground">
                <Download className="h-4 w-4" /> Descargar
              </button>
            </div>
          ) : (
            <p className="mt-3 text-xs text-muted-foreground">Sin PDF de contrato adjunto.</p>
          )}
        </Card>
      ))}
    </div>
  );
}
