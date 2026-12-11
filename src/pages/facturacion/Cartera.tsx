import { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, Scale, Search, FileCheck2 } from "lucide-react";
import {
  type Client, type Invoice, type PaymentApplication, type BillingNote, type InterestRate,
  INVOICE_STATUS_LABELS,
} from "@/lib/types";
import { formatCOP, daysOverdue, agingBucket, dailyInterest } from "@/lib/billing";
import { generatePazYSalvoPdf } from "@/lib/billing-pdf";
import { useCompanyProfile } from "@/hooks/use-company-profile";

interface InvoiceBalance extends Invoice {
  applied: number;
  notesCredit: number;
  notesDebit: number;
  saldo: number;
  overdueDays: number;
  bucket: string;
}

const BUCKETS = ["Corriente", "1-30", "31-60", "61-90", "91-180", "181-360", "+360"];

const Cartera = () => {
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [applications, setApplications] = useState<PaymentApplication[]>([]);
  const [notes, setNotes] = useState<BillingNote[]>([]);
  const [interestRates, setInterestRates] = useState<InterestRate[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [clientFilter, setClientFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [graceDays, setGraceDays] = useState("0");

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [inv, app, nt, ir, cl] = await Promise.all([
      supabase.from("invoices").select("*").in("status", ["validada", "enviada", "firmada", "contingencia"]),
      supabase.from("payment_applications").select("*"),
      supabase.from("billing_notes").select("*").in("status", ["validada", "enviada", "firmada"]),
      supabase.from("interest_rates").select("*").order("vigencia_year", { ascending: false }),
      supabase.from("clients").select("id, name, nit").order("name"),
    ]);
    setInvoices((inv.data ?? []) as Invoice[]);
    setApplications((app.data ?? []) as PaymentApplication[]);
    setNotes((nt.data ?? []) as BillingNote[]);
    setInterestRates((ir.data ?? []) as InterestRate[]);
    setClients((cl.data ?? []) as Client[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const balances = useMemo<InvoiceBalance[]>(() => {
    const grace = Number(graceDays) || 0;
    const latestRate = interestRates[0];
    return invoices.map((inv) => {
      const applied = applications
        .filter((a) => a.invoice_id === inv.id)
        .reduce((s, a) => s + (a.applied_to_capital + a.applied_to_interest), 0);
      const notesCredit = notes
        .filter((n) => n.origin_invoice_id === inv.id && n.note_type === "nota_credito")
        .reduce((s, n) => s + n.total_pagar, 0);
      const notesDebit = notes
        .filter((n) => n.origin_invoice_id === inv.id && n.note_type === "nota_debito")
        .reduce((s, n) => s + n.total_pagar, 0);
      const saldo = inv.total_pagar - applied - notesCredit + notesDebit;
      const overdueDays = daysOverdue(inv.due_date, grace);
      return { ...inv, applied, notesCredit, notesDebit, saldo: Math.max(0, saldo), overdueDays, bucket: agingBucket(overdueDays) };
    });
  }, [invoices, applications, notes, interestRates, graceDays]);

  const filtered = useMemo(() => {
    return balances.filter((b) => {
      if (clientFilter !== "all" && b.client_id !== clientFilter) return false;
      if (search) {
        const client = clientsMap.get(b.client_id);
        const text = `${b.number ?? ""} ${client?.name ?? ""}`.toLowerCase();
        if (!text.includes(search.toLowerCase())) return false;
      }
      return true;
    });
  }, [balances, clientFilter, search, clientsMap]);

  const agingSummary = useMemo(() => {
    const sums: Record<string, number> = {};
    for (const b of BUCKETS) sums[b] = 0;
    for (const b of balances) sums[b.bucket] = (sums[b.bucket] ?? 0) + b.saldo;
    return sums;
  }, [balances]);

  const totalCartera = balances.reduce((s, b) => s + b.saldo, 0);
  const totalVencida = balances.filter((b) => b.overdueDays > 0).reduce((s, b) => s + b.saldo, 0);

  // Provisión de cartera (deterioro) por edades con porcentajes por defecto
  const PROVISION_PCT: Record<string, number> = {
    "Corriente": 0, "1-30": 2, "31-60": 5, "61-90": 10, "91-180": 25, "181-360": 50, "+360": 100,
  };
  const provisionTotal = useMemo(
    () => balances.reduce((s, b) => s + b.saldo * ((PROVISION_PCT[b.bucket] ?? 0) / 100), 0),
    [balances]
  );

  const handlePazYSalvo = async (clientId: string) => {
    const client = clientsMap.get(clientId);
    if (!client) return;
    const saldo = balances.filter((b) => b.client_id === clientId).reduce((s, b) => s + b.saldo, 0);
    try {
      await generatePazYSalvoPdf(client, saldo, companyProfile, false);
    } catch (err) {
      toast.error("No se pudo generar el documento");
    }
  };

  // Intereses de mora (bajo demanda) usando la tasa más reciente
  const interestTotals = useMemo(() => {
    const rate = interestRates[0];
    if (!rate) return { total: 0, configured: false };
    let total = 0;
    for (const b of filtered) {
      if (b.overdueDays <= 0) continue;
      // Interés sobre capital vencido (saldo sin IVA aproximado)
      const capitalSinIva = b.saldo / (1 + (b.total_iva > 0 && b.subtotal > 0 ? b.total_iva / b.subtotal : 0));
      total += dailyInterest(capitalSinIva, rate.bank_rate, rate.usury_rate, b.overdueDays);
    }
    return { total, configured: true };
  }, [filtered, interestRates]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <Scale className="h-6 w-6" /> Cartera
        </h1>
        <p className="text-sm text-muted-foreground">Estado de cuenta, edades e intereses de mora en tiempo real.</p>
      </div>

      {/* Resumen */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <SummaryCard label="Cartera total" value={formatCOP(totalCartera)} />
        <SummaryCard label="Cartera vencida" value={formatCOP(totalVencida)} variant={totalVencida > 0 ? "warning" : "success"} />
        <SummaryCard label="Intereses de mora" value={interestTotals.configured ? formatCOP(interestTotals.total) : "Sin tasa"} />
        <SummaryCard label="Provisión cartera" value={formatCOP(provisionTotal)} variant="warning" />
        <SummaryCard label="Facturas activas" value={String(balances.length)} />
      </div>

      {/* Edades */}
      <Card>
        <CardHeader><CardTitle className="text-base">Cartera por edades</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-7">
            {BUCKETS.map((b) => (
              <div key={b} className="rounded-md border border-border bg-muted/30 p-3 text-center">
                <p className="text-xs text-muted-foreground">{b}</p>
                <p className="text-sm font-semibold">{formatCOP(agingSummary[b] ?? 0)}</p>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Estado de cuenta</CardTitle>
              <CardDescription>{filtered.length} facturas</CardDescription>
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label className="text-xs">Cliente</Label>
                <Select value={clientFilter} onValueChange={setClientFilter}>
                  <SelectTrigger className="h-8 w-48"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar" value={search} onChange={(e) => setSearch(e.target.value)} className="h-8 w-44 pl-8" />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">Días gracia</Label>
                <Input type="number" className="h-8 w-20" value={graceDays} onChange={(e) => setGraceDays(e.target.value)} />
              </div>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                disabled={clientFilter === "all"}
                onClick={() => handlePazYSalvo(clientFilter)}
              >
                <FileCheck2 className="h-4 w-4" />
                Paz y salvo
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay facturas en cartera.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Factura</th>
                    <th className="pb-2 pr-3 font-medium">Cliente</th>
                    <th className="pb-2 pr-3 font-medium">Vencimiento</th>
                    <th className="pb-2 pr-3 text-right font-medium">Total</th>
                    <th className="pb-2 pr-3 text-right font-medium">Aplicado</th>
                    <th className="pb-2 pr-3 text-right font-medium">Saldo</th>
                    <th className="pb-2 pr-3 text-right font-medium">Mora</th>
                    <th className="pb-2 font-medium">Edad</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((b) => {
                    const client = clientsMap.get(b.client_id);
                    return (
                      <tr key={b.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 font-mono text-xs">{b.number ?? "—"}</td>
                        <td className="py-2 pr-3 font-medium">{client?.name ?? "—"}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{b.due_date ?? "—"}</td>
                        <td className="py-2 pr-3 text-right">{formatCOP(b.total_pagar)}</td>
                        <td className="py-2 pr-3 text-right text-muted-foreground">{formatCOP(b.applied)}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{formatCOP(b.saldo)}</td>
                        <td className="py-2 pr-3 text-right">
                          {b.overdueDays > 0 ? <Badge variant="destructive">{b.overdueDays}d</Badge> : <Badge variant="secondary">—</Badge>}
                        </td>
                        <td className="py-2">
                          <Badge variant={b.overdueDays > 0 ? "warning" : "success"}>{b.bucket}</Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
};

function SummaryCard({ label, value, variant }: { label: string; value: string; variant?: "warning" | "success" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={`text-lg font-semibold ${variant === "warning" ? "text-warning" : variant === "success" ? "text-success" : "text-foreground"}`}>
        {value}
      </p>
    </div>
  );
}

export default Cartera;
