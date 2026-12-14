import { useEffect, useState, useMemo, useCallback } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { can, roleAllows } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card, CardContent, CardDescription, CardHeader, CardTitle,
} from "@/components/ui/card";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { Loader2, Plus, HandCoins, UploadCloud, Eye, Undo2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import {
  type Client, type Invoice, type Payment, type PaymentApplication,
  type DianPaymentMean, type CompanyBankAccount, CAN_MANAGE_PAGOS,
} from "@/lib/types";
import { formatCOP, applyPaymentFifo, type ApplyTarget } from "@/lib/billing";

const Pagos = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [paymentMeans, setPaymentMeans] = useState<DianPaymentMean[]>([]);
  const [bankAccounts, setBankAccounts] = useState<CompanyBankAccount[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [viewApps, setViewApps] = useState<Payment | null>(null);
  const [applications, setApplications] = useState<PaymentApplication[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [reverseTarget, setReverseTarget] = useState<Payment | null>(null);
  const [reverseReason, setReverseReason] = useState("");
  const [importOpen, setImportOpen] = useState(false);

  const canCreate = profile ? roleAllows(profile, CAN_MANAGE_PAGOS) && can(profile, "facturacion", "pagos", "create") : false;
  const canReverse = profile ? roleAllows(profile, CAN_MANAGE_PAGOS) && can(profile, "facturacion", "pagos", "update") : false;

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [pay, cl, pm, ba, inv] = await Promise.all([
      supabase.from("payments").select("*").order("payment_date", { ascending: false }),
      supabase.from("clients").select("id, name, nit").order("name"),
      supabase.from("dian_payment_means").select("*").eq("status", "activo").order("name"),
      supabase.from("company_bank_accounts").select("*").order("created_at"),
      supabase.from("invoices").select("*").in("status", ["validada", "enviada", "firmada", "contingencia"]),
    ]);
    setPayments((pay.data ?? []) as Payment[]);
    setClients((cl.data ?? []) as Client[]);
    setPaymentMeans((pm.data ?? []) as DianPaymentMean[]);
    setBankAccounts((ba.data ?? []) as CompanyBankAccount[]);
    setInvoices((inv.data ?? []) as Invoice[]);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const openViewApps = async (p: Payment) => {
    setViewApps(p);
    const { data } = await supabase.from("payment_applications").select("*").eq("payment_id", p.id);
    setApplications((data ?? []) as PaymentApplication[]);
  };

  const handleReverse = async () => {
    if (!reverseTarget) return;
    if (!reverseReason.trim()) { toast.error("Indica el motivo de la reversión"); return; }
    const { error: revErr } = await supabase.from("payment_reversals").insert({
      payment_id: reverseTarget.id,
      reason: reverseReason.trim(),
      reversed_by_name: profile?.full_name ?? null,
      amount: reverseTarget.applied_amount,
    });
    if (revErr) { toast.error("No se pudo reversar", { description: revErr.message }); return; }
    // Eliminar las aplicaciones (no se borra el pago; queda como reversado)
    await supabase.from("payment_applications").delete().eq("payment_id", reverseTarget.id);
    await supabase.from("payments").update({ status: "reversado", applied_amount: 0 }).eq("id", reverseTarget.id);
    toast.success("Pago reversado", { description: "Las aplicaciones se retiraron. El pago queda registrado como reversado." });
    setReverseTarget(null);
    setReverseReason("");
    fetchData();
  };

  const handleImportPayments = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;

    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;

      // Match client by NIT
      const nit = (row.cliente_nit || row.nit || "").trim();
      const client = clients.find((c) => c.nit === nit);
      if (!client) {
        errors.push(`${rowLabel}: no se encontró cliente con NIT "${nit}"`);
        continue;
      }

      // Parse amount
      const amt = Number((row.valor || row.amount || "0").replace(/[^\d.-]/g, "")) || 0;
      if (amt <= 0) {
        errors.push(`${rowLabel} (${nit}): valor inválido`);
        continue;
      }

      // Match payment means (optional)
      const meansName = (row.medio_pago || "").trim().toLowerCase();
      const means = meansName
        ? paymentMeans.find((pm) => pm.name.toLowerCase().includes(meansName))
        : null;

      // Match bank account (optional)
      const bankName = (row.banco || "").trim().toLowerCase();
      const bank = bankName
        ? bankAccounts.find((ba) => ba.bank_name.toLowerCase().includes(bankName))
        : null;

      const paymentDate = (row.fecha_pago || row.fecha || "").trim() || new Date().toISOString().slice(0, 10);
      const reference = (row.referencia || row.ref || "").trim() || null;

      try {
        const { data: payRow, error } = await supabase
          .from("payments")
          .insert({
            payment_date: paymentDate,
            amount: amt,
            payment_means_id: means?.id || null,
            bank_account_id: bank?.id || null,
            reference,
            client_id: client.id,
            status: "registrado",
          })
          .select()
          .single();
        if (error || !payRow) {
          errors.push(`${rowLabel} (${nit}): ${error?.message ?? "error al crear el pago"}`);
          continue;
        }

        // Aplicar FIFO a facturas con saldo del cliente
        const clientInvoices = invoices.filter(
          (inv) => inv.client_id === client.id && ["validada", "enviada", "firmada", "contingencia"].includes(inv.status),
        );
        const targets: ApplyTarget[] = clientInvoices
          .filter((inv) => inv.due_date)
          .map((inv) => ({
            invoice_id: inv.id,
            number: inv.number ?? inv.id.slice(0, 8),
            issue_date: inv.due_date!,
            capital_balance: inv.total_pagar,
            interest_balance: 0,
          }));
        const fifoResult = applyPaymentFifo(targets, amt);

        if (fifoResult.applications.length > 0) {
          const apps = fifoResult.applications.map((a) => ({
            payment_id: payRow.id,
            invoice_id: a.invoice_id,
            applied_to_interest: a.applied_to_interest,
            applied_to_capital: a.applied_to_capital,
            amount: a.applied_to_interest + a.applied_to_capital,
          }));
          await supabase.from("payment_applications").insert(apps);
          const totalApplied = fifoResult.applications.reduce(
            (s, a) => s + a.applied_to_interest + a.applied_to_capital, 0,
          );
          await supabase
            .from("payments")
            .update({ status: "aplicado", applied_amount: totalApplied })
            .eq("id", payRow.id);

          // Recibo de caja
          const { count: rcCount } = await supabase.from("cash_receipts").select("*", { count: "exact", head: true });
          const rcSeq = (rcCount ?? 0) + 1;
          const receiptNumber = `RC${new Date().getFullYear()}${String(rcSeq).padStart(6, "0")}`;
          await supabase.from("cash_receipts").insert({
            receipt_number: receiptNumber,
            payment_id: payRow.id,
            client_id: client.id,
            amount: totalApplied,
            receipt_date: paymentDate,
          });
        }
        success++;
      } catch (err) {
        errors.push(`${rowLabel} (${nit}): ${err instanceof Error ? err.message : "error desconocido"}`);
      }
    }
    return { success, errors };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <HandCoins className="h-6 w-6" /> Pagos
          </h1>
          <p className="text-sm text-muted-foreground">Registro de pagos con comprobante y aplicación automática FIFO.</p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setImportOpen(true)}><Upload className="h-4 w-4" /> Importar pagos</Button>
            <Button onClick={() => setDialogOpen(true)}><Plus className="h-4 w-4" /> Nuevo pago</Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Pagos recibidos</CardTitle>
          <CardDescription>{payments.length} pagos · {formatCOP(payments.reduce((s, p) => s + p.amount, 0))} recaudado</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : payments.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay pagos registrados.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Fecha</th>
                    <th className="pb-2 pr-3 font-medium">Cliente</th>
                    <th className="pb-2 pr-3 text-right font-medium">Valor</th>
                    <th className="pb-2 pr-3 font-medium">Referencia</th>
                    <th className="pb-2 pr-3 font-medium">Comprobante</th>
                    <th className="pb-2 pr-3 font-medium">Estado</th>
                    <th className="pb-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {payments.map((p) => {
                    const client = clientsMap.get(p.client_id);
                    return (
                      <tr key={p.id} className="border-b border-border/60">
                        <td className="py-2 pr-3">{p.payment_date}</td>
                        <td className="py-2 pr-3 font-medium">{client?.name ?? "—"}</td>
                        <td className="py-2 pr-3 text-right font-semibold">{formatCOP(p.amount)}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{p.reference ?? "—"}</td>
                        <td className="py-2 pr-3">
                          {p.voucher_url ? (
                            <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => window.open(p.voucher_url!, "_blank", "noopener,noreferrer")}>
                              <Eye className="h-3.5 w-3.5" />
                            </Button>
                          ) : <span className="text-xs text-muted-foreground">Sin</span>}
                        </td>
                        <td className="py-2 pr-3">
                          <Badge variant={p.status === "aplicado" ? "success" : p.status === "reversado" ? "destructive" : "secondary"}>
                            {p.status}
                          </Badge>
                        </td>
                        <td className="py-2">
                          <div className="flex gap-1">
                            <Button variant="ghost" size="sm" onClick={() => openViewApps(p)}>Aplicación</Button>
                            {canReverse && p.status === "aplicado" && (
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setReverseTarget(p)} title="Reversar">
                                <Undo2 className="h-3.5 w-3.5" />
                              </Button>
                            )}
                          </div>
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

      <PaymentDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        clients={clients}
        paymentMeans={paymentMeans}
        bankAccounts={bankAccounts}
        invoices={invoices}
        onSaved={fetchData}
      />

      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Importar pagos"
        description="Descarga la plantilla, llena los datos de los pagos y súbelos. Los pagos se aplican automáticamente (FIFO) a las facturas con saldo del cliente."
        templateHeaders={["fecha_pago", "cliente_nit", "valor", "medio_pago", "banco", "referencia"]}
        templateFileName="plantilla-importar-pagos"
        templateExampleRow={["2026-12-15", "900123456", "1500000", "Transferencia", "Bancolombia", "TRF-001"]}
        onImport={handleImportPayments}
        onImported={fetchData}
      />

      {/* Dialog ver aplicación */}
      <Dialog open={!!viewApps} onOpenChange={(o) => !o && setViewApps(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Aplicación del pago</DialogTitle>
            <DialogDescription>
              Pago de {viewApps ? formatCOP(viewApps.amount) : ""} — {viewApps?.payment_date}
            </DialogDescription>
          </DialogHeader>
          {applications.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">Sin aplicaciones registradas.</p>
          ) : (
            <div className="space-y-2">
              {applications.map((a) => {
                const inv = invoices.find((i) => i.id === a.invoice_id);
                return (
                  <div key={a.id} className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
                    <span className="font-mono text-xs">{inv?.number ?? a.invoice_id.slice(0, 8)}</span>
                    <div className="flex gap-4 text-xs">
                      <span>Intereses: {formatCOP(a.applied_to_interest)}</span>
                      <span>Capital: {formatCOP(a.applied_to_capital)}</span>
                      <span className="font-semibold">Total: {formatCOP(a.amount)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      {/* Reversión de pago */}
      <AlertDialog open={!!reverseTarget} onOpenChange={(o) => { if (!o) { setReverseTarget(null); setReverseReason(""); } }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Reversar el pago?</AlertDialogTitle>
            <AlertDialogDescription>
              Se retirarán las aplicaciones a facturas y el pago quedará registrado como reversado (no se borra).
              {reverseTarget ? ` Valor: ${formatCOP(reverseTarget.amount)}.` : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 px-6">
            <Label htmlFor="reverse-reason">Motivo *</Label>
            <Input id="reverse-reason" value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} placeholder="Ej. Pago duplicado, devolución, etc." />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleReverse}>Reversar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function PaymentDialog({
  open, onOpenChange, clients, paymentMeans, bankAccounts, invoices, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  clients: Client[];
  paymentMeans: DianPaymentMean[];
  bankAccounts: CompanyBankAccount[];
  invoices: Invoice[];
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [clientId, setClientId] = useState("");
  const [amount, setAmount] = useState("");
  const [paymentDate, setPaymentDate] = useState(new Date().toISOString().slice(0, 10));
  const [meansId, setMeansId] = useState("");
  const [bankAccountId, setBankAccountId] = useState("");
  const [reference, setReference] = useState("");
  const [voucherUrl, setVoucherUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  // Facturas con saldo del cliente seleccionado
  const clientInvoices = useMemo(() => {
    if (!clientId) return [];
    return invoices.filter((i) => i.client_id === clientId);
  }, [clientId, invoices]);

  // Vista previa de aplicación FIFO
  const preview = useMemo(() => {
    const amt = Number(amount) || 0;
    if (amt <= 0 || clientInvoices.length === 0) return null;
    // Saldo por factura (simplificado: total - aplicaciones previas no se calculan aquí; se usa total_pagar como capital)
    const targets: ApplyTarget[] = clientInvoices
      .filter((i) => i.due_date)
      .map((i) => ({
        invoice_id: i.id,
        number: i.number ?? i.id.slice(0, 8),
        issue_date: i.due_date!,
        capital_balance: i.total_pagar,
        interest_balance: 0,
      }));
    return applyPaymentFifo(targets, amt);
  }, [amount, clientInvoices]);

  const handleVoucherUpload = async (file: File) => {
    setUploading(true);
    try {
      const ext = file.name.split(".").pop();
      const path = `payment-vouchers/${crypto.randomUUID()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("documents").upload(path, file, { upsert: false });
      if (upErr) throw upErr;
      const { data } = supabase.storage.from("documents").getPublicUrl(path);
      setVoucherUrl(data.publicUrl);
      toast.success("Comprobante cargado");
    } catch (err) {
      toast.error("No se pudo cargar el comprobante", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async () => {
    if (!clientId) { toast.error("Selecciona un cliente"); return; }
    const amt = Number(amount) || 0;
    if (amt <= 0) { toast.error("Ingresa un valor válido"); return; }
    setSaving(true);
    try {
      const { data: payRow, error } = await supabase
        .from("payments")
        .insert({
          payment_date: paymentDate,
          amount: amt,
          payment_means_id: meansId || null,
          bank_account_id: bankAccountId || null,
          reference: reference || null,
          client_id: clientId,
          voucher_url: voucherUrl,
          status: "registrado",
        })
        .select()
        .single();
      if (error || !payRow) throw error;
      const payment = payRow as Payment;

      // Aplicar FIFO a facturas con saldo
      if (preview && preview.applications.length > 0) {
        const apps = preview.applications.map((a) => ({
          payment_id: payment.id,
          invoice_id: a.invoice_id,
          applied_to_interest: a.applied_to_interest,
          applied_to_capital: a.applied_to_capital,
          amount: a.applied_to_interest + a.applied_to_capital,
        }));
        await supabase.from("payment_applications").insert(apps);
        const totalApplied = preview.applications.reduce((s, a) => s + a.applied_to_interest + a.applied_to_capital, 0);
        await supabase.from("payments").update({ status: "aplicado", applied_amount: totalApplied }).eq("id", payment.id);

        // Recibo de caja numerado
        const { count: rcCount } = await supabase.from("cash_receipts").select("*", { count: "exact", head: true });
        const rcSeq = (rcCount ?? 0) + 1;
        const receiptNumber = `RC${new Date().getFullYear()}${String(rcSeq).padStart(6, "0")}`;
        await supabase.from("cash_receipts").insert({
          receipt_number: receiptNumber,
          payment_id: payment.id,
          client_id: clientId,
          amount: totalApplied,
          receipt_date: paymentDate,
        });
      }
      toast.success("Pago registrado y aplicado", {
        description: preview?.leftover ? `Saldo a favor: ${formatCOP(preview.leftover)}` : "Aplicado completo",
      });
      onSaved();
      onOpenChange(false);
      // reset
      setClientId(""); setAmount(""); setReference(""); setVoucherUrl(null);
    } catch (err) {
      toast.error("No se pudo guardar el pago", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Nuevo pago</DialogTitle>
          <DialogDescription>La carga del comprobante es obligatoria. La aplicación es automática (FIFO, intereses primero).</DialogDescription>
        </DialogHeader>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="space-y-2">
            <Label>Cliente *</Label>
            <Select value={clientId || "none"} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder="Selecciona" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin seleccionar</SelectItem>
                {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Valor *</Label>
            <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Fecha</Label>
            <Input type="date" value={paymentDate} onChange={(e) => setPaymentDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Medio de pago</Label>
            <Select value={meansId || "none"} onValueChange={setMeansId}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {paymentMeans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Cuenta recaudadora</Label>
            <Select value={bankAccountId || "none"} onValueChange={setBankAccountId}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {bankAccounts.map((b) => <SelectItem key={b.id} value={b.id}>{b.bank_name ?? b.id.slice(0, 8)} {b.account_number ?? ""}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Referencia</Label>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} />
          </div>
          <div className="space-y-2 sm:col-span-2">
            <Label>Comprobante (PDF/JPG/PNG) *</Label>
            <input
              type="file"
              className="hidden"
              id="payment-voucher-input"
              accept=".pdf,image/*"
              onChange={(e) => { const f = e.target.files?.[0]; if (f) handleVoucherUpload(f); e.target.value = ""; }}
            />
            <div className="flex items-center gap-2">
              <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => document.getElementById("payment-voucher-input")?.click()}>
                {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                {voucherUrl ? "Reemplazar" : "Cargar"}
              </Button>
              {voucherUrl && <Badge variant="success">Cargado</Badge>}
            </div>
          </div>
        </div>

        {preview && (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Vista previa de aplicación (FIFO)</Label>
            {preview.applications.length === 0 ? (
              <p className="text-xs text-muted-foreground">No hay facturas con saldo para aplicar.</p>
            ) : (
              <div className="space-y-1">
                {preview.applications.map((a) => {
                  const inv = clientInvoices.find((i) => i.id === a.invoice_id);
                  return (
                    <div key={a.invoice_id} className="flex items-center justify-between text-xs">
                      <span className="font-mono">{inv?.number ?? a.invoice_id.slice(0, 8)}</span>
                      <span>{formatCOP(a.applied_to_capital + a.applied_to_interest)}</span>
                    </div>
                  );
                })}
                {preview.leftover > 0 && (
                  <p className="border-t border-border/60 pt-1 text-xs font-medium text-warning">
                    Saldo a favor: {formatCOP(preview.leftover)}
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving || !voucherUrl}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Registrar pago
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default Pagos;
