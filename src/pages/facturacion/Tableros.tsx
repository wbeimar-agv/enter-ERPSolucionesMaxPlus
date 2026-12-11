import { useEffect, useState, useMemo, useCallback } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import { Loader2, BarChart3, TrendingUp, Wallet, AlertTriangle, ReceiptText } from "lucide-react";
import {
  type Invoice, type Payment, type BillingNote, type PaymentApplication,
  type CostingSheet, type NominaDocument, type Client,
  INVOICE_STATUS_LABELS, INVOICE_STATUS_VARIANTS,
} from "@/lib/types";
import { formatCOP, daysOverdue, agingBucket } from "@/lib/billing";
import { exportToExcel } from "@/lib/excel";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";

const Tableros = () => {
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [applications, setApplications] = useState<PaymentApplication[]>([]);
  const [notes, setNotes] = useState<BillingNote[]>([]);
  const [costingSheets, setCostingSheets] = useState<CostingSheet[]>([]);
  const [nominaDocs, setNominaDocs] = useState<NominaDocument[]>([]);
  const [clients, setClients] = useState<Client[]>([]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [inv, pay, app, nt, cs, nd, cl] = await Promise.all([
      supabase.from("invoices").select("*"),
      supabase.from("payments").select("*"),
      supabase.from("payment_applications").select("*"),
      supabase.from("billing_notes").select("*"),
      supabase.from("costing_sheets").select("*").eq("status", "activo"),
      supabase.from("nomina_documents").select("*"),
      supabase.from("clients").select("id, name"),
    ]);
    setInvoices((inv.data ?? []) as Invoice[]);
    setPayments((pay.data ?? []) as Payment[]);
    setApplications((app.data ?? []) as PaymentApplication[]);
    setNotes((nt.data ?? []) as BillingNote[]);
    setCostingSheets((cs.data ?? []) as CostingSheet[]);
    setNominaDocs((nd.data ?? []) as NominaDocument[]);
    setClients((cl.data ?? []) as Client[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);

  const now = new Date();
  const thisMonth = now.getMonth();
  const thisYear = now.getFullYear();

  // Facturación del mes
  const monthInvoices = useMemo(() => invoices.filter((i) => {
    const d = new Date(i.issue_date);
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear;
  }), [invoices, thisMonth, thisYear]);

  const facturadoMes = monthInvoices.reduce((s, i) => s + i.total_pagar, 0);
  const facturadoTotal = invoices.reduce((s, i) => s + i.total_pagar, 0);

  // Estados DIAN
  const dianStats = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const i of invoices) counts[i.status] = (counts[i.status] ?? 0) + 1;
    return counts;
  }, [invoices]);

  // Cartera y edades
  const cartera = useMemo(() => {
    const active = invoices.filter((i) => ["validada", "enviada", "firmada", "contingencia"].includes(i.status));
    const buckets: Record<string, number> = {};
    for (const b of ["Corriente", "1-30", "31-60", "61-90", "91-180", "181-360", "+360"]) buckets[b] = 0;
    let total = 0;
    let vencida = 0;
    for (const inv of active) {
      const applied = applications.filter((a) => a.invoice_id === inv.id).reduce((s, a) => s + a.applied_to_capital + a.applied_to_interest, 0);
      const credit = notes.filter((n) => n.origin_invoice_id === inv.id && n.note_type === "nota_credito").reduce((s, n) => s + n.total_pagar, 0);
      const saldo = Math.max(0, inv.total_pagar - applied - credit);
      const days = daysOverdue(inv.due_date);
      buckets[agingBucket(days)] += saldo;
      total += saldo;
      if (days > 0) vencida += saldo;
    }
    return { total, vencida, buckets };
  }, [invoices, applications, notes]);

  // Recaudo del mes
  const recaudoMes = useMemo(() => payments.filter((p) => {
    const d = new Date(p.payment_date);
    return d.getMonth() === thisMonth && d.getFullYear() === thisYear && p.status !== "reversado";
  }).reduce((s, p) => s + p.amount, 0), [payments, thisMonth, thisYear]);

  // Rentabilidad (facturado vs costo)
  const rentabilidad = useMemo(() => {
    const costTotal = invoices.reduce((s, i) => s + (i.cost_total ?? 0), 0);
    const ventaTotal = invoices.reduce((s, i) => s + (i.subtotal ?? 0), 0);
    return { costo: costTotal, venta: ventaTotal, margen: ventaTotal - costTotal };
  }, [invoices]);

  // Nómina electrónica
  const nominaAceptados = nominaDocs.filter((d) => d.status === "aceptado" && d.tipo_xml === 102).length;
  const nominaTotal = nominaDocs.filter((d) => d.tipo_xml === 102).length;

  // Top deudores
  const topDeudores = useMemo(() => {
    const map = new Map<string, number>();
    for (const inv of invoices.filter((i) => ["validada", "enviada", "firmada", "contingencia"].includes(i.status))) {
      const applied = applications.filter((a) => a.invoice_id === inv.id).reduce((s, a) => s + a.applied_to_capital + a.applied_to_interest, 0);
      const saldo = Math.max(0, inv.total_pagar - applied);
      map.set(inv.client_id, (map.get(inv.client_id) ?? 0) + saldo);
    }
    return Array.from(map.entries()).map(([id, saldo]) => ({ name: clientsMap.get(id) ?? "—", saldo })).sort((a, b) => b.saldo - a.saldo).slice(0, 10);
  }, [invoices, applications, clientsMap]);

  const exportFacturas = () => {
    exportToExcel("Facturas", [
      { header: "Número", key: "number" },
      { header: "Cliente", key: "client" },
      { header: "Fecha", key: "issue_date" },
      { header: "Total", key: "total_pagar" },
      { header: "Estado", key: "status" },
      { header: "CUFE", key: "cufe" },
    ], invoices.map((i) => ({ number: i.number ?? "—", client: clientsMap.get(i.client_id) ?? "—", issue_date: i.issue_date, total_pagar: i.total_pagar, status: INVOICE_STATUS_LABELS[i.status] ?? i.status, cufe: i.cufe ?? "" })), "facturas-emitidas", companyProfile);
  };

  if (loading) {
    return <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
          <BarChart3 className="h-6 w-6" /> Tableros de control
        </h1>
        <p className="text-sm text-muted-foreground">Métricas en tiempo real de facturación, cartera, DIAN, rentabilidad y nómina electrónica.</p>
      </div>

      {/* Facturación y recaudo */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Metric icon={ReceiptText} label="Facturado del mes" value={formatCOP(facturadoMes)} />
        <Metric icon={TrendingUp} label="Facturado total" value={formatCOP(facturadoTotal)} />
        <Metric icon={Wallet} label="Recaudo del mes" value={formatCOP(recaudoMes)} variant="success" />
        <Metric icon={Wallet} label="Cartera total" value={formatCOP(cartera.total)} variant={cartera.vencida > 0 ? "warning" : undefined} />
      </div>

      {/* Rentabilidad */}
      <Card>
        <CardHeader><CardTitle className="text-base">Rentabilidad (facturado vs costo)</CardTitle></CardHeader>
        <CardContent>
          <div className="grid grid-cols-3 gap-4">
            <div><p className="text-xs text-muted-foreground">Venta</p><p className="text-lg font-semibold">{formatCOP(rentabilidad.venta)}</p></div>
            <div><p className="text-xs text-muted-foreground">Costo</p><p className="text-lg font-semibold">{formatCOP(rentabilidad.costo)}</p></div>
            <div><p className="text-xs text-muted-foreground">Margen</p><p className="text-lg font-semibold text-success">{formatCOP(rentabilidad.margen)}</p></div>
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* DIAN */}
        <Card>
          <CardHeader><CardTitle className="text-base">Estado DIAN</CardTitle><CardDescription>Documentos por estado</CardDescription></CardHeader>
          <CardContent className="space-y-2">
            {Object.entries(dianStats).map(([status, count]) => (
              <div key={status} className="flex items-center justify-between text-sm">
                <Badge variant={INVOICE_STATUS_VARIANTS[status] ?? "secondary"}>{INVOICE_STATUS_LABELS[status] ?? status}</Badge>
                <span className="font-semibold">{count}</span>
              </div>
            ))}
            {Object.keys(dianStats).length === 0 && <p className="text-sm text-muted-foreground">Sin documentos.</p>}
          </CardContent>
        </Card>

        {/* Cartera por edades */}
        <Card>
          <CardHeader><CardTitle className="text-base">Cartera por edades</CardTitle><CardDescription>Vencida: {formatCOP(cartera.vencida)}</CardDescription></CardHeader>
          <CardContent className="space-y-1">
            {Object.entries(cartera.buckets).map(([bucket, val]) => {
              const max = Math.max(...Object.values(cartera.buckets), 1);
              return (
                <div key={bucket} className="flex items-center gap-2 text-xs">
                  <span className="w-20 text-muted-foreground">{bucket}</span>
                  <div className="h-4 flex-1 overflow-hidden rounded bg-muted">
                    <div className="h-full bg-primary" style={{ width: `${(val / max) * 100}%` }} />
                  </div>
                  <span className="w-24 text-right font-medium">{formatCOP(val)}</span>
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top deudores */}
        <Card>
          <CardHeader><CardTitle className="text-base">Top 10 deudores</CardTitle></CardHeader>
          <CardContent className="space-y-1">
            {topDeudores.length === 0 ? <p className="text-sm text-muted-foreground">Sin saldos pendientes.</p> : topDeudores.map((d, i) => (
              <div key={i} className="flex items-center justify-between text-sm">
                <span className="truncate">{i + 1}. {d.name}</span>
                <span className="font-semibold">{formatCOP(d.saldo)}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        {/* Nómina electrónica + costeo */}
        <Card>
          <CardHeader><CardTitle className="text-base">Nómina electrónica y costeo</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span>DSPNE aceptados</span>
              <span className="font-semibold">{nominaAceptados}/{nominaTotal}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Hojas de costeo vigentes</span>
              <span className="font-semibold">{costingSheets.length}</span>
            </div>
            <div className="flex items-center justify-between text-sm">
              <span>Costo total de nómina transmitido</span>
              <span className="font-semibold">{formatCOP(nominaDocs.filter((d) => d.status === "aceptado").reduce((s, d) => s + d.devengado_total, 0))}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="flex justify-end">
        <Button variant="outline" onClick={exportFacturas}>
          <BarChart3 className="h-4 w-4" /> Exportar facturas a Excel
        </Button>
      </div>
    </div>
  );
};

function Metric({ icon: Icon, label, value, variant }: { icon: React.ComponentType<{ className?: string }>; label: string; value: string; variant?: "warning" | "success" }) {
  return (
    <div className="rounded-lg border border-border bg-card p-3">
      <div className="flex items-center gap-2">
        <Icon className="h-4 w-4 text-muted-foreground" />
        <p className="text-xs text-muted-foreground">{label}</p>
      </div>
      <p className={`mt-1 text-lg font-semibold ${variant === "warning" ? "text-warning" : variant === "success" ? "text-success" : "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default Tableros;
