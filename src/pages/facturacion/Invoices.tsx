import { useEffect, useState, useMemo, useCallback, useRef } from "react";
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
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Loader2, Plus, ReceiptText, MoreVertical, Eye, Pencil, AlertTriangle, Zap, FileMinus, FilePlus, Download, Mail, Copy, CalendarDays, ChevronDown, ChevronRight } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { NotaFormDialog } from "./NotaFormDialog";
import {
  type Client, type ClientContract, type ClientContractService,
  type BillingConcept, type Invoice, type InvoiceLine,
  type DianResolution, type DianPaymentMean, type DianConfig, type TaxRate,
  type CompanyBankAccount,
  INVOICE_STATUS_LABELS, INVOICE_STATUS_VARIANTS, CAN_MANAGE_FACTURACION,
} from "@/lib/types";
import {
  computeInvoiceTotals, validateLineCost, computeCUFE, cufeAmount, formatCOP,
  amountToWords, type InvoiceLineInput,
} from "@/lib/billing";
import { generateInvoicePdf } from "@/lib/billing-pdf";
import { useCompanyProfile } from "@/hooks/use-company-profile";

interface DraftLine {
  key: string;
  concept_id: string;
  concept_name: string;
  quantity: string;
  unit_price: string;
  discount: string;
  iva_rate: string;
  inc_rate: string;
  retefuente_rate: string;
  reteiva_rate: string;
  reteica_rate: string;
  cost_value: number;
  standard_item_code: string;
  unit_code: string;
  iva_mode: string;
  aiu_pct: string;
}

