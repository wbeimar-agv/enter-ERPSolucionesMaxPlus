import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { copyToClipboard } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { QuoteFormDialog } from "@/components/clients/quote-form-dialog";
import { SignContractDialog } from "@/components/clients/sign-contract-dialog";
import { generateQuotePdf, buildQuotePdfWithAnnexes, buildContractPdf, runPdfAction } from "@/lib/pdf";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  ArrowLeft,
  Eye,
  Loader2,
  Download,
  Copy,
  Pencil,
  FileCheck2,
  Mail,
  CheckCircle2,
  PenLine,
  Trash2,
} from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_QUOTES,
  CONTRACT_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  type Client,
  type ClientContract,
  type CompanyBankAccount,
  type ContractAddonOption,
  type ContractType,
  type Quote,
  type QuoteService,
  type ServiceType,
} from "@/lib/types";

const STATUS_BADGE: Record<string, "success" | "warning" | "secondary" | "destructive"> = {
  borrador: "secondary",
  enviada: "warning",
  aprobada: "success",
  rechazada: "destructive",
  convertida: "success",
};

const QuoteDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [services, setServices] = useState<QuoteService[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [addonOptions, setAddonOptions] = useState<ContractAddonOption[]>([]);
  const [addonIds, setAddonIds] = useState<string[]>([]);
  const [contract, setContract] = useState<ClientContract | null>(null);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [bankAccounts, setBankAccounts] = useState<CompanyBankAccount[]>([]);
  const [editOpen, setEditOpen] = useState(false);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingContract, setGeneratingContract] = useState(false);
  const [contractTypeDialogOpen, setContractTypeDialogOpen] = useState(false);
  const [selectedContractTypeId, setSelectedContractTypeId] = useState("");
  const [sendingEmail, setSendingEmail] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const canManage = profile ? CAN_MANAGE_QUOTES.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const serviceTypesMap = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);
  const addons = useMemo(
    () =>
      addonOptions
        .filter((a) => addonIds.includes(a.id))
        .map((a) => ({ name: a.name, photo_url: a.photo_url })),
    [addonOptions, addonIds]
  );

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const { data: quoteData, error: quoteError } = await supabase
      .from("quotes")
      .select("*")
      .eq("id", id)
      .maybeSingle();

    if (quoteError || !quoteData) {
      toast.error("No se pudo cargar la cotización", { description: quoteError?.message });
      setLoading(false);
      return;
    }
    setQuote(quoteData);

    const [clientRes, servicesRes, typesRes, addonOptionsRes, addonLinksRes, bankRes] = await Promise.all([
      supabase.from("clients").select("*").eq("id", quoteData.client_id).maybeSingle(),
      supabase.from("quote_services").select("*").eq("quote_id", quoteData.id),
      supabase.from("service_types").select("*"),
      supabase.from("contract_addon_options").select("*"),
      supabase.from("quote_addons").select("addon_id").eq("quote_id", quoteData.id),
      supabase.from("company_bank_accounts").select("*").order("created_at"),
    ]);
    setClient(clientRes.data ?? null);
    setServices(servicesRes.data ?? []);
    setServiceTypes(typesRes.data ?? []);
    setAddonOptions(addonOptionsRes.data ?? []);
    setAddonIds((addonLinksRes.data ?? []).map((r) => r.addon_id));
    setBankAccounts((bankRes.data ?? []) as CompanyBankAccount[]);

    if (quoteData.contract_id) {
      const { data: contractData } = await supabase
        .from("client_contracts")
        .select("*")
        .eq("id", quoteData.contract_id)
        .maybeSingle();
      setContract(contractData ?? null);
    } else {
      setContract(null);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    supabase
      .from("contract_types")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to", "cliente")
      .order("name")
      .then(({ data }) => setContractTypes(data ?? []));
  }, []);

  const handleCopyLink = async () => {
    if (!quote) return;
    const url = `${window.location.origin}/cotizacion/${quote.public_token}`;
    const ok = await copyToClipboard(url);
    if (ok) toast.success("Enlace copiado", { description: url });
    else toast.error("No se pudo copiar el enlace", { description: url });
  };

  const handleDelete = async () => {
    if (!quote) return;
    setDeleting(true);
    const { error } = await supabase.from("quotes").delete().eq("id", quote.id);
    setDeleting(false);
    setDeleteConfirmOpen(false);
    if (error) {
      toast.error("No se pudo eliminar la cotización", { description: error.message });
      return;
    }
    toast.success("Cotización eliminada");
    navigate("/cotizaciones");
  };

  const handleDownloadPdf = async (preview = false) => {
    if (!quote || !client) return;
    setGeneratingPdf(true);
    try {
      const pdfServiceLines = services.map((s) => ({
        serviceTypeName: serviceTypesMap.get(s.service_type_id) ?? "—",
        staffCount: s.staff_count,
        unitRate: s.unit_rate,
        shiftStartTime: s.flexible_schedule ? null : s.shift_start_time,
        shiftEndTime: s.flexible_schedule ? null : s.shift_end_time,
        daysOfWeek: s.days_of_week,
        flexibleSchedule: s.flexible_schedule,
      }));
      await runPdfAction(() => generateQuotePdf(quote, client, pdfServiceLines, addons, companyProfile, bankAccounts), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleGenerateContract = async (contractTypeId: string) => {
    if (!quote || !client || !contractTypeId) return;
    setGeneratingContract(true);
    try {
      const { data: newContract, error: contractError } = await supabase
        .from("client_contracts")
        .insert({
          client_id: client.id,
          contract_type_id: contractTypeId,
          start_date: quote.issue_date,
          end_date: quote.valid_until,
          staff_count: quote.staff_count,
          monthly_rate: quote.monthly_rate,
          billing_terms: quote.billing_terms,
          custom_clause_text: quote.custom_clause_text,
          notes: quote.notes,
        })
        .select()
        .single();

      if (contractError || !newContract) {
        toast.error("No se pudo generar el contrato", { description: contractError?.message });
        return;
      }

      if (services.length > 0) {
        await supabase.from("client_contract_services").insert(
          services.map((s) => ({
            contract_id: newContract.id,
            service_type_id: s.service_type_id,
            staff_count: s.staff_count,
            unit_rate: s.unit_rate,
            shift_start_time: s.flexible_schedule ? null : s.shift_start_time,
            shift_end_time: s.flexible_schedule ? null : s.shift_end_time,
            days_of_week: s.days_of_week,
            flexible_schedule: s.flexible_schedule,
          }))
        );
      }
      if (addonIds.length > 0) {
        await supabase
          .from("contract_addons")
          .insert(addonIds.map((addon_id) => ({ contract_id: newContract.id, addon_id })));
      }

      await supabase
        .from("quotes")
        .update({ status: "convertida", contract_id: newContract.id })
        .eq("id", quote.id);

      toast.success("Contrato generado a partir de la cotización");
      setContractTypeDialogOpen(false);
      setSelectedContractTypeId("");
      load();
    } finally {
      setGeneratingContract(false);
    }
  };

  const handleSendEmail = async () => {
    if (!quote || !client || !contract) return;
    setSendingEmail(true);
    try {
      const pdfServiceLines = services.map((s) => ({
        serviceTypeName: serviceTypesMap.get(s.service_type_id) ?? "—",
        staffCount: s.staff_count,
        unitRate: s.unit_rate,
        shiftStartTime: s.flexible_schedule ? null : s.shift_start_time,
        shiftEndTime: s.flexible_schedule ? null : s.shift_end_time,
        daysOfWeek: s.days_of_week,
        flexibleSchedule: s.flexible_schedule,
      }));
      const [quotePdf, contractPdf] = await Promise.all([
        buildQuotePdfWithAnnexes(quote, client, pdfServiceLines, addons, companyProfile, bankAccounts),
        buildContractPdf(contract, client, addons, companyProfile, pdfServiceLines, bankAccounts),
      ]);
      const quoteBase64 = quotePdf.output("datauristring").split(",")[1];
      const contractBase64 = contractPdf.output("datauristring").split(",")[1];

      const { data: sessionData } = await supabase.auth.getSession();
      const { data, error } = await supabase.functions.invoke("send-contract-copy-email", {
        body: {
          contract_id: contract.id,
          quote_pdf_base64: quoteBase64,
          contract_pdf_base64: contractBase64,
        },
        headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
      });
      if (error || (data as { error?: string })?.error) {
        toast.error("No se pudo enviar el correo", {
          description: (data as { error?: string })?.error ?? error?.message,
        });
        return;
      }
      toast.success("Copia enviada al correo del cliente");
    } finally {
      setSendingEmail(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!quote || !client) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">No se encontró la cotización solicitada.</div>
    );
  }

  const isSigned = !!contract?.company_rep_signature_data || !!contract?.counterpart_signature_data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/cotizaciones")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a cotizaciones
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleCopyLink} disabled={quote.link_disabled}>
            <Copy className="h-4 w-4" />
            {quote.link_disabled ? "Enlace ya firmado" : "Copiar enlace de firma"}
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf()} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Descargar PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(true)} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
          {canManage && quote.status !== "convertida" && (
            <Button size="sm" variant="outline" onClick={() => setEditOpen(true)}>
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
          )}
          {canManage && quote.approved_at && !quote.contract_id && (
            <Button
              size="sm"
              onClick={() => {
                setSelectedContractTypeId("");
                setContractTypeDialogOpen(true);
              }}
              disabled={generatingContract}
            >
              {generatingContract ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileCheck2 className="h-4 w-4" />}
              Generar contrato
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteConfirmOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Eliminar
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            {client.photo_url ? (
              <img
                src={client.photo_url}
                alt={client.name}
                className="h-16 w-16 rounded-full border-2 border-border object-cover shadow-sm"
              />
            ) : (
              <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-border bg-muted text-xl font-semibold text-muted-foreground">
                {client.name.charAt(0).toUpperCase()}
              </div>
            )}
            <div>
              <CardTitle className="font-display text-2xl">{quote.quote_number || "Sin número"}</CardTitle>
              <CardDescription>{client.name}</CardDescription>
            </div>
          </div>
          <Badge variant={STATUS_BADGE[quote.status] ?? "secondary"} className="w-fit">
            {QUOTE_STATUS_LABELS[quote.status] ?? quote.status}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="text-sm text-muted-foreground">Emisión: {quote.issue_date}</div>
          <div className="text-sm text-muted-foreground">Válida hasta: {quote.valid_until ?? "—"}</div>
          <div className="text-sm text-muted-foreground">
            Personal cotizado: {quote.staff_count ?? "—"}
          </div>
          <div className="text-sm text-muted-foreground">
            Tarifa mensual: {quote.monthly_rate != null ? `$ ${quote.monthly_rate.toLocaleString("es-CO")}` : "—"}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Servicios cotizados</CardTitle>
        </CardHeader>
        <CardContent>
          {services.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">Sin servicios registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tipo de servicio</TableHead>
                  <TableHead>Cantidad</TableHead>
                  <TableHead>Horario</TableHead>
                  <TableHead>Tarifa unitaria</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {services.map((s) => (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{serviceTypesMap.get(s.service_type_id) ?? "—"}</TableCell>
                    <TableCell>{s.staff_count}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {s.flexible_schedule
                        ? "Horario flexible"
                        : s.shift_start_time && s.shift_end_time
                        ? `${s.shift_start_time.slice(0, 5)} - ${s.shift_end_time.slice(0, 5)}`
                        : "—"}
                    </TableCell>
                    <TableCell>$ {s.unit_rate.toLocaleString("es-CO")}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Aceptación del cliente</CardTitle>
          <CardDescription>Firma y foto tomadas desde el enlace público de la cotización.</CardDescription>
        </CardHeader>
        <CardContent>
          {quote.client_signature_data ? (
            <div className="flex flex-wrap items-start gap-6">
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Firma</p>
                <img
                  src={quote.client_signature_data}
                  alt="Firma del cliente"
                  className="h-24 rounded-md border border-border bg-white object-contain p-2"
                />
                <p className="mt-1 text-xs text-muted-foreground">
                  {quote.client_signed_by_name} ·{" "}
                  {quote.client_signed_at ? new Date(quote.client_signed_at).toLocaleString("es-CO") : ""}
                </p>
              </div>
              {quote.client_photo_url && (
                <div>
                  <p className="mb-1 text-xs text-muted-foreground">Foto</p>
                  <img
                    src={quote.client_photo_url}
                    alt="Foto del cliente"
                    className="h-24 rounded-md border border-border object-cover"
                  />
                </div>
              )}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              El cliente aún no ha firmado. Comparte el enlace público para que acepte la cotización.
            </p>
          )}
          {quote.client_signature_data && (
            <p className="mt-3 text-xs text-muted-foreground">
              {quote.link_disabled
                ? "El enlace de firma quedó desactivado tras la aceptación. Si editas los servicios, valores agregados o condiciones, se reactivará automáticamente para que el cliente vuelva a firmar."
                : "El enlace sigue activo."}
            </p>
          )}
        </CardContent>
      </Card>

      {contract && (
        <Card>
          <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Contrato generado</CardTitle>
              <CardDescription>{contract.contract_number || "Sin número"}</CardDescription>
            </div>
            <Badge variant={contract.status === "vigente" ? "success" : "secondary"}>
              {CONTRACT_STATUS_LABELS[contract.status]}
            </Badge>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center gap-2">
              <Button size="sm" variant="outline" onClick={() => setSignDialogOpen(true)}>
                <PenLine className="h-4 w-4" />
                {isSigned ? "Ver / actualizar firmas" : "Firmar contrato"}
              </Button>
              {isSigned && (
                <Button size="sm" onClick={handleSendEmail} disabled={sendingEmail}>
                  {sendingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  Enviar copia al cliente por correo
                </Button>
              )}
              {isSigned && (
                <Badge variant="success">
                  <CheckCircle2 className="mr-1 h-3 w-3" />
                  Firmado
                </Badge>
              )}
            </div>
            {contract.counterpart_photo_url && (
              <div>
                <p className="mb-1 text-xs text-muted-foreground">Foto tomada al firmar el contrato</p>
                <img
                  src={contract.counterpart_photo_url}
                  alt="Foto de la contraparte"
                  className="h-24 rounded-md border border-border object-cover"
                />
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <QuoteFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        clients={client ? [client] : []}
        quote={quote}
        onSaved={load}
      />

      <SignContractDialog
        open={signDialogOpen}
        onOpenChange={setSignDialogOpen}
        table="client_contracts"
        contractId={contract?.id ?? null}
        counterpartLabel="Cliente"
        defaultCounterpartName={client.contact_name ?? ""}
        onSigned={load}
      />

      <Dialog open={contractTypeDialogOpen} onOpenChange={setContractTypeDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generar contrato</DialogTitle>
            <DialogDescription>
              Selecciona el tipo de contrato para crearlo a partir de esta cotización.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>
              Tipo de contrato <span className="text-destructive">*</span>
            </Label>
            <Select value={selectedContractTypeId} onValueChange={setSelectedContractTypeId}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona el tipo de contrato" />
              </SelectTrigger>
              <SelectContent>
                {contractTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {contractTypes.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay tipos de contrato de cliente activos. Regístralos en Tablas maestras.
              </p>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setContractTypeDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="button"
              disabled={!selectedContractTypeId || generatingContract}
              onClick={() => handleGenerateContract(selectedContractTypeId)}
            >
              {generatingContract && <Loader2 className="h-4 w-4 animate-spin" />}
              Generar contrato
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cotización?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default QuoteDetail;
