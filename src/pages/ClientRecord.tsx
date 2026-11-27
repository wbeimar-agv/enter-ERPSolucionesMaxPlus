import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { can, roleAllows } from "@/lib/access";
import { generateDeliveryActPdf, buildContractPdf, previewDoc, generateSiteQrPdf, generateAllSiteQrsPdf, type PdfAddon, type SiteQrPdfInput } from "@/lib/pdf";
import { DeliveryActFormDialog } from "@/components/clients/delivery-act-form-dialog";
import { AnnexFormDialog } from "@/components/contracts/annex-form-dialog";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ArrowLeft, Loader2, Mail, Phone, Building2, MapPin, Plus, Pencil, Download, RefreshCw, Trash2, Eye, QrCode, Printer, ExternalLink, Copy } from "lucide-react";
import {
  CAN_MANAGE_CLIENTS,
  CAN_MANAGE_ATTENDANCE_CHECKPOINTS,
  CONTRACT_STATUS_LABELS,
  DELIVERY_ACT_KIND_LABELS,
  DELIVERY_ACT_STATUS_LABELS,
  DELIVERY_MODE_LABELS,
  QUOTE_STATUS_LABELS,
  type Client,
  type ClientContract,
  type CompanyBankAccount,
  type ClientContractService,
  type ClientDeliveryAct,
  type ClientDeliveryActItem,
  type ClientSite,
  type ContractAddonOption,
  type ContractAnnex,
  type Quote,
  type ServiceType,
} from "@/lib/types";
import { SiteFormDialog } from "@/components/clients/site-form-dialog";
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
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

const STATUS_BADGE: Record<string, "success" | "warning" | "secondary" | "destructive"> = {
  borrador: "secondary",
  enviada: "warning",
  aprobada: "success",
  rechazada: "destructive",
  convertida: "success",
};

const ACT_STATUS_BADGE: Record<string, "success" | "warning" | "secondary" | "destructive"> = {
  borrador: "secondary",
  entregado: "success",
  devuelto: "warning",
  anulado: "destructive",
};