const Invoices = () => {
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [concepts, setConcepts] = useState<BillingConcept[]>([]);
  const [resolutions, setResolutions] = useState<DianResolution[]>([]);
  const [paymentMeans, setPaymentMeans] = useState<DianPaymentMean[]>([]);
  const [icaRates, setIcaRates] = useState<TaxRate[]>([]);
  const [bankAccounts, setBankAccounts] = useState<CompanyBankAccount[]>([]);
  const [dianConfig, setDianConfig] = useState<DianConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Invoice | null>(null);
  const [emitting, setEmitting] = useState<string | null>(null);
  const [notaTarget, setNotaTarget] = useState<Invoice | null>(null);
  const [notaType, setNotaType] = useState<"nota_credito" | "nota_debito">("nota_credito");
  const [notaOpen, setNotaOpen] = useState(false);
  const [dupOpen, setDupOpen] = useState(false);

  const canCreate = profile ? roleAllows(profile, CAN_MANAGE_FACTURACION) && can(profile, "facturacion", "facturas", "create") : false;

  const fetchData = useCallback(async () => {
    setLoading(true);
    const [inv, cl, co, re, pm, dc, ica, banks] = await Promise.all([
      supabase.from("invoices").select("*").order("created_at", { ascending: false }),
      supabase.from("clients").select("id, name, nit, contact_email, status, is_special").eq("status", "activo").order("name"),
      supabase.from("billing_concepts").select("*").eq("status", "activo").order("name"),
      supabase.from("dian_resolutions").select("*").eq("status", "activo").order("created_at", { ascending: false }),
      supabase.from("dian_payment_means").select("*").eq("status", "activo").order("name"),
      supabase.from("dian_config").select("*").maybeSingle(),
      supabase.from("tax_rates").select("*").in("tax_type", ["ICA", "ReteICA"]).order("municipality"),
      supabase.from("company_bank_accounts").select("*").order("created_at"),
    ]);
    setInvoices((inv.data ?? []) as Invoice[]);
    setClients((cl.data ?? []) as Client[]);
    setConcepts((co.data ?? []) as BillingConcept[]);
    setResolutions((re.data ?? []) as DianResolution[]);
    setPaymentMeans((pm.data ?? []) as DianPaymentMean[]);
    setIcaRates((ica.data ?? []) as TaxRate[]);
    setBankAccounts((banks.data ?? []) as CompanyBankAccount[]);
    setDianConfig((dc.data ?? null) as DianConfig | null);
    setLoading(false);
  }, []);

  useEffect(() => { fetchData(); }, [fetchData]);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const handleEmit = async (invoice: Invoice) => {
    if (!companyProfile?.nit) {
      toast.error("Falta el NIT del emisor", { description: "Completa el perfil de empresa." });
      return;
    }
    const client = clientsMap.get(invoice.client_id);
    if (!client) { toast.error("Cliente no encontrado"); return; }
    // Resolución vigente del ambiente activo
    const ambiente = dianConfig?.ambiente ?? 2;
    const resolution = resolutions.find((r) => r.ambiente === ambiente);
    if (!resolution) {
      toast.error("Sin resolución de numeración", { description: `Configura una resolución para el ambiente ${ambiente === 2 ? "pruebas" : "producción"}.` });
      return;
    }
    if (resolution.last_number >= resolution.range_to) {
      toast.error("Rango agotado", { description: "La resolución no tiene consecutivos disponibles." });
      return;
    }
    setEmitting(invoice.id);
    try {
      const nextNumber = resolution.last_number + 1;
      const fullNumber = `${resolution.prefix}${String(nextNumber).padStart(resolution.range_to.toString().length, "0")}`;
      const issueTime = new Date().toLocaleTimeString("es-CO", { hour12: false, timeZone: "America/Bogota" }).slice(0, 8);
      const issueDate = invoice.issue_date;
      const nitEmisor = companyProfile.nit;
      const numAdquirente = client.nit || "222222222222";
      const claveTecnica = resolution.clave_tecnica ?? "";
      const cufe = await computeCUFE({
        numFac: fullNumber,
        fecFac: issueDate,
        horFac: `${issueTime}-05:00`,
        valFac: cufeAmount(invoice.subtotal),
        valIva: cufeAmount(invoice.total_iva),
        valInc: cufeAmount(invoice.total_inc),
        valIca: "0.00",
        valTot: cufeAmount(invoice.total_pagar),
        nitEmisor,
        numAdquirente,
        claveTecnica,
        tipoAmbiente: String(ambiente),
      });
      const simulatedResponse = {
        isValid: true,
        statusCode: "00",
        statusDescription: "Documento validado por la DIAN (modo simulado)",
        environment: ambiente,
        simulationMode: dianConfig?.simulation_mode ?? true,
        emittedAt: new Date().toISOString(),
      };
      const { error: invErr } = await supabase
        .from("invoices")
        .update({
          number: fullNumber,
          cufe,
          status: "validada",
          resolution_id: resolution.id,
          ambiente,
          dian_response: simulatedResponse,
          sent_at: new Date().toISOString(),
          delivered_at: new Date().toISOString(),
        })
        .eq("id", invoice.id);
      if (invErr) throw invErr;
      await supabase.from("dian_resolutions").update({ last_number: nextNumber }).eq("id", resolution.id);
      toast.success("Factura emitida y validada (simulado)", { description: `N° ${fullNumber}` });
      fetchData();
    } catch (err) {
      toast.error("No se pudo emitir", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setEmitting(null);
    }
  };

  const openNew = () => { setEditing(null); setDialogOpen(true); };
  const openEdit = (inv: Invoice) => { setEditing(inv); setDialogOpen(true); };

  const handleViewPdf = async (invoice: Invoice, preview: boolean) => {
    const client = clientsMap.get(invoice.client_id);
    const resolution = resolutions.find((r) => r.id === invoice.resolution_id);
    const { data: lineData } = await supabase.from("invoice_lines").select("*").eq("invoice_id", invoice.id);
    try {
      await generateInvoicePdf(
        { invoice, lines: (lineData ?? []) as InvoiceLine[], client, company: companyProfile, resolution, bankAccounts },
        preview
      );
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: err instanceof Error ? err.message : undefined });
    }
  };

  const handleSendEmail = async (invoice: Invoice) => {
    const client = clientsMap.get(invoice.client_id);
    if (!client?.contact_email) {
      toast.error("El cliente no tiene correo", { description: "Registra un correo de facturación al cliente." });
      return;
    }
    setEmitting(invoice.id);
    try {
      const { data: fnData, error: fnError } = await supabase.functions.invoke("send-invoice-email", {
        body: { invoice_id: invoice.id },
      });
      const errMsg = (fnData as { error?: string } | null)?.error ?? fnError?.message;
      if (errMsg) throw new Error(errMsg);
      toast.success("Factura enviada por correo", { description: client.contact_email });
      fetchData();
    } catch (err) {
      toast.error("No se pudo enviar", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setEmitting(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <ReceiptText className="h-6 w-6" /> Facturas electrónicas
          </h1>
          <p className="text-sm text-muted-foreground">
            Facturas de venta DIAN. {dianConfig?.simulation_mode !== false ? "Modo simulado activo." : "Modo producción."}
          </p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setDupOpen(true)}><Copy className="h-4 w-4" /> Duplicar mes</Button>
            <Button onClick={openNew}><Plus className="h-4 w-4" /> Nueva factura</Button>
          </div>
        )}
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Listado de facturas</CardTitle>
          <CardDescription>{invoices.length} facturas</CardDescription>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
          ) : invoices.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">No hay facturas. Crea la primera.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b border-border text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-3 font-medium">Número</th>
                    <th className="pb-2 pr-3 font-medium">Cliente</th>
                    <th className="pb-2 pr-3 font-medium">Fecha</th>
                    <th className="pb-2 pr-3 text-right font-medium">Total</th>
                    <th className="pb-2 pr-3 font-medium">Estado</th>
                    <th className="pb-2 font-medium">CUFE</th>
                    <th className="pb-2"></th>
                  </tr>
                </thead>
                <tbody>
                  {invoices.map((inv) => {
                    const client = clientsMap.get(inv.client_id);
                    return (
                      <tr key={inv.id} className="border-b border-border/60">
                        <td className="py-2 pr-3 font-mono text-xs">{inv.number ?? "—"}</td>
                        <td className="py-2 pr-3 font-medium">{client?.name ?? "—"}</td>
                        <td className="py-2 pr-3 text-muted-foreground">{inv.issue_date}</td>
                        <td className="py-2 pr-3 text-right font-medium">{formatCOP(inv.total_pagar)}</td>
                        <td className="py-2 pr-3">
                          <Badge variant={INVOICE_STATUS_VARIANTS[inv.status] ?? "secondary"}>
                            {INVOICE_STATUS_LABELS[inv.status] ?? inv.status}
                          </Badge>
                        </td>
                        <td className="py-2 pr-3 font-mono text-[10px] text-muted-foreground">{inv.cufe ? inv.cufe.slice(0, 12) + "…" : "—"}</td>
                        <td className="py-2">
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              {inv.status === "borrador" && (
                                <DropdownMenuItem onClick={() => handleEmit(inv)} disabled={emitting === inv.id}>
                                  {emitting === inv.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Zap className="h-4 w-4" />}
                                  Emitir a DIAN (simulado)
                                </DropdownMenuItem>
                              )}
                              <DropdownMenuItem onClick={() => openEdit(inv)}>
                                <Pencil className="h-4 w-4" /> Editar
                              </DropdownMenuItem>
                              {inv.status === "validada" && (
                                <>
                                  <DropdownMenuItem onClick={() => toast.info("CUFE", { description: inv.cufe ?? "" })}>
                                    <Eye className="h-4 w-4" /> Ver CUFE
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleViewPdf(inv, true)}>
                                    <Eye className="h-4 w-4" /> Ver PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleViewPdf(inv, false)}>
                                    <Download className="h-4 w-4" /> Descargar PDF
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => handleSendEmail(inv)} disabled={emitting === inv.id}>
                                    {emitting === inv.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                                    Enviar al cliente
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => { setNotaTarget(inv); setNotaType("nota_credito"); setNotaOpen(true); }}>
                                    <FileMinus className="h-4 w-4" /> Nota crédito
                                  </DropdownMenuItem>
                                  <DropdownMenuItem onClick={() => { setNotaTarget(inv); setNotaType("nota_debito"); setNotaOpen(true); }}>
                                    <FilePlus className="h-4 w-4" /> Nota débito
                                  </DropdownMenuItem>
                                </>
                              )}
                            </DropdownMenuContent>
                          </DropdownMenu>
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

      <InvoiceFormDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        editing={editing}
        clients={clients}
        concepts={concepts}
        paymentMeans={paymentMeans}
        icaRates={icaRates}
        bankAccounts={bankAccounts}
        companyNit={companyProfile?.nit ?? ""}
        onSaved={fetchData}
      />

      <NotaFormDialog
        open={notaOpen}
        onOpenChange={setNotaOpen}
        invoice={notaTarget}
        client={notaTarget ? clientsMap.get(notaTarget.client_id) : undefined}
        noteType={notaType}
        onSaved={fetchData}
      />

      <DuplicateMonthDialog
        open={dupOpen}
        onOpenChange={setDupOpen}
        clients={clients}
        onSaved={fetchData}
      />
    </div>
  );
};

// ---------------- Formulario de factura ----------------

