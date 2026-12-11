import { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, PhoneCall, Plus, CalendarClock, Check } from "lucide-react";
import {
  type Client, type CollectionAttempt, type PaymentPromise,
  type Invoice, type PaymentApplication, type BillingNote,
  CAN_MANAGE_COBRANZA,
} from "@/lib/types";
import { formatCOP, daysOverdue } from "@/lib/billing";

// Horario legal de cobranza (Ley 2300 de 2023, Colombia)
function isWithinLegalContactTime(): boolean {
  const now = new Date();
  const bogHour = Number(now.toLocaleString("en-US", { hour: "2-digit", hour12: false, timeZone: "America/Bogota" }));
  const bogDay = now.toLocaleString("en-US", { weekday: "short", timeZone: "America/Bogota" }).toLowerCase();
  // Lunes a viernes 7:00-19:00; sábados 8:00-15:00; nunca domingos ni festivos
  if (bogDay === "sun") return false;
  if (bogDay === "sat") return bogHour >= 8 && bogHour < 15;
  return bogHour >= 7 && bogHour < 19;
}

const Cobranza = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Client[]>([]);
  const [attempts, setAttempts] = useState<CollectionAttempt[]>([]);
  const [promises, setPromises] = useState<PaymentPromise[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [applications, setApplications] = useState<PaymentApplication[]>([]);
  const [notes, setNotes] = useState<BillingNote[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [promiseOpen, setPromiseOpen] = useState(false);
  const [selectedClient, setSelectedClient] = useState("");

  const canManage = profile ? roleAllows(profile, CAN_MANAGE_COBRANZA) && can(profile, "facturacion", "cobranza", "create") : false;
  const legalTime = isWithinLegalContactTime();

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [cl, at, pr, inv, app, nt] = await Promise.all([
      supabase.from("clients").select("id, name, nit, contact_phone, contact_email").order("name"),
      supabase.from("collection_attempts").select("*").order("attempt_date", { ascending: false }),
      supabase.from("payment_promises").select("*").order("promise_date", { ascending: false }),
      supabase.from("invoices").select("*").in("status", ["validada", "enviada", "firmada", "contingencia"]),
      supabase.from("payment_applications").select("*"),
      supabase.from("billing_notes").select("*").in("status", ["validada", "enviada", "firmada"]),
    ]);
    setClients((cl.data ?? []) as Client[]);
    setAttempts((at.data ?? []) as CollectionAttempt[]);
    setPromises((pr.data ?? []) as PaymentPromise[]);
    setInvoices((inv.data ?? []) as Invoice[]);
    setApplications((app.data ?? []) as PaymentApplication[]);
    setNotes((nt.data ?? []) as BillingNote[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Saldo por cliente
  const clientBalances = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices) {
      const applied = applications.filter((a) => a.invoice_id === inv.id).reduce((s, a) => s + a.applied_to_capital + a.applied_to_interest, 0);
      const credit = notes.filter((n) => n.origin_invoice_id === inv.id && n.note_type === "nota_credito").reduce((s, n) => s + n.total_pagar, 0);
      const debit = notes.filter((n) => n.origin_invoice_id === inv.id && n.note_type === "nota_debito").reduce((s, n) => s + n.total_pagar, 0);
      const saldo = Math.max(0, inv.total_pagar - applied - credit + debit);
      map.set(inv.client_id, (map.get(inv.client_id) ?? 0) + saldo);
    }
    return map;
  }, [invoices, applications, notes]);

  // Clientes con mora (deudores), ordenados por monto y días de mora
  const debtors = useMemo(() => {
    return clients
      .map((c) => {
        const saldo = clientBalances.get(c.id) ?? 0;
        const clientInvoices = invoices.filter((i) => i.client_id === c.id);
        const maxOverdue = Math.max(0, ...clientInvoices.map((i) => daysOverdue(i.due_date)));
        const lastAttempt = attempts.find((a) => a.client_id === c.id);
        const pendingPromise = promises.find((p) => p.client_id === c.id && p.status === "pendiente");
        return { client: c, saldo, maxOverdue, lastAttempt, pendingPromise };
      })
      .filter((d) => d.saldo > 0)
      .sort((a, b) => b.saldo - a.saldo);
  }, [clients, clientBalances, invoices, attempts, promises]);

  // Promesas que vencen hoy
  const promisesDueToday = promises.filter((p) => p.status === "pendiente" && p.promise_date === new Date().toISOString().slice(0, 10));

  // Agenda del gestor: deudores ordenados por prioridad
  const agenda = useMemo(() => {
    return [...debtors].sort((a, b) => {
      // Promesas que vencen hoy primero
      const aPromise = a.pendingPromise?.promise_date === new Date().toISOString().slice(0, 10) ? 1 : 0;
      const bPromise = b.pendingPromise?.promise_date === new Date().toISOString().slice(0, 10) ? 1 : 0;
      if (aPromise !== bPromise) return bPromise - aPromise;
      return b.maxOverdue - a.maxOverdue;
    }).slice(0, 20);
  }, [debtors]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <PhoneCall className="h-6 w-6" /> Cobranza
          </h1>
          <p className="text-sm text-muted-foreground">Gestiones de cobro, promesas de pago y agenda del gestor.</p>
        </div>
        <div className="flex items-center gap-2">
          <Badge variant={legalTime ? "success" : "destructive"}>
            {legalTime ? "Horario legal de contacto" : "Fuera de horario legal"}
          </Badge>
          {canManage && (
            <>
              <Button size="sm" onClick={() => { setDialogOpen(true); }} disabled={!legalTime}>
                <Plus className="h-4 w-4" /> Nueva gestión
              </Button>
              <Button size="sm" variant="outline" onClick={() => { setPromiseOpen(true); }}>
                <CalendarClock className="h-4 w-4" /> Promesa de pago
              </Button>
            </>
          )}
        </div>
      </div>

      {!legalTime && (
        <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">
          Los contactos automáticos están bloqueados fuera del horario legal (Ley 2300 de 2023): lunes a viernes 7:00 a.m. – 7:00 p.m. y sábados 8:00 a.m. – 3:00 p.m., nunca domingos ni festivos.
        </div>
      )}

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Deudores" value={String(debtors.length)} />
        <SummaryCard label="Saldo total" value={formatCOP(debtors.reduce((s, d) => s + d.saldo, 0))} />
        <SummaryCard label="Promesas vencen hoy" value={String(promisesDueToday.length)} variant={promisesDueToday.length > 0 ? "warning" : undefined} />
        <SummaryCard label="Gestiones hoy" value={String(attempts.filter((a) => a.attempt_date.slice(0, 10) === new Date().toISOString().slice(0, 10)).length)} />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Agenda del gestor */}
        <Card>
          <CardHeader><CardTitle className="text-base">Agenda del gestor</CardTitle><CardDescription>Priorizada por monto, mora y promesas que vencen hoy.</CardDescription></CardHeader>
          <CardContent>
            {loading ? (
              <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
            ) : agenda.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Sin deudores pendientes.</p>
            ) : (
              <div className="space-y-2">
                {agenda.map((d) => (
                  <div key={d.client.id} className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                    <div>
                      <p className="font-medium">{d.client.name}</p>
                      <p className="text-xs text-muted-foreground">{d.client.contact_phone ?? "Sin teléfono"} · {d.maxOverdue}d mora</p>
                    </div>
                    <div className="flex items-center gap-2">
                      {d.pendingPromise && <Badge variant="warning">Promesa {d.pendingPromise.promise_date}</Badge>}
                      <span className="font-semibold">{formatCOP(d.saldo)}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Promesas de pago */}
        <Card>
          <CardHeader><CardTitle className="text-base">Promesas de pago</CardTitle><CardDescription>{promises.length} promesas</CardDescription></CardHeader>
          <CardContent>
            {promises.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">Sin promesas registradas.</p>
            ) : (
              <div className="space-y-2">
                {promises.slice(0, 15).map((p) => {
                  const client = clients.find((c) => c.id === p.client_id);
                  return (
                    <div key={p.id} className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                      <div>
                        <p className="font-medium">{client?.name ?? "—"}</p>
                        <p className="text-xs text-muted-foreground">Promesa: {p.promise_date}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold">{formatCOP(p.amount)}</span>
                        <Badge variant={p.status === "cumplida" ? "success" : p.status === "incumplida" ? "destructive" : "warning"}>{p.status}</Badge>
                        {p.status === "pendiente" && canManage && (
                          <Button variant="ghost" size="icon" className="h-7 w-7" onClick={async () => {
                            await supabase.from("payment_promises").update({ status: "cumplida", fulfilled_at: new Date().toISOString() }).eq("id", p.id);
                            toast.success("Promesa marcada como cumplida"); fetchData();
                          }}><Check className="h-3.5 w-3.5" /></Button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bitácora de gestiones */}
      <Card>
        <CardHeader><CardTitle className="text-base">Bitácora de gestiones</CardTitle></CardHeader>
        <CardContent>
          {attempts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Sin gestiones registradas.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2 pr-3 font-medium">Fecha</th><th className="pb-2 pr-3 font-medium">Cliente</th>
                  <th className="pb-2 pr-3 font-medium">Tipo</th><th className="pb-2 pr-3 font-medium">Resultado</th>
                  <th className="pb-2 pr-3 font-medium">Gestor</th><th className="pb-2 pr-3 font-medium">Próxima</th>
                </tr></thead>
                <tbody>
                  {attempts.slice(0, 30).map((a) => {
                    const client = clients.find((c) => c.id === a.client_id);
                    return (
                      <tr key={a.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 text-xs">{new Date(a.attempt_date).toLocaleString("es-CO")}</td>
                        <td className="py-2 pr-3 font-medium">{client?.name ?? "—"}</td>
                        <td className="py-2 pr-3">{a.attempt_type}</td>
                        <td className="py-2 pr-3">{a.result}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{a.gestor_name ?? "—"}</td>
                        <td className="py-2 pr-3 text-xs">{a.next_action_date ?? "—"} {a.next_action ?? ""}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {dialogOpen && (
        <AttemptDialog clients={clients} gestorName={profile?.full_name ?? null} onOpenChange={setDialogOpen} onSaved={fetchData} />
      )}
      {promiseOpen && (
        <PromiseDialog clients={clients} gestorName={profile?.full_name ?? null} onOpenChange={setPromiseOpen} onSaved={fetchData} />
      )}
    </div>
  );
};

function AttemptDialog({ clients, gestorName, onOpenChange, onSaved }: {
  clients: Client[]; gestorName: string | null; onOpenChange: (v: boolean) => void; onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    client_id: "", attempt_type: "llamada", result: "contactado", no_pay_reason: "", notes: "", next_action_date: "", next_action: "",
  });
  const save = async () => {
    if (!form.client_id) { toast.error("Selecciona un cliente"); return; }
    setSaving(true);
    const { error } = await supabase.from("collection_attempts").insert({
      client_id: form.client_id, attempt_type: form.attempt_type, result: form.result,
      gestor_name: gestorName, no_pay_reason: form.no_pay_reason || null, notes: form.notes || null,
      next_action_date: form.next_action_date || null, next_action: form.next_action || null,
    });
    setSaving(false);
    if (error) { toast.error("No se pudo guardar", { description: error.message }); return; }
    toast.success("Gestión registrada"); onSaved(); onOpenChange(false);
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader><DialogTitle>Nueva gestión de cobro</DialogTitle><DialogDescription>Registro de contacto con el deudor.</DialogDescription></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2"><Label>Cliente *</Label>
            <Select value={form.client_id || "none"} onValueChange={(v) => setForm({ ...form, client_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Selecciona" /></SelectTrigger>
              <SelectContent><SelectItem value="none">Sin seleccionar</SelectItem>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label>Tipo</Label>
              <Select value={form.attempt_type} onValueChange={(v) => setForm({ ...form, attempt_type: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["llamada","correo","whatsapp","visita","carta"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2"><Label>Resultado</Label>
              <Select value={form.result} onValueChange={(v) => setForm({ ...form, result: v })}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{["contactado","no_contesta","numero_errado","promesa_de_pago","rechazo"].map((t) => <SelectItem key={t} value={t}>{t}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          </div>
          <div className="space-y-2"><Label>Motivo de no pago</Label><Input value={form.no_pay_reason} onChange={(e) => setForm({ ...form, no_pay_reason: e.target.value })} /></div>
          <div className="space-y-2"><Label>Observaciones</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label>Próxima acción</Label><Input value={form.next_action} onChange={(e) => setForm({ ...form, next_action: e.target.value })} /></div>
            <div className="space-y-2"><Label>Fecha próxima</Label><Input type="date" value={form.next_action_date} onChange={(e) => setForm({ ...form, next_action_date: e.target.value })} /></div>
          </div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function PromiseDialog({ clients, gestorName, onOpenChange, onSaved }: {
  clients: Client[]; gestorName: string | null; onOpenChange: (v: boolean) => void; onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ client_id: "", promise_date: "", amount: "0", notes: "" });
  const save = async () => {
    if (!form.client_id || !form.promise_date) { toast.error("Cliente y fecha son obligatorios"); return; }
    setSaving(true);
    const { error } = await supabase.from("payment_promises").insert({
      client_id: form.client_id, promise_date: form.promise_date, amount: Number(form.amount) || 0,
      gestor_name: gestorName, notes: form.notes || null, status: "pendiente",
    });
    setSaving(false);
    if (error) { toast.error("No se pudo guardar", { description: error.message }); return; }
    toast.success("Promesa registrada"); onSaved(); onOpenChange(false);
  };
  return (
    <Dialog open onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader><DialogTitle>Promesa de pago</DialogTitle></DialogHeader>
        <div className="space-y-3">
          <div className="space-y-2"><Label>Cliente *</Label>
            <Select value={form.client_id || "none"} onValueChange={(v) => setForm({ ...form, client_id: v === "none" ? "" : v })}>
              <SelectTrigger><SelectValue placeholder="Selecciona" /></SelectTrigger>
              <SelectContent><SelectItem value="none">Sin seleccionar</SelectItem>{clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2"><Label>Fecha *</Label><Input type="date" value={form.promise_date} onChange={(e) => setForm({ ...form, promise_date: e.target.value })} /></div>
            <div className="space-y-2"><Label>Monto</Label><Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
          </div>
          <div className="space-y-2"><Label>Notas</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
        </div>
        <DialogFooter><Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button><Button onClick={save} disabled={saving}>{saving && <Loader2 className="h-4 w-4 animate-spin" />}Guardar</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function SummaryCard({ label, value, variant }: { label: string; value: string; variant?: "warning" | "success" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold ${variant === "warning" ? "text-warning" : variant === "success" ? "text-success" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default Cobranza;