const ClientRecord = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const isSpecial = useSpecialMode();
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<Client | null>(null);
  const [sites, setSites] = useState<ClientSite[]>([]);
  const [checkpoints, setCheckpoints] = useState<{ id: string; name: string; site_id: string | null; signed_token: string | null; client_sites: { name: string; address: string | null } | null }[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [annexes, setAnnexes] = useState<ContractAnnex[]>([]);
  const [annexFormOpen, setAnnexFormOpen] = useState(false);
  const [annexTargetContract, setAnnexTargetContract] = useState<ClientContract | null>(null);
  const [editingAnnex, setEditingAnnex] = useState<ContractAnnex | null>(null);
  const [contractServices, setContractServices] = useState<ClientContractService[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [actas, setActas] = useState<ClientDeliveryAct[]>([]);
  const [actItems, setActItems] = useState<ClientDeliveryActItem[]>([]);
  const [formOpen, setFormOpen] = useState(false);
  const [editingAct, setEditingAct] = useState<ClientDeliveryAct | null>(null);
  const [formMode, setFormMode] = useState<"entrega" | "devolucion">("entrega");
  const [formParent, setFormParent] = useState<{ id: string; actNumber: string | null } | null>(null);
  const [formContractId, setFormContractId] = useState<string | null>(null);
  const [pdfBusy, setPdfBusy] = useState<string | null>(null);
  const [contractPdfBusy, setContractPdfBusy] = useState<string | null>(null);
  const [siteFormOpen, setSiteFormOpen] = useState(false);
  const [editingSite, setEditingSite] = useState<ClientSite | null>(null);
  const [deleteSiteTarget, setDeleteSiteTarget] = useState<ClientSite | null>(null);
  const [qrBusy, setQrBusy] = useState<string | null>(null);
  const [portalBusy, setPortalBusy] = useState(false);
  const [portalUrl, setPortalUrl] = useState<string | null>(null);

  const canCreate = !!profile && roleAllows(profile, CAN_MANAGE_CLIENTS) && can(profile, "negocios", "clientes", "create");
  const canEdit = !!profile && roleAllows(profile, CAN_MANAGE_CLIENTS) && can(profile, "negocios", "clientes", "update");
  const canManageCheckpoints = !!profile && roleAllows(profile, CAN_MANAGE_ATTENDANCE_CHECKPOINTS);

  const serviceTypesMap = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);
  const contractServicesByContract = useMemo(() => {
    const map = new Map<string, ClientContractService[]>();
    for (const row of contractServices) {
      const list = map.get(row.contract_id) ?? [];
      list.push(row);
      map.set(row.contract_id, list);
    }
    return map;
  }, [contractServices]);
  const actNumberById = useMemo(() => new Map(actas.map((a) => [a.id, a.act_number])), [actas]);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const [clientRes, sitesRes, quotesRes, contractsRes, serviceTypesRes, actasRes, checkpointsRes] = await Promise.all([
      supabase.from("clients").select("*").eq("id", id).maybeSingle(),
      supabase.from("client_sites").select("*").eq("client_id", id).order("name"),
      supabase.from("quotes").select("*").eq("client_id", id).order("created_at", { ascending: false }),
      supabase.from("client_contracts").select("*").eq("client_id", id).order("start_date", { ascending: false }),
      supabase.from("service_types").select("*"),
      supabase.from("client_delivery_acts").select("*").eq("client_id", id).order("created_at", { ascending: false }),
      supabase.from("attendance_checkpoints").select("id, name, site_id, signed_token, client_sites(name, address)").eq("client_id", id).eq("status", "activo").order("name"),
    ]);
    if (clientRes.error || !clientRes.data) {
      toast.error("No se pudo cargar el cliente", { description: clientRes.error?.message });
    } else {
      setClient(clientRes.data);
    }
    setSites(sitesRes.data ?? []);
    setCheckpoints((checkpointsRes.data ?? []) as unknown as typeof checkpoints);
    setQuotes(quotesRes.data ?? []);
    setContracts(contractsRes.data ?? []);
    setServiceTypes(serviceTypesRes.data ?? []);
    setActas((actasRes.data ?? []) as ClientDeliveryAct[]);

    const contractIds = (contractsRes.data ?? []).map((c) => c.id);
    if (contractIds.length > 0) {
      const { data: servicesData } = await supabase
        .from("client_contract_services")
        .select("*")
        .in("contract_id", contractIds);
      setContractServices(servicesData ?? []);

      // Cargar anexos de los contratos del cliente
      const { data: annexData } = await supabase
        .from("contract_annexes")
        .select("*")
        .in("client_contract_id", contractIds)
        .order("annex_date", { ascending: false });
      setAnnexes((annexData as ContractAnnex[] | null) ?? []);
    } else {
      setContractServices([]);
      setAnnexes([]);
    }

    const actIds = (actasRes.data ?? []).map((a) => (a as ClientDeliveryAct).id);
    if (actIds.length > 0) {
      const { data: itemsData } = await supabase
        .from("client_delivery_act_items")
        .select("*")
        .in("act_id", actIds)
        .order("created_at");
      setActItems((itemsData ?? []) as ClientDeliveryActItem[]);
    } else {
      setActItems([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleDeleteSite = async () => {
    if (!deleteSiteTarget) return;
    const { error } = await supabase.from("client_sites").delete().eq("id", deleteSiteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar la sede", { description: error.message });
    } else {
      toast.success("Sede eliminada");
      load();
    }
    setDeleteSiteTarget(null);
  };

  const ensureSiteToken = async (site: ClientSite): Promise<string> => {
    const { data: existing } = await supabase
      .from("attendance_checkpoints")
      .select("id, token_version")
      .eq("site_id", site.id)
      .eq("status", "activo")
      .maybeSingle();
    const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
    if (existing) {
      await supabase
        .from("attendance_checkpoints")
        .update({
          signed_token: token,
          qr_token: token,
          token_version: (existing.token_version ?? 1) + 1,
          token_generated_at: new Date().toISOString(),
          name: site.name,
          client_id: client!.id,
        })
        .eq("id", existing.id);
    } else {
      await supabase.from("attendance_checkpoints").insert({
        client_id: client!.id,
        site_id: site.id,
        name: site.name,
        qr_token: token,
        signed_token: token,
        token_version: 1,
        token_generated_at: new Date().toISOString(),
        status: "activo",
      });
    }
    return token;
  };

  const handleGenerateSiteQr = async (site: ClientSite) => {
    if (!client) return;
    setQrBusy(site.id);
    try {
      const token = await ensureSiteToken(site);
      await generateSiteQrPdf({
        siteName: site.name,
        siteAddress: site.address,
        clientName: client.name,
        signedToken: token,
        domain: window.location.origin,
        company: companyProfile,
      });
      toast.success("QR de sede generado");
    } catch (err) {
      toast.error("No se pudo generar el QR", { description: String(err) });
    } finally {
      setQrBusy(null);
    }
  };

  const handleGenerateAllSiteQrs = async () => {
    if (!client || sites.length === 0) return;
    setQrBusy("all");
    try {
      const inputs: SiteQrPdfInput[] = [];
      for (const site of sites) {
        const token = await ensureSiteToken(site);
        inputs.push({
          siteName: site.name,
          siteAddress: site.address,
          clientName: client.name,
          signedToken: token,
          domain: window.location.origin,
          company: companyProfile,
        });
      }
      await generateAllSiteQrsPdf(inputs);
      toast.success(`Se generaron ${inputs.length} QR`);
    } catch (err) {
      toast.error("No se pudieron generar los QR", { description: String(err) });
    } finally {
      setQrBusy(null);
    }
  };

  const handleDownloadCheckpointsPdf = async () => {
    if (!client) return;
    setQrBusy("all");
    try {
      const inputs: SiteQrPdfInput[] = [];
      for (const cp of checkpoints) {
        let token = cp.signed_token;
        const site = cp.site_id ? sites.find((s) => s.id === cp.site_id) ?? null : null;
        if (!token && site) {
          token = await ensureSiteToken(site);
        }
        if (!token) continue;
        inputs.push({
          siteName: cp.name,
          siteAddress: site?.address ?? null,
          clientName: client.name,
          signedToken: token,
          domain: window.location.origin,
          company: companyProfile,
        });
      }
      if (inputs.length === 0) {
        toast.error("No hay puntos de marcación para descargar");
        return;
      }
      await generateAllSiteQrsPdf(inputs);
      toast.success("PDF de puntos de marcación descargado");
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: String(err) });
    } finally {
      setQrBusy(null);
    }
  };

  const handlePortalLink = async () => {
    if (!client) return;
    setPortalBusy(true);
    try {
      const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
      const { error } = await supabase
        .from("clients")
        .update({ portal_token: token, portal_token_generated_at: new Date().toISOString() })
        .eq("id", client.id);
      if (error) throw error;
      const url = `${window.location.origin}/portal/${token}`;
      setPortalUrl(url);
      toast.success("Enlace del portal generado");
    } catch (err) {
      toast.error("No se pudo generar el enlace", { description: String(err) });
    } finally {
      setPortalBusy(false);
    }
  };

  const openNewActa = () => {
    setEditingAct(null);
    setFormMode("entrega");
    setFormParent(null);
    setFormContractId(null);
    setFormOpen(true);
  };

  const openEditActa = (act: ClientDeliveryAct) => {
    setEditingAct(act);
    setFormMode(act.kind);
    setFormParent(act.parent_acta_id ? { id: act.parent_acta_id, actNumber: actNumberById.get(act.parent_acta_id) ?? null } : null);
    setFormContractId(act.contract_id ?? null);
    setFormOpen(true);
  };

  const openDevolucion = (act: ClientDeliveryAct) => {
    setEditingAct(null);
    setFormMode("devolucion");
    setFormParent({ id: act.id, actNumber: act.act_number });
    setFormContractId(act.contract_id ?? null);
    setFormOpen(true);
  };

  const buildActPdfContext = async (act: ClientDeliveryAct) => {
    const contract = contracts.find((c) => c.id === act.contract_id) ?? null;
    let addonNames: string[] = [];
    if (act.contract_id) {
      const { data: links } = await supabase.from("contract_addons").select("addon_id").eq("contract_id", act.contract_id);
      const addonIds = (links ?? []).map((l) => l.addon_id);
      if (addonIds.length) {
        const { data: addons } = await supabase.from("contract_addon_options").select("*").in("id", addonIds);
        addonNames = ((addons ?? []) as ContractAddonOption[]).map((a) => a.name);
      }
    }
    const items = actItems
      .filter((it) => it.act_id === act.id)
      .map((it) => ({
        description: it.description ?? "",
        quantity: Number(it.quantity ?? 1),
        condition: it.condition,
        photoUrl: it.photo_url ?? null,
      }));
    return { act, client: client!, contract, addonNames, items, company: companyProfile };
  };

  const regeneratePdf = async (act: ClientDeliveryAct) => {
    if (!client) return;
    setPdfBusy(act.id);
    try {
      const ctx = await buildActPdfContext(act);
      const doc = await generateDeliveryActPdf({ ...ctx, parentActNumber: act.parent_acta_id ? actNumberById.get(act.parent_acta_id) ?? null : null });
      const blob = doc.output("blob");
      const path = `acta-${act.id}.pdf`;
      const { error: upErr } = await supabase.storage.from("delivery-acts").upload(path, blob, { upsert: true, contentType: "application/pdf" });
      if (upErr) {
        toast.error("No se pudo subir el PDF", { description: upErr.message });
      } else {
        const pdfUrl = supabase.storage.from("delivery-acts").getPublicUrl(path).data.publicUrl;
        await supabase.from("client_delivery_acts").update({ pdf_url: pdfUrl, updated_at: new Date().toISOString() }).eq("id", act.id);
        toast.success("PDF generado");
        await load();
      }
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: String(err) });
    }
    setPdfBusy(null);
  };

  const downloadPdf = async (act: ClientDeliveryAct) => {
    if (!act.pdf_url) {
      await regeneratePdf(act);
      return;
    }
    try {
      const res = await fetch(act.pdf_url);
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${act.act_number || "acta"}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      window.open(act.pdf_url, "_blank");
    }
  };

  const previewPdf = async (act: ClientDeliveryAct) => {
    if (act.pdf_url) {
      window.open(act.pdf_url, "_blank", "noopener,noreferrer");
      return;
    }
    if (!client) return;
    setPdfBusy(act.id);
    try {
      const ctx = await buildActPdfContext(act);
      const doc = await generateDeliveryActPdf({ ...ctx, parentActNumber: act.parent_acta_id ? actNumberById.get(act.parent_acta_id) ?? null : null });
      previewDoc(doc);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: String(err) });
    } finally {
      setPdfBusy(null);
    }
  };

  const downloadContractPdf = async (c: ClientContract, preview = false) => {
    if (!client) return;
    setContractPdfBusy(c.id);
    try {
      const { data: links } = await supabase.from("contract_addons").select("addon_id").eq("contract_id", c.id);
      const addonIds = (links ?? []).map((l) => (l as { addon_id: string }).addon_id);
      let addons: PdfAddon[] = [];
      if (addonIds.length > 0) {
        const { data: opts } = await supabase.from("contract_addon_options").select("*").in("id", addonIds);
        addons = (opts ?? []) as unknown as PdfAddon[];
      }
      const { data: bankData } = await supabase.from("company_bank_accounts").select("*").eq("status", "activo");
      const bankAccounts = (bankData ?? []) as CompanyBankAccount[];
      const services = contractServicesByContract.get(c.id) ?? [];
      const serviceLines = services.map((s) => ({
        serviceTypeName: serviceTypesMap.get(s.service_type_id) ?? "—",
        staffCount: Number(s.staff_count ?? 0),
        unitRate: Number(s.unit_rate ?? 0),
        shiftStartTime: s.shift_start_time,
        shiftEndTime: s.shift_end_time,
        daysOfWeek: s.days_of_week ?? [],
      }));
      const doc = await buildContractPdf(c, client, addons, companyProfile, serviceLines, bankAccounts);
      if (preview) previewDoc(doc);
      else doc.save(`contrato-${client.name.replace(/\s+/g, "_")}-${c.contract_number || c.id}.pdf`);
    } catch (err) {
      toast.error("No se pudo generar el PDF del contrato", { description: String(err) });
    } finally {
      setContractPdfBusy(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!client) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">
        No se encontró el cliente solicitado.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/clientes")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a clientes
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="font-display text-2xl">{client.name}</CardTitle>
            <p className="text-sm text-muted-foreground">Hoja de vida del cliente</p>
          </div>
          <div className="flex items-center gap-2">
            {canManageCheckpoints && checkpoints.length > 0 && (
              <Button size="sm" variant="outline" onClick={handleDownloadCheckpointsPdf} disabled={qrBusy === "all"}>
                {qrBusy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                Descargar PDF
              </Button>
            )}
            {canEdit && (
              <Button size="sm" variant="outline" onClick={handlePortalLink} disabled={portalBusy}>
                {portalBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <ExternalLink className="h-4 w-4" />}
                Enlace del portal
              </Button>
            )}
            <Badge variant={client.status === "activo" ? "success" : "secondary"} className="w-fit">
              {client.status === "activo" ? "Activo" : "Inactivo"}
            </Badge>
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Building2 className="h-4 w-4" /> NIT: {client.nit || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> {client.contact_mobile || client.contact_phone || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mail className="h-4 w-4" /> {client.contact_email || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" /> {client.address || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground sm:col-span-2 lg:col-span-4">
            <MapPin className="h-4 w-4" /> Puntos de marcación:{" "}
            <span className="text-foreground">
              {checkpoints.length === 0 ? "Sin puntos asignados" : checkpoints.map((c) => `${c.name}${c.client_sites?.name ? ` · ${c.client_sites.name}` : ""}`).join("   |   ")}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <Tabs defaultValue="sedes">
            <TabsList className="flex-wrap">
              <TabsTrigger value="sedes">Sedes</TabsTrigger>
              <TabsTrigger value="cotizaciones">Cotizaciones</TabsTrigger>
              <TabsTrigger value="contratos">Contratos</TabsTrigger>
              <TabsTrigger value="actas">Actas de entrega</TabsTrigger>
            </TabsList>

            <TabsContent value="sedes" className="pt-4">
              <div className="mb-3 flex flex-wrap justify-end gap-2">
                {canManageCheckpoints && sites.length > 0 && (
                  <Button size="sm" variant="outline" onClick={handleGenerateAllSiteQrs} disabled={qrBusy === "all"}>
                    {qrBusy === "all" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
                    Imprimir QR de todas las sedes
                  </Button>
                )}
                {canEdit && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingSite(null);
                      setSiteFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Agregar sede
                  </Button>
                )}
              </div>
              {sites.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin sedes registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Dirección</TableHead>
                      <TableHead>Ciudad</TableHead>
                      {canManageCheckpoints && <TableHead className="w-16">QR</TableHead>}
                      {canEdit && <TableHead className="w-20" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sites.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{s.address ?? "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{s.city ?? "—"}</TableCell>
                        {canManageCheckpoints && (
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => handleGenerateSiteQr(s)}
                              disabled={qrBusy === s.id || qrBusy === "all"}
                              title="Generar QR de la sede"
                            >
                              {qrBusy === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <QrCode className="h-3.5 w-3.5" />}
                            </Button>
                          </TableCell>
                        )}
                        {canEdit && (
                          <TableCell>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => {
                                  setEditingSite(s);
                                  setSiteFormOpen(true);
                                }}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8 text-destructive hover:text-destructive"
                                onClick={() => setDeleteSiteTarget(s)}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="cotizaciones" className="pt-4">
              {quotes.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin cotizaciones registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N.º cotización</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Tarifa mensual</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {quotes.map((q) => (
                      <TableRow
                        key={q.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/cotizaciones/${q.id}`)}
                      >
                        <TableCell className="font-medium">{q.quote_number || "Sin número"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{q.issue_date}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {q.monthly_rate != null ? `$ ${q.monthly_rate.toLocaleString("es-CO")}` : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_BADGE[q.status] ?? "secondary"}>
                            {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="contratos" className="pt-4">
              {contracts.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin contratos registrados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N.º contrato</TableHead>
                      <TableHead>Servicios</TableHead>
                      <TableHead>Vigencia</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead className="w-16">PDF</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map((c) => {
                      const services = contractServicesByContract.get(c.id) ?? [];
                      const servicesLabel = services
                        .map((s) => `${serviceTypesMap.get(s.service_type_id) ?? "—"} (${s.staff_count})`)
                        .join(", ");
                      return (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">{c.contract_number || "Sin número"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{servicesLabel || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {c.start_date} {c.end_date ? `→ ${c.end_date}` : ""}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.status === "vigente" ? "success" : "secondary"}>
                              {CONTRACT_STATUS_LABELS[c.status]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <div className="flex items-center gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => downloadContractPdf(c)}
                                disabled={contractPdfBusy === c.id}
                                title="Descargar PDF del contrato"
                              >
                                {contractPdfBusy === c.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => downloadContractPdf(c, true)}
                                disabled={contractPdfBusy === c.id}
                                title="Ver PDF del contrato"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}

              {/* Anexos - Otro sí */}
              {annexes.length > 0 && (
                <div className="mt-6 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Anexos — Otro sí</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Título</TableHead>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Firmado</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {annexes.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">{a.title}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{a.annex_date}</TableCell>
                          <TableCell>
                            <Badge variant={a.status === "firmado" ? "success" : "warning"}>
                              {a.status === "firmado" ? "Firmado" : a.status === "anulado" ? "Anulado" : "Borrador"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {a.company_rep_signature_data || a.counterpart_signature_data ? (
                              <Badge variant="success">Firmado</Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">Pendiente</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => {
                                setEditingAnnex(a);
                                setAnnexTargetContract(
                                  contracts.find((c) => c.id === a.client_contract_id) ?? null
                                );
                                setAnnexFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Botón nuevo anexo por contrato */}
              {canCreate && contracts.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {contracts.map((c) => (
                    <Button
                      key={c.id}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingAnnex(null);
                        setAnnexTargetContract(c);
                        setAnnexFormOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Otro sí: {c.contract_number || "Sin número"}
                    </Button>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="actas" className="pt-4">
              <div className="mb-3 flex justify-end">
                {canCreate && (
                  <Button size="sm" onClick={openNewActa}>
                    <Plus className="h-4 w-4" />
                    Nuevo acta
                  </Button>
                )}
              </div>
              {actas.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin actas de entrega registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N.º acta</TableHead>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Modo</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Estado</TableHead>
                      {(canEdit || canCreate) && <TableHead className="w-40" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {actas.map((act) => (
                      <TableRow key={act.id}>
                        <TableCell className="font-medium">{act.act_number || "—"}</TableCell>
                        <TableCell>
                          <Badge variant={act.kind === "devolucion" ? "secondary" : "success"}>
                            {DELIVERY_ACT_KIND_LABELS[act.kind]}
                          </Badge>
                          {act.parent_acta_id && (
                            <span className="ml-2 text-xs text-muted-foreground">
                              de {actNumberById.get(act.parent_acta_id) ?? "—"}
                            </span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {act.delivery_mode ? DELIVERY_MODE_LABELS[act.delivery_mode] : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{act.delivery_date ?? "—"}</TableCell>
                        <TableCell>
                          <Badge variant={ACT_STATUS_BADGE[act.status] ?? "secondary"}>
                            {DELIVERY_ACT_STATUS_LABELS[act.status]}
                          </Badge>
                        </TableCell>
                        {(canEdit || canCreate) && (
                          <TableCell>
                            <div className="flex gap-1">
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => previewPdf(act)}
                                disabled={pdfBusy === act.id}
                                title="Ver PDF"
                              >
                                {pdfBusy === act.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Eye className="h-3.5 w-3.5" />}
                              </Button>
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={() => downloadPdf(act)}
                                title="Descargar PDF"
                              >
                                <Download className="h-3.5 w-3.5" />
                              </Button>
                              {canEdit && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => regeneratePdf(act)}
                                  disabled={pdfBusy === act.id}
                                  title="Generar/Regenerar PDF"
                                >
                                  {pdfBusy === act.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                                </Button>
                              )}
                              {canEdit && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8"
                                  onClick={() => openEditActa(act)}
                                  title="Editar"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canCreate && act.kind === "entrega" && (
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-primary"
                                  onClick={() => openDevolucion(act)}
                                  title="Registrar devolución"
                                >
                                  <RefreshCw className="h-3.5 w-3.5" />
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <DeliveryActFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        clientId={client.id}
        contractId={formContractId}
        editingAct={editingAct}
        mode={formMode}
        parentActaId={formParent?.id ?? null}
        parentActNumber={formParent?.actNumber ?? null}
        onSaved={load}
      />

      <AnnexFormDialog
        open={annexFormOpen}
        onOpenChange={(open) => !open && setAnnexFormOpen(false)}
        appliesTo="cliente"
        contractId={annexTargetContract?.id ?? ""}
        contractNumber={annexTargetContract?.contract_number ?? ""}
        editingAnnex={editingAnnex}
        onSaved={load}
      />

      <SiteFormDialog
        open={siteFormOpen}
        onOpenChange={(open) => {
          setSiteFormOpen(open);
          if (!open) setEditingSite(null);
        }}
        client={client}
        site={editingSite}
        onSaved={load}
      />

      <AlertDialog open={!!deleteSiteTarget} onOpenChange={(open) => !open && setDeleteSiteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar sede?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la sede "{deleteSiteTarget?.name}" de forma permanente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSite}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <Dialog open={!!portalUrl} onOpenChange={(open) => !open && setPortalUrl(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><ExternalLink className="h-5 w-5 text-primary" /> Portal del cliente</DialogTitle>
            <DialogDescription>
              Comparte este enlace con {client.name}. El cliente verá solo sus sedes y el estado de asistencia en tiempo real, sin acceder al sistema interno. Regenerar invalida el enlace anterior.
            </DialogDescription>
          </DialogHeader>
          {portalUrl && (
            <div className="space-y-3">
              <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2">
                <span className="flex-1 truncate text-sm text-foreground">{portalUrl}</span>
                <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(portalUrl); toast.success("Enlace copiado"); }}>
                  <Copy className="h-4 w-4" />
                </Button>
              </div>
              <Button asChild className="w-full">
                <a href={portalUrl} target="_blank" rel="noreferrer">
                  <ExternalLink className="h-4 w-4" /> Abrir portal
                </a>
              </Button>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setPortalUrl(null)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default ClientRecord;