/** Último día del mes de una fecha YYYY-MM-DD. */
function lastDayOfMonth(dateStr: string): string {
  const [y, m] = dateStr.split("-").map(Number);
  const last = new Date(y, m, 0).getDate();
  return `${y}-${String(m).padStart(2, "0")}-${String(last).padStart(2, "0")}`;
}

/** Fecha en formato compacto sin guiones: "2026-12-14" → "20261214". */
function dateToCompact(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

function InvoiceFormDialog({
  open, onOpenChange, editing, clients, concepts, paymentMeans, icaRates, bankAccounts, companyNit, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  editing: Invoice | null;
  clients: Client[];
  concepts: BillingConcept[];
  paymentMeans: DianPaymentMean[];
  icaRates: TaxRate[];
  bankAccounts: CompanyBankAccount[];
  companyNit: string;
  onSaved: () => void;
}) {
  const [saving, setSaving] = useState(false);
  const [clientId, setClientId] = useState("");
  const [contractId, setContractId] = useState("");
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [contractServices, setContractServices] = useState<ClientContractService[]>([]);
  const [paymentForm, setPaymentForm] = useState<"contado" | "credito">("credito");
  const [paymentMeansId, setPaymentMeansId] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [issueDate, setIssueDate] = useState(new Date().toISOString().slice(0, 10));
  const [purchaseOrder, setPurchaseOrder] = useState("");
  const [notes, setNotes] = useState("");
  const [advanceAmount, setAdvanceAmount] = useState("0");
  const [lines, setLines] = useState<DraftLine[]>([]);
  const [expandedTaxKey, setExpandedTaxKey] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    if (editing) {
      setClientId(editing.client_id);
      setContractId(editing.contract_id ?? "");
      setPaymentForm(editing.payment_form as "contado" | "credito");
      setPaymentMeansId(editing.payment_means_id ?? "");
      setDueDate(editing.due_date ?? "");
      setIssueDate(editing.issue_date);
      setPurchaseOrder(editing.purchase_order ?? "");
      setNotes(editing.notes ?? "");
      setAdvanceAmount(String(editing.advance_amount));
      // Cargar líneas existentes
      supabase.from("invoice_lines").select("*").eq("invoice_id", editing.id).then(({ data }) => {
        setLines(((data ?? []) as InvoiceLine[]).map((l) => ({
          key: l.id, concept_id: l.concept_id ?? "", concept_name: l.concept_name,
          quantity: String(l.quantity), unit_price: String(l.unit_price), discount: String(l.discount),
          iva_rate: String(l.iva_rate), inc_rate: String(l.inc_rate),
          retefuente_rate: String(l.retefuente_rate), reteiva_rate: String(l.reteiva_rate), reteica_rate: String(l.reteica_rate),
          cost_value: l.cost_value, standard_item_code: l.standard_item_code ?? "", unit_code: l.unit_code ?? "",
          iva_mode: l.iva_mode ?? "general", aiu_pct: "0",
        })));
      });
    } else {
      const today = new Date().toISOString().slice(0, 10);
      const transferenciaPM = paymentMeans.find((pm) => pm.name.toLowerCase().includes("transferencia"));
      setClientId("");
      setContractId("");
      setPaymentForm("contado");
      setPaymentMeansId(transferenciaPM?.id ?? "");
      setDueDate(lastDayOfMonth(today));
      setIssueDate(today);
      setPurchaseOrder(dateToCompact(today));
      setNotes("");
      setAdvanceAmount("0");
      setLines([]);
    }
  }, [editing, open, paymentMeans]);

  // Cargar contratos del cliente
  useEffect(() => {
    if (!clientId) { setContracts([]); setContractServices([]); return; }
    supabase.from("client_contracts").select("*").eq("client_id", clientId).eq("status", "vigente").then(({ data }) => {
      setContracts((data ?? []) as ClientContract[]);
    });
  }, [clientId]);

  // Mapa de conceptos por nombre y por tipo de servicio para precargar los
  // conceptos de facturación asociados a los servicios del contrato.
  const conceptsByName = useMemo(() => {
    const m = new Map<string, BillingConcept>();
    for (const c of concepts) {
      m.set(c.name.trim().toLowerCase(), c);
    }
    return m;
  }, [concepts]);
  const conceptsByNameRef = useRef(conceptsByName);
  conceptsByNameRef.current = conceptsByName;

  const conceptsByServiceType = useMemo(() => {
    const m = new Map<string, BillingConcept>();
    for (const c of concepts) {
      if (c.service_type_id) m.set(c.service_type_id, c);
    }
    return m;
  }, [concepts]);
  const conceptsByServiceTypeRef = useRef(conceptsByServiceType);
  conceptsByServiceTypeRef.current = conceptsByServiceType;

  /** Construye una línea de factura a partir de un servicio del contrato.
   *  Busca el concepto de facturación correlacionado al tipo de servicio
   *  (service_type_id) del contrato; si no hay vinculación, intenta coincidir
   *  por nombre con el tipo de servicio. Precarga los valores del contrato que
   *  son facturables y editables: cantidad (staff_count) y precio unitario
   *  (unit_rate negociado); el concepto aporta su configuración tributaria
   *  (tasas, costo, modo IVA, AIU). Si no hay concepto, conserva IVA 19%. */
  const buildLineFromService = useCallback((s: ClientContractService): DraftLine => {
    const st = (s as unknown as Record<string, unknown>).service_types as { name?: string } | null | undefined;
    const serviceName = st?.name ?? `Servicio (${s.staff_count})`;
    const matched =
      (s.service_type_id ? conceptsByServiceTypeRef.current.get(s.service_type_id) : undefined)
      ?? conceptsByNameRef.current.get(serviceName.trim().toLowerCase());
    const quantity = String(s.staff_count);
    // Precio unitario: se prioriza la tarifa negociada en el contrato (editable);
    // si el contrato no la trae, se usa el precio sugerido/costo del concepto.
    const unitPrice = s.unit_rate
      ? String(s.unit_rate)
      : matched
        ? (matched.suggested_price ? String(matched.suggested_price) : String(matched.cost_value))
        : String(s.unit_rate ?? 0);
    if (matched) {
      return {
        key: crypto.randomUUID(),
        concept_id: matched.id,
        concept_name: matched.name,
        quantity,
        unit_price: unitPrice,
        discount: "0",
        iva_rate: String(matched.iva_rate),
        inc_rate: String(matched.inc_rate),
        retefuente_rate: String(matched.retefuente_rate),
        reteiva_rate: String(matched.reteiva_rate),
        reteica_rate: String(matched.reteica_rate),
        cost_value: matched.cost_value,
        standard_item_code: matched.standard_item_code ?? "",
        unit_code: "",
        iva_mode: matched.iva_mode ?? "general",
        aiu_pct: String(matched.aiu_pct ?? 0),
      };
    }
    return {
      key: crypto.randomUUID(),
      concept_id: "",
      concept_name: serviceName,
      quantity,
      unit_price: unitPrice,
      discount: "0", iva_rate: "19", inc_rate: "0", retefuente_rate: "0", reteiva_rate: "0", reteica_rate: "0",
      cost_value: 0, standard_item_code: "", unit_code: "", iva_mode: "general", aiu_pct: "0",
    };
  }, []);

  // Cargar servicios del contrato y auto-cargar líneas (solo en factura nueva)
  useEffect(() => {
    if (!contractId) { setContractServices([]); return; }
    supabase
      .from("client_contract_services")
      .select("*, service_types(name)")
      .eq("contract_id", contractId)
      .then(({ data }) => {
        const services = (data ?? []) as ClientContractService[];
        setContractServices(services);
        if (!editing && services.length > 0) {
          setLines(services.map(buildLineFromService));
          toast.success(`${services.length} conceptos cargados desde el contrato`);
        }
      });
  }, [contractId, editing, buildLineFromService]);

  const conceptsMap = useMemo(() => new Map(concepts.map((c) => [c.id, c])), [concepts]);
  const uniqueIcaRates = useMemo(() => {
    const seen = new Set<number>();
    return icaRates.filter((r) => {
      if (seen.has(r.rate)) return false;
      seen.add(r.rate);
      return true;
    });
  }, [icaRates]);

  const lineInputs: InvoiceLineInput[] = lines.map((l) => ({
    concept_id: l.concept_id || null,
    concept_name: l.concept_name,
    quantity: Number(l.quantity) || 0,
    unit_price: Number(l.unit_price) || 0,
    discount: Number(l.discount) || 0,
    iva_rate: Number(l.iva_rate) || 0,
    inc_rate: Number(l.inc_rate) || 0,
    retefuente_rate: Number(l.retefuente_rate) || 0,
    reteiva_rate: Number(l.reteiva_rate) || 0,
    reteica_rate: Number(l.reteica_rate) || 0,
    cost_value: l.cost_value,
    iva_mode: (l.iva_mode as "general" | "aiu") ?? "general",
    aiu_pct: Number(l.aiu_pct) || 0,
  }));

  const totals = useMemo(() => computeInvoiceTotals(lineInputs, [], Number(advanceAmount) || 0), [lines, advanceAmount]);
  const violations = useMemo(() => validateLineCost(lineInputs), [lines]);

  const addLine = () => {
    setLines((prev) => [...prev, {
      key: crypto.randomUUID(), concept_id: "", concept_name: "", quantity: "1", unit_price: "0",
      discount: "0", iva_rate: "0", inc_rate: "0", retefuente_rate: "0", reteiva_rate: "0", reteica_rate: "0",
      cost_value: 0, standard_item_code: "", unit_code: "", iva_mode: "general", aiu_pct: "0",
    }]);
  };

  const loadFromContract = () => {
    if (contractServices.length === 0) { toast.info("El contrato no tiene servicios"); return; }
    setLines(contractServices.map(buildLineFromService));
    toast.success(`${contractServices.length} líneas cargadas desde el contrato`);
  };

  const updateLine = (key: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  };

  const onConceptChange = (key: string, conceptId: string) => {
    const c = conceptsMap.get(conceptId);
    if (!c) { updateLine(key, { concept_id: "", concept_name: "" }); return; }
    updateLine(key, {
      concept_id: conceptId,
      concept_name: c.name,
      unit_price: c.suggested_price ? String(c.suggested_price) : String(c.cost_value),
      iva_rate: String(c.iva_rate),
      inc_rate: String(c.inc_rate),
      retefuente_rate: String(c.retefuente_rate),
      reteiva_rate: String(c.reteiva_rate),
      reteica_rate: String(c.reteica_rate),
      cost_value: c.cost_value,
      standard_item_code: c.standard_item_code ?? "",
      iva_mode: c.iva_mode ?? "general",
      aiu_pct: String(c.aiu_pct ?? 0),
    });
  };

  const removeLine = (key: string) => setLines((prev) => prev.filter((l) => l.key !== key));

  const handleSave = async () => {
    if (!clientId) { toast.error("Selecciona un cliente"); return; }
    if (lines.length === 0) { toast.error("Agrega al menos una línea"); return; }
    const invalid = lines.filter((l) => !l.concept_id);
    if (invalid.length > 0) {
      toast.error("Todas las líneas deben tener un concepto", { description: `${invalid.length} línea(s) sin concepto.` });
      return;
    }
    if (violations.length > 0) {
      toast.error("Venta por debajo del costo", {
        description: `${violations.length} línea(s) incumplen venta ≥ costo. Corrige o solicita excepción a Gerencia.`,
      });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        client_id: clientId,
        contract_id: contractId || null,
        issue_date: issueDate,
        due_date: dueDate || null,
        payment_form: paymentForm,
        payment_means_id: paymentMeansId || null,
        purchase_order: purchaseOrder || null,
        notes: notes || null,
        advance_amount: Number(advanceAmount) || 0,
        subtotal: totals.subtotal,
        base_gravable: totals.base_gravable,
        total_iva: totals.total_iva,
        total_inc: totals.total_inc,
        total_retefuente: totals.total_retefuente,
        total_reteiva: totals.total_reteiva,
        total_reteica: totals.total_reteica,
        total_descuentos: totals.total_descuentos,
        total_cargos: totals.total_cargos,
        total_pagar: totals.total_pagar,
        cost_total: totals.cost_total,
        margin_total: totals.margin_total,
        status: editing?.status ?? "borrador",
      };
      let invoiceId = editing?.id;
      if (editing) {
        if (editing.status !== "borrador") {
          toast.error("La factura no se puede editar", { description: "Solo las facturas en borrador son editables." });
          setSaving(false);
          return;
        }
        await supabase.from("invoices").update(payload).eq("id", editing.id);
        await supabase.from("invoice_lines").delete().eq("invoice_id", editing.id);
      } else {
        const { data, error } = await supabase.from("invoices").insert(payload).select().single();
        if (error || !data) throw error;
        invoiceId = (data as Invoice).id;
      }
      const lineRows = lines.map((l) => {
        const idx = lines.indexOf(l);
        return {
          invoice_id: invoiceId,
          concept_id: l.concept_id || null,
          concept_name: l.concept_name,
          standard_item_code: l.standard_item_code || null,
          unit_code: l.unit_code || null,
          quantity: Number(l.quantity) || 0,
          unit_price: Number(l.unit_price) || 0,
          discount: Number(l.discount) || 0,
          iva_rate: Number(l.iva_rate) || 0,
          inc_rate: Number(l.inc_rate) || 0,
          retefuente_rate: Number(l.retefuente_rate) || 0,
          reteiva_rate: Number(l.reteiva_rate) || 0,
          reteica_rate: Number(l.reteica_rate) || 0,
          line_extension: totals.lineExtensions[idx] ?? 0,
          line_tax: totals.lineTaxes[idx] ?? 0,
          cost_value: l.cost_value,
          margin: totals.lineMargins[idx] ?? 0,
          iva_mode: l.iva_mode ?? "general",
          aiu_base: totals.lineIvaBases[idx] ?? 0,
        };
      });
      if (lineRows.length > 0) await supabase.from("invoice_lines").insert(lineRows);
      toast.success(editing ? "Factura actualizada" : "Factura guardada como borrador");
      onSaved();
      onOpenChange(false);
    } catch (err) {
      toast.error("No se pudo guardar", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{editing ? "Editar factura (borrador)" : "Nueva factura electrónica"}</DialogTitle>
          <DialogDescription>
            Construye la factura desde los conceptos maestros. Los totales se calculan en tiempo real.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label>Cliente *</Label>
            <Select value={clientId || "none"} onValueChange={setClientId}>
              <SelectTrigger><SelectValue placeholder="Selecciona el cliente" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin seleccionar</SelectItem>
                {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Contrato (opcional)</Label>
            <Select value={contractId || "none"} onValueChange={setContractId}>
              <SelectTrigger><SelectValue placeholder="Sin contrato" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin contrato</SelectItem>
                {contracts.map((c) => <SelectItem key={c.id} value={c.id}>{c.contract_number ?? c.id.slice(0, 8)}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-end">
            <Button type="button" variant="outline" size="sm" onClick={loadFromContract} disabled={!contractId}>
              Recargar conceptos
            </Button>
          </div>
          <div className="space-y-2">
            <Label>Fecha emisión</Label>
            <Input type="date" value={issueDate} onChange={(e) => setIssueDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Forma de pago</Label>
            <Select value={paymentForm} onValueChange={(v) => setPaymentForm(v as "contado" | "credito")}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="contado">Contado</SelectItem><SelectItem value="credito">Crédito</SelectItem></SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Vencimiento</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Medio de pago</Label>
            <Select value={paymentMeansId || "none"} onValueChange={setPaymentMeansId}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {paymentMeans.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-2">
            <Label>Orden de compra</Label>
            <Input value={purchaseOrder} onChange={(e) => setPurchaseOrder(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Anticipo</Label>
            <Input type="number" value={advanceAmount} onChange={(e) => setAdvanceAmount(e.target.value)} />
          </div>
        </div>

        {/* Líneas */}
        <div className="space-y-2 rounded-lg border border-border p-3">
          <div className="flex items-center justify-between">
            <Label>Líneas de factura</Label>
            <Button type="button" size="sm" variant="outline" onClick={addLine}><Plus className="h-3.5 w-3.5" />Agregar línea</Button>
          </div>
          {lines.length === 0 ? (
            <p className="text-xs text-muted-foreground">Agrega líneas desde la maestra de conceptos.</p>
          ) : (
            <div className="space-y-2">
              {lines.map((l, idx) => (
                <div key={l.key} className="space-y-2 rounded-md bg-muted/40 p-2">
                  <div className="flex flex-wrap items-end gap-2">
                    <div className="min-w-[200px] flex-1 space-y-1">
                      <Label className="text-xs text-muted-foreground">Concepto</Label>
                      <Select value={l.concept_id || "none"} onValueChange={(v) => onConceptChange(l.key, v)}>
                        <SelectTrigger className="h-8 text-sm"><SelectValue placeholder="Selecciona concepto" /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="none">Sin definir</SelectItem>
                          {concepts.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="w-20 space-y-1">
                      <Label className="text-xs text-muted-foreground">Cantidad</Label>
                      <Input type="number" className="h-8 text-sm" value={l.quantity} onChange={(e) => updateLine(l.key, { quantity: e.target.value })} />
                    </div>
                    <div className="w-28 space-y-1">
                      <Label className="text-xs text-muted-foreground">Vr. unitario</Label>
                      <Input type="number" className="h-8 text-sm" value={l.unit_price} onChange={(e) => updateLine(l.key, { unit_price: e.target.value })} />
                    </div>
                    <div className="w-24 space-y-1">
                      <Label className="text-xs text-muted-foreground">Descuento</Label>
                      <Input type="number" className="h-8 text-sm" value={l.discount} onChange={(e) => updateLine(l.key, { discount: e.target.value })} />
                    </div>
                    <div className="w-28 space-y-1">
                      <Label className="text-xs text-muted-foreground">Modo IVA</Label>
                      <Select value={l.iva_mode} onValueChange={(v) => updateLine(l.key, { iva_mode: v })}>
                        <SelectTrigger className="h-8 text-sm"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="general">General</SelectItem>
                          <SelectItem value="aiu">AIU</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {l.iva_mode === "aiu" && (
                      <div className="w-24 space-y-1">
                        <Label className="text-xs text-muted-foreground">% AIU</Label>
                        <Input type="number" className="h-8 text-sm" value={l.aiu_pct} onChange={(e) => updateLine(l.key, { aiu_pct: e.target.value })} />
                      </div>
                    )}
                    <div className="w-28 space-y-1">
                      <Label className="text-xs text-muted-foreground">Subtotal</Label>
                      <div className="flex h-8 items-center rounded-md border border-input bg-muted px-2 text-sm font-medium">
                        {formatCOP(totals.lineExtensions[idx] ?? 0)}
                      </div>
                    </div>
                    <Button type="button" variant="ghost" size="icon" className="h-8 w-8 text-destructive hover:text-destructive" onClick={() => removeLine(l.key)}>
                      <span className="text-lg leading-none">×</span>
                    </Button>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
                    <span>IVA {l.iva_rate}% = {formatCOP(totals.lineTaxes[idx] ?? 0)}</span>
                    {l.iva_mode === "aiu" && (
                      <Badge variant="secondary" className="text-[10px]">IVA por AIU</Badge>
                    )}
                    {l.iva_mode === "aiu" && (
                      <span>Base IVA: {formatCOP(totals.lineIvaBases[idx] ?? 0)}</span>
                    )}
                    <div className="flex items-center gap-1">
                      <span>ICA:</span>
                      <Select value={l.reteica_rate || "0"} onValueChange={(v) => updateLine(l.key, { reteica_rate: v })}>
                        <SelectTrigger className="h-6 w-44 text-xs"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">Sin ICA</SelectItem>
                          {uniqueIcaRates.map((r) => (
                            <SelectItem key={r.id} value={String(r.rate)}>
                              {r.municipality ?? "General"} — {r.rate}%
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <span>Costo: {formatCOP(l.cost_value)}</span>
                    <span>Margen: {formatCOP(totals.lineMargins[idx] ?? 0)}</span>
                    <button
                      type="button"
                      className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
                      onClick={() => setExpandedTaxKey(expandedTaxKey === l.key ? null : l.key)}
                    >
                      {expandedTaxKey === l.key ? "Ocultar impuestos" : "Ver impuestos"}
                      <ChevronDown className={`h-3 w-3 transition-transform ${expandedTaxKey === l.key ? "rotate-180" : ""}`} />
                    </button>
                  </div>
                  {expandedTaxKey === l.key && (() => {
                    const ext = totals.lineExtensions[idx] ?? 0;
                    const ivaVal = totals.lineTaxes[idx] ?? 0;
                    const incVal = ext * (Number(l.inc_rate) || 0) / 100;
                    const rfVal = ext * (Number(l.retefuente_rate) || 0) / 100;
                    const riVal = ext * (Number(l.reteiva_rate) || 0) / 100;
                    const ricaVal = ext * (Number(l.reteica_rate) || 0) / 100;
                    return (
                      <div className="mt-2 grid grid-cols-2 gap-2 rounded-md bg-muted/40 p-2 text-xs sm:grid-cols-3 lg:grid-cols-5">
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">IVA %</Label>
                          <Input type="number" className="h-7 text-xs" value={l.iva_rate} onChange={(e) => updateLine(l.key, { iva_rate: e.target.value })} />
                          <span className="font-medium text-foreground">{formatCOP(ivaVal)}</span>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">INC %</Label>
                          <Input type="number" className="h-7 text-xs" value={l.inc_rate} onChange={(e) => updateLine(l.key, { inc_rate: e.target.value })} />
                          <span className="font-medium text-foreground">{formatCOP(incVal)}</span>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">ReteFuente %</Label>
                          <Input type="number" className="h-7 text-xs" value={l.retefuente_rate} onChange={(e) => updateLine(l.key, { retefuente_rate: e.target.value })} />
                          <span className="font-medium text-foreground">{formatCOP(rfVal)}</span>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">ReteIVA %</Label>
                          <Input type="number" className="h-7 text-xs" value={l.reteiva_rate} onChange={(e) => updateLine(l.key, { reteiva_rate: e.target.value })} />
                          <span className="font-medium text-foreground">{formatCOP(riVal)}</span>
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[10px] text-muted-foreground">ReteICA %</Label>
                          <Input type="number" className="h-7 text-xs" value={l.reteica_rate} onChange={(e) => updateLine(l.key, { reteica_rate: e.target.value })} />
                          <span className="font-medium text-foreground">{formatCOP(ricaVal)}</span>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              ))}
            </div>
          )}

          {violations.length > 0 && (
            <div className="flex items-start gap-2 rounded-md bg-destructive/10 p-2 text-xs text-destructive">
              <AlertTriangle className="h-4 w-4 shrink-0" />
              <div>
                <p className="font-semibold">Venta por debajo del costo — bloqueado</p>
                {violations.map((v) => (
                  <p key={v.lineIndex}>{v.concept_name}: costo {formatCOP(v.cost)} / venta {formatCOP(v.sale)} / diff {formatCOP(v.difference)} (margen {v.marginPct.toFixed(1)}%)</p>
                ))}
              </div>
            </div>
          )}

          {/* Totales */}
          <div className="mt-2 grid grid-cols-2 gap-x-6 gap-y-1 rounded-md bg-primary/5 p-3 text-sm sm:grid-cols-3">
            <Tot label="Subtotal" value={formatCOP(totals.subtotal)} />
            <Tot label="Base gravable" value={formatCOP(totals.base_gravable)} />
            <Tot label="IVA" value={formatCOP(totals.total_iva)} />
            <Tot label="INC" value={formatCOP(totals.total_inc)} />
            <Tot label="ReteFuente" value={formatCOP(totals.total_retefuente)} />
            <Tot label="ReteIVA" value={formatCOP(totals.total_reteiva)} />
            <Tot label="ReteICA" value={formatCOP(totals.total_reteica)} />
            <Tot label="Costo total (interno)" value={formatCOP(totals.cost_total)} muted />
            <Tot label="Margen total (interno)" value={formatCOP(totals.margin_total)} muted />
            <div className="col-span-2 border-t border-border/60 pt-1 sm:col-span-3">
              <div className="flex items-center justify-between font-semibold text-primary">
                <span>Total a pagar</span><span>{formatCOP(totals.total_pagar)}</span>
              </div>
              <p className="text-xs font-medium uppercase text-primary/70">{amountToWords(totals.total_pagar)}</p>
            </div>
          </div>
        </div>

        <div className="space-y-2">
          <Label htmlFor="notes">Observaciones</Label>
          <Input id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} />
        </div>

        {bankAccounts.length > 0 && (
          <div className="rounded-lg border border-border p-4">
            <Label className="text-sm font-medium">Cuentas para pago</Label>
            <p className="mb-2 text-xs text-muted-foreground">
              Datos bancarios donde el cliente puede consignar el pago de la factura.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {bankAccounts.map((acc) => (
                <div key={acc.id} className="flex items-center gap-2 rounded-md bg-muted/40 p-2 text-xs">
                  <Badge variant="outline" className="shrink-0 capitalize text-[10px]">{acc.account_type}</Badge>
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{acc.bank_name}</p>
                    <p className="text-muted-foreground">N.° {acc.account_number}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            {editing ? "Guardar borrador" : "Guardar borrador"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Tot({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div className="flex items-center justify-between">
      <span className={muted ? "text-xs text-muted-foreground" : "text-xs"}>{label}</span>
      <span className={muted ? "text-xs text-muted-foreground" : "text-sm font-medium"}>{value}</span>
    </div>
  );
}

// ---------------- Duplicar facturas de un mes anterior ----------------
function monthRange(ym: string): [string, string] {
  const [y, m] = ym.split("-").map(Number);
  const start = `${y}-${String(m).padStart(2, "0")}-01`;
  const nextMonth = m === 12 ? 1 : m + 1;
  const nextYear = m === 12 ? y + 1 : y;
  const end = `${nextYear}-${String(nextMonth).padStart(2, "0")}-01`;
  return [start, end];
}

function prevMonthValue(): string {
  const d = new Date();
  d.setMonth(d.getMonth() - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

const MONTH_LABELS = [
  "Enero", "Febrero", "Marzo", "Abril", "Mayo", "Junio",
  "Julio", "Agosto", "Septiembre", "Octubre", "Noviembre", "Diciembre",
];

function DuplicateMonthDialog({
  open, onOpenChange, clients, onSaved,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  clients: Client[];
  onSaved: () => void;
}) {
  const [sourceMonth, setSourceMonth] = useState(prevMonthValue());
  const [targetDate, setTargetDate] = useState(new Date().toISOString().slice(0, 10));
  const [dueDate, setDueDate] = useState("");
  const [fetching, setFetching] = useState(false);
  const [sourceInvoices, setSourceInvoices] = useState<Invoice[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [editableLines, setEditableLines] = useState<Record<string, DraftLine[]>>({});
  const [generating, setGenerating] = useState(false);
  const [hasFetched, setHasFetched] = useState(false);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);

  const fetchMonth = useCallback(async (ym: string) => {
    if (!ym) return;
    setFetching(true);
    setHasFetched(true);
    const [start, end] = monthRange(ym);
    const { data: invs } = await supabase
      .from("invoices")
      .select("*")
      .gte("issue_date", start)
      .lt("issue_date", end)
      .order("issue_date", { ascending: false });
    const list = (invs ?? []) as Invoice[];
    setSourceInvoices(list);
    if (list.length > 0) {
      const { data: lines } = await supabase
        .from("invoice_lines")
        .select("*")
        .in("invoice_id", list.map((i) => i.id));
      const byInv: Record<string, DraftLine[]> = {};
      for (const inv of list) {
        byInv[inv.id] = ((lines ?? []) as InvoiceLine[])
          .filter((l) => l.invoice_id === inv.id)
          .map((l) => ({
            key: l.id,
            concept_id: l.concept_id ?? "",
            concept_name: l.concept_name,
            quantity: String(l.quantity),
            unit_price: String(l.unit_price),
            discount: String(l.discount),
            iva_rate: String(l.iva_rate),
            inc_rate: String(l.inc_rate),
            retefuente_rate: String(l.retefuente_rate),
            reteiva_rate: String(l.reteiva_rate),
            reteica_rate: String(l.reteica_rate),
            cost_value: l.cost_value,
            standard_item_code: l.standard_item_code ?? "",
            unit_code: l.unit_code ?? "",
            iva_mode: l.iva_mode ?? "general",
            aiu_pct: "0",
          }));
      }
      setEditableLines(byInv);
      setSelected(new Set(list.map((i) => i.id)));
    } else {
      setEditableLines({});
      setSelected(new Set());
    }
    setFetching(false);
  }, []);

  useEffect(() => {
    if (open && !hasFetched) {
      fetchMonth(sourceMonth);
    }
    if (!open) {
      setHasFetched(false);
      setExpandedId(null);
    }
  }, [open, sourceMonth, fetchMonth, hasFetched]);

  const toggleAll = (checked: boolean) => {
    setSelected(checked ? new Set(sourceInvoices.map((i) => i.id)) : new Set());
  };

  const toggleOne = (id: string, checked: boolean) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (checked) next.add(id);
      else next.delete(id);
      return next;
    });
  };

  const updateDupLine = (invId: string, key: string, patch: Partial<DraftLine>) => {
    setEditableLines((prev) => ({
      ...prev,
      [invId]: (prev[invId] ?? []).map((l) => (l.key === key ? { ...l, ...patch } : l)),
    }));
  };

  const computeInvTotals = (invId: string) => {
    const lines = editableLines[invId] ?? [];
    const inputs: InvoiceLineInput[] = lines.map((l) => ({
      concept_id: l.concept_id || null,
      concept_name: l.concept_name,
      quantity: Number(l.quantity) || 0,
      unit_price: Number(l.unit_price) || 0,
      discount: Number(l.discount) || 0,
      iva_rate: Number(l.iva_rate) || 0,
      inc_rate: Number(l.inc_rate) || 0,
      retefuente_rate: Number(l.retefuente_rate) || 0,
      reteiva_rate: Number(l.reteiva_rate) || 0,
      reteica_rate: Number(l.reteica_rate) || 0,
      cost_value: l.cost_value,
      iva_mode: (l.iva_mode as "general" | "aiu") ?? "general",
      aiu_pct: Number(l.aiu_pct) || 0,
    }));
    return computeInvoiceTotals(inputs, [], 0);
  };

  const monthLabel = (() => {
    const [y, m] = sourceMonth.split("-").map(Number);
    return `${MONTH_LABELS[m - 1]} ${y}`;
  })();

  const selectedInvoices = sourceInvoices.filter((i) => selected.has(i.id));
  const allSelected = sourceInvoices.length > 0 && selected.size === sourceInvoices.length;

  const handleGenerate = async () => {
    if (selectedInvoices.length === 0) {
      toast.error("Selecciona al menos una factura");
      return;
    }
    if (!targetDate) {
      toast.error("Define la fecha de emisión");
      return;
    }
    setGenerating(true);
    let created = 0;
    let failed = 0;
    for (const inv of selectedInvoices) {
      try {
        const draftLines = editableLines[inv.id] ?? [];
        const totals = computeInvTotals(inv.id);
        const { data: newInv, error } = await supabase
          .from("invoices")
          .insert({
            client_id: inv.client_id,
            contract_id: inv.contract_id,
            issue_date: targetDate,
            due_date: dueDate || null,
            payment_form: inv.payment_form,
            payment_means_id: inv.payment_means_id,
            purchase_order: inv.purchase_order,
            notes: inv.notes,
            advance_amount: inv.advance_amount,
            subtotal: totals.subtotal,
            base_gravable: totals.base_gravable,
            total_iva: totals.total_iva,
            total_inc: totals.total_inc,
            total_retefuente: totals.total_retefuente,
            total_reteiva: totals.total_reteiva,
            total_reteica: totals.total_reteica,
            total_descuentos: totals.total_descuentos,
            total_cargos: totals.total_cargos,
            total_pagar: totals.total_pagar,
            cost_total: totals.cost_total,
            margin_total: totals.margin_total,
            status: "borrador",
          })
          .select()
          .single();
        if (error || !newInv) throw error;
        const lineRows = draftLines.map((l, idx) => ({
          invoice_id: (newInv as Invoice).id,
          concept_id: l.concept_id || null,
          concept_name: l.concept_name,
          standard_item_code: l.standard_item_code || null,
          unit_code: l.unit_code || null,
          quantity: Number(l.quantity) || 0,
          unit_price: Number(l.unit_price) || 0,
          discount: Number(l.discount) || 0,
          iva_rate: Number(l.iva_rate) || 0,
          inc_rate: Number(l.inc_rate) || 0,
          retefuente_rate: Number(l.retefuente_rate) || 0,
          reteiva_rate: Number(l.reteiva_rate) || 0,
          reteica_rate: Number(l.reteica_rate) || 0,
          line_extension: totals.lineExtensions[idx] ?? 0,
          line_tax: totals.lineTaxes[idx] ?? 0,
          cost_value: l.cost_value,
          margin: totals.lineMargins[idx] ?? 0,
          iva_mode: l.iva_mode ?? "general",
          aiu_base: totals.lineIvaBases[idx] ?? 0,
        }));
        if (lineRows.length > 0) await supabase.from("invoice_lines").insert(lineRows);
        created++;
      } catch {
        failed++;
      }
    }
    setGenerating(false);
    if (created > 0) {
      toast.success(`${created} factura(s) duplicada(s) como borrador`, {
        description: failed > 0 ? `${failed} no se pudieron duplicar.` : "Edita cada borrador antes de emitir.",
      });
    } else {
      toast.error("No se pudieron duplicar las facturas");
    }
    if (created > 0) {
      onSaved();
      onOpenChange(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Copy className="h-5 w-5" /> Duplicar facturas de un mes anterior
          </DialogTitle>
          <DialogDescription>
            Copia las facturas de un mes con los mismos valores y conceptos para una nueva fecha. Puedes
            deseleccionar facturas y editar los conceptos antes de generar.
          </DialogDescription>
        </DialogHeader>

        {/* Filtros */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="space-y-2">
            <Label>Mes origen</Label>
            <div className="flex gap-2">
              <Input
                type="month"
                value={sourceMonth}
                onChange={(e) => {
                  setSourceMonth(e.target.value);
                  setHasFetched(false);
                }}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fetchMonth(sourceMonth)}
                disabled={fetching}
              >
                {fetching ? <Loader2 className="h-4 w-4 animate-spin" /> : <CalendarDays className="h-4 w-4" />}
              </Button>
            </div>
          </div>
          <div className="space-y-2">
            <Label>Fecha emisión (nuevas)</Label>
            <Input type="date" value={targetDate} onChange={(e) => setTargetDate(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label>Vencimiento (opcional)</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>

        {/* Listado de facturas del mes */}
        {fetching ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : sourceInvoices.length === 0 ? (
          <div className="py-10 text-center">
            <p className="text-sm text-muted-foreground">
              No hay facturas en {monthLabel}.
            </p>
          </div>
        ) : (
          <div className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm">
                {monthLabel} — {sourceInvoices.length} factura(s)
              </Label>
              <div className="flex items-center gap-2">
                <Checkbox
                  checked={allSelected}
                  onCheckedChange={(v) => toggleAll(!!v)}
                />
                <span className="text-xs text-muted-foreground">
                  {allSelected ? "Quitar todas" : "Seleccionar todas"}
                </span>
              </div>
            </div>

            <div className="max-h-[40vh] space-y-1 overflow-y-auto">
              {sourceInvoices.map((inv) => {
                const client = clientsMap.get(inv.client_id ?? "");
                const isSel = selected.has(inv.id);
                const isExp = expandedId === inv.id;
                const totals = isSel ? computeInvTotals(inv.id) : null;
                const lines = editableLines[inv.id] ?? [];
                return (
                  <div key={inv.id} className="rounded-md border border-border/60">
                    <div className="flex items-center gap-2 p-2">
                      <Checkbox
                        checked={isSel}
                        onCheckedChange={(v) => toggleOne(inv.id, !!v)}
                      />
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium">{client?.name ?? "Sin cliente"}</span>
                          <Badge variant="outline" className="text-[10px]">{inv.number ?? "Borrador"}</Badge>
                          <span className="text-xs text-muted-foreground">{inv.issue_date}</span>
                        </div>
                      </div>
                      <span className="text-xs text-muted-foreground">{lines.length} línea(s)</span>
                      <span className="text-sm font-medium">
                        {formatCOP(totals?.total_pagar ?? inv.total_pagar)}
                      </span>
                      {isSel && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-7 w-7"
                          onClick={() => setExpandedId(isExp ? null : inv.id)}
                        >
                          {isExp ? <ChevronDown className="h-4 w-4" /> : <ChevronRight className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>

                    {/* Edición de líneas */}
                    {isSel && isExp && (
                      <div className="space-y-2 border-t border-border/60 bg-muted/30 p-2">
                        {lines.map((l) => (
                          <div key={l.key} className="flex flex-wrap items-end gap-2">
                            <div className="min-w-[180px] flex-1 space-y-1">
                              <Label className="text-[10px] text-muted-foreground">Concepto</Label>
                              <Input
                                className="h-8 text-sm"
                                value={l.concept_name}
                                onChange={(e) => updateDupLine(inv.id, l.key, { concept_name: e.target.value })}
                              />
                            </div>
                            <div className="w-20 space-y-1">
                              <Label className="text-[10px] text-muted-foreground">Cantidad</Label>
                              <Input
                                type="number"
                                className="h-8 text-sm"
                                value={l.quantity}
                                onChange={(e) => updateDupLine(inv.id, l.key, { quantity: e.target.value })}
                              />
                            </div>
                            <div className="w-28 space-y-1">
                              <Label className="text-[10px] text-muted-foreground">Vr. unitario</Label>
                              <Input
                                type="number"
                                className="h-8 text-sm"
                                value={l.unit_price}
                                onChange={(e) => updateDupLine(inv.id, l.key, { unit_price: e.target.value })}
                              />
                            </div>
                            <span className="text-xs text-muted-foreground">IVA {l.iva_rate}%</span>
                          </div>
                        ))}
                        {totals && (
                          <div className="flex items-center justify-between rounded-md bg-primary/5 px-3 py-1.5 text-sm">
                            <span className="font-medium text-primary">Total nuevo</span>
                            <span className="font-semibold text-primary">{formatCOP(totals.total_pagar)}</span>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <DialogFooter className="flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <span className="text-sm text-muted-foreground">
            {selectedInvoices.length} seleccionada(s) · fecha {targetDate}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button onClick={handleGenerate} disabled={generating || selectedInvoices.length === 0}>
              {generating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
              {generating ? "Generando…" : `Generar ${selectedInvoices.length} factura(s)`}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export default Invoices;
