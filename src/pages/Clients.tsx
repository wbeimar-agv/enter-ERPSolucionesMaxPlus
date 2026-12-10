import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useSpecialMode } from "@/contexts/special-mode";
import { can, roleAllows } from "@/lib/access";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";
import { ClientFormDialog } from "@/components/clients/client-form-dialog";
import type { ClientFormDialogProps } from "@/components/clients/client-form-dialog";
import { SiteFormDialog } from "@/components/clients/site-form-dialog";
import { ContractFormDialog } from "@/components/clients/contract-form-dialog";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";
import { generateContractPdf, runPdfAction } from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_CLIENTS,
  CONTRACT_STATUS_LABELS,
  type City,
  type Client,
  type ClientBusinessType,
  type ClientContract,
  type ClientContractService,
  type ClientSite,
  type CompanyBankAccount,
  type ContractAddonOption,
  type Department,
  type Neighborhood,
  type Quote,
  type ServiceType,
} from "@/lib/types";
import {
  Loader2,
  MoreVertical,
  Plus,
  Search,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronRight,
  MapPin,
  Building2,
  FileText,
  FileClock,
  Download,
  Upload,
  FileScan,
  ScanLine,
  Eye,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const Clients = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const navigate = useNavigate();
  const { companyProfile } = useCompanyProfile();
  const [clients, setClients] = useState<Client[]>([]);
  const [sites, setSites] = useState<Record<string, ClientSite[]>>({});
  const [contracts, setContracts] = useState<Record<string, ClientContract[]>>({});
  const [quotes, setQuotes] = useState<Record<string, Quote[]>>({});
  const [contractServices, setContractServices] = useState<Record<string, ClientContractService[]>>({});
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [addonOptions, setAddonOptions] = useState<ContractAddonOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [businessTypes, setBusinessTypes] = useState<ClientBusinessType[]>([]);
  const [departments, setDepartments] = useState<Department[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [editingClient, setEditingClient] = useState<Client | null>(null);
  const [prefillData, setPrefillData] = useState<ClientFormDialogProps["prefillData"]>(null);
  const [rutLoading, setRutLoading] = useState(false);
  const [siteFormTarget, setSiteFormTarget] = useState<Client | null>(null);
  const [editingSite, setEditingSite] = useState<ClientSite | null>(null);
  const [deleteSiteTarget, setDeleteSiteTarget] = useState<ClientSite | null>(null);
  const [contractFormTarget, setContractFormTarget] = useState<Client | null>(null);
  const [editingContract, setEditingContract] = useState<ClientContract | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Client | null>(null);
  const [deleteContractTarget, setDeleteContractTarget] = useState<ClientContract | null>(null);

  const canCreate = profile ? roleAllows(profile, CAN_MANAGE_CLIENTS) && can(profile, "negocios", "clientes", "create") : false;
  const canEdit = profile ? roleAllows(profile, CAN_MANAGE_CLIENTS) && can(profile, "negocios", "clientes", "update") : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "negocios", "clientes", "delete") : false;
  const citiesMap = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const serviceTypesMap = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);

  const fetchData = async () => {
    setLoading(true);
    const [
      clientsRes,
      sitesRes,
      contractsRes,
      quotesRes,
      contractServicesRes,
      serviceTypesRes,
      citiesRes,
      addonsRes,
      businessTypesRes,
      departmentsRes,
      neighborhoodsRes,
    ] = await Promise.all([
      supabase.from("clients").select("*").eq("is_special", isSpecial).order("name"),
      supabase.from("client_sites").select("*").order("name"),
      supabase.from("client_contracts").select("*").order("start_date", { ascending: false }),
      supabase.from("quotes").select("*").order("created_at", { ascending: false }),
      supabase.from("client_contract_services").select("*"),
      supabase.from("service_types").select("*"),
      supabase.from("cities").select("*"),
      supabase.from("contract_addon_options").select("*"),
      supabase.from("client_business_types").select("*"),
      supabase.from("departments").select("*"),
      supabase.from("neighborhoods").select("*"),
    ]);
    if (clientsRes.error) {
      toast.error("No se pudieron cargar los clientes", { description: clientsRes.error.message });
    } else {
      setClients(clientsRes.data ?? []);
    }
    if (!sitesRes.error) {
      const grouped: Record<string, ClientSite[]> = {};
      for (const site of sitesRes.data ?? []) {
        grouped[site.client_id] = grouped[site.client_id] || [];
        grouped[site.client_id].push(site);
      }
      setSites(grouped);
    }
    if (!contractsRes.error) {
      const groupedContracts: Record<string, ClientContract[]> = {};
      for (const contract of contractsRes.data ?? []) {
        groupedContracts[contract.client_id] = groupedContracts[contract.client_id] || [];
        groupedContracts[contract.client_id].push(contract);
      }
      setContracts(groupedContracts);
    }
    if (!quotesRes.error) {
      const groupedQuotes: Record<string, Quote[]> = {};
      for (const quote of quotesRes.data ?? []) {
        groupedQuotes[quote.client_id] = groupedQuotes[quote.client_id] || [];
        groupedQuotes[quote.client_id].push(quote);
      }
      setQuotes(groupedQuotes);
    }
    const groupedServices: Record<string, ClientContractService[]> = {};
    for (const row of contractServicesRes.data ?? []) {
      groupedServices[row.contract_id] = groupedServices[row.contract_id] || [];
      groupedServices[row.contract_id].push(row);
    }
    setContractServices(groupedServices);
    setServiceTypes(serviceTypesRes.data ?? []);
    setCities(citiesRes.data ?? []);
    setAddonOptions(addonsRes.data ?? []);
    setBusinessTypes(businessTypesRes.data ?? []);
    setDepartments(departmentsRes.data ?? []);
    setNeighborhoods(neighborhoodsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const filtered = useMemo(
    () =>
      clients
        .filter(
          (c) =>
            !search ||
            c.name.toLowerCase().includes(search.toLowerCase()) ||
            (citiesMap.get(c.city_id ?? "")?.name ?? "").toLowerCase().includes(search.toLowerCase())
        )
        .sort((a, b) => {
          // Activos primero, inactivos al final; dentro de cada grupo, por nombre.
          if (a.status === "activo" && b.status !== "activo") return -1;
          if (a.status !== "activo" && b.status === "activo") return 1;
          return a.name.localeCompare(b.name, "es");
        }),
    [clients, search, citiesMap]
  );

  const activeClients = useMemo(() => filtered.filter((c) => c.status === "activo"), [filtered]);
  const inactiveClients = useMemo(() => filtered.filter((c) => c.status !== "activo"), [filtered]);

  // Semáforo: determina qué le falta a cada cliente (contrato y/o cotización).
  type SemaforoStatus = "completo" | "sin_contrato" | "sin_cotizacion" | "sin_ambos";
  const getClientSemaforo = (client: Client): SemaforoStatus => {
    const hasContract = (contracts[client.id] ?? []).length > 0;
    const hasQuote = (quotes[client.id] ?? []).length > 0;
    if (!hasContract && !hasQuote) return "sin_ambos";
    if (!hasContract) return "sin_contrato";
    if (!hasQuote) return "sin_cotizacion";
    return "completo";
  };

  const semaforoSummary = useMemo(() => {
    const counts = { completo: 0, sin_contrato: 0, sin_cotizacion: 0, sin_ambos: 0 };
    for (const client of filtered) {
      counts[getClientSemaforo(client)]++;
    }
    return counts;
  }, [filtered, contracts, quotes]);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("clients").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Cliente eliminado");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const handleDeleteContract = async () => {
    if (!deleteContractTarget) return;
    const { error } = await supabase.from("client_contracts").delete().eq("id", deleteContractTarget.id);
    if (error) {
      toast.error("No se pudo eliminar el contrato", { description: error.message });
    } else {
      toast.success("Contrato eliminado");
      fetchData();
    }
    setDeleteContractTarget(null);
  };

  const handleContractPdf = async (client: Client, contract: ClientContract, preview = false) => {
    const [addonRes, bankRes] = await Promise.all([
      supabase.from("contract_addons").select("addon_id").eq("contract_id", contract.id),
      supabase.from("company_bank_accounts").select("*").order("created_at"),
    ]);
    const addonsMap = new Map(
      addonOptions.map((a) => [a.id, { name: a.name, photo_url: a.photo_url }])
    );
    const addons = (addonRes.data ?? [])
      .map((r) => addonsMap.get(r.addon_id))
      .filter((a): a is { name: string; photo_url: string | null } => !!a);
    const services = contractServices[contract.id] ?? [];
    const pdfServiceLines = services.map((s) => ({
      serviceTypeName: serviceTypesMap.get(s.service_type_id) ?? "—",
      staffCount: s.staff_count,
      unitRate: s.unit_rate,
      shiftStartTime: s.flexible_schedule ? null : s.shift_start_time,
      shiftEndTime: s.flexible_schedule ? null : s.shift_end_time,
      daysOfWeek: s.days_of_week,
      flexibleSchedule: s.flexible_schedule,
    }));
    await runPdfAction(() => generateContractPdf(contract, client, addons, companyProfile, pdfServiceLines, (bankRes.data ?? []) as CompanyBankAccount[]), preview);
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;
      const rowName = row.nombre || row.name;
      if (!rowName) {
        errors.push(`${rowLabel}: falta la columna "nombre"`);
        continue;
      }

      let business_type_id: string | null = null;
      if (row.categoria) {
        const found = businessTypes.find((b) => b.name.toLowerCase() === row.categoria.toLowerCase());
        if (!found) {
          errors.push(`${rowLabel}: no se encontró la categoría "${row.categoria}"`);
          continue;
        }
        business_type_id = found.id;
      }

      let department_id: string | null = null;
      if (row.departamento) {
        const found = departments.find((d) => d.name.toLowerCase() === row.departamento.toLowerCase());
        if (!found) {
          errors.push(`${rowLabel}: no se encontró el departamento "${row.departamento}"`);
          continue;
        }
        department_id = found.id;
      }

      let city_id: string | null = null;
      if (row.ciudad) {
        const found = cities.find(
          (c) => c.name.toLowerCase() === row.ciudad.toLowerCase() && (!department_id || c.department_id === department_id)
        );
        if (!found) {
          errors.push(`${rowLabel}: no se encontró la ciudad "${row.ciudad}"`);
          continue;
        }
        city_id = found.id;
      }

      let neighborhood_id: string | null = null;
      if (row.barrio) {
        const found = neighborhoods.find(
          (n) => n.name.toLowerCase() === row.barrio.toLowerCase() && (!city_id || n.city_id === city_id)
        );
        if (!found) {
          errors.push(`${rowLabel}: no se encontró el barrio "${row.barrio}"`);
          continue;
        }
        neighborhood_id = found.id;
      }

      const payload = {
        name: rowName,
        nit: row.nit || null,
        business_type_id,
        address: row.direccion || null,
        department_id,
        city_id,
        neighborhood_id,
        contact_name: row.contacto || null,
        contact_phone: row.telefono || null,
        contact_mobile: row.celular || null,
        contact_email: row.correo || null,
        status: "activo" as const,
      };

      const { error } = await supabase.from("clients").insert(payload);
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchData();
    return { success, errors };
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Clientes</h1>
          <p className="text-sm text-muted-foreground">
            Empresas donde se presta el servicio de personal en misión, con sus sedes.
          </p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <input
              type="file"
              id="rut-file-input"
              className="hidden"
              accept=".pdf,image/*"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                e.target.value = "";
                setRutLoading(true);
                try {
                  const fileExt = file.name.split(".").pop();
                  const fileName = `rut-${Date.now()}.${fileExt}`;
                  const { data: uploadData, error: uploadErr } = await supabase.storage
                    .from("documents")
                    .upload(fileName, file, { upsert: true });
                  if (uploadErr) throw uploadErr;
                  const { data: urlData } = supabase.storage
                    .from("documents")
                    .getPublicUrl(fileName);
                  const { data: extracted, error: fnError } = await supabase.functions.invoke(
                    "extract-rut-data",
                    { body: { documentUrl: urlData.publicUrl } }
                  );
                  const errMsg = (extracted as { error?: string } | null)?.error ?? fnError?.message;
                  if (errMsg) throw new Error(errMsg);
                  setPrefillData(extracted);
                  setEditingClient(null);
                  setFormOpen(true);
                  toast.success("Datos del RUT cargados", {
                    description: "Revisa y completa los campos antes de guardar.",
                  });
                } catch (err) {
                  toast.error("No se pudo procesar el RUT", {
                    description: err instanceof Error ? err.message : undefined,
                  });
                } finally {
                  setRutLoading(false);
                }
              }}
            />
            <Button
              variant="outline"
              disabled={rutLoading}
              onClick={() => document.getElementById("rut-file-input")?.click()}
            >
              {rutLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileScan className="h-4 w-4" />}
              Cargar RUT
            </Button>
            <Button variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button
              onClick={() => {
                setEditingClient(null);
                setPrefillData(null);
                setFormOpen(true);
              }}
            >
              <Plus className="h-4 w-4" />
              Nuevo cliente
            </Button>
          </div>
        )}
      </div>

      {/* Resumen de semaforización de clientes según contrato y cotización */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <span className="h-3 w-3 shrink-0 rounded-full bg-success" />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Completo</p>
            <p className="text-sm font-semibold text-foreground">
              {semaforoSummary.completo} <span className="text-xs font-normal text-muted-foreground">con contrato y cotización</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <span className="h-3 w-3 shrink-0 rounded-full bg-warning" />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Sin cotización</p>
            <p className="text-sm font-semibold text-foreground">
              {semaforoSummary.sin_cotizacion} <span className="text-xs font-normal text-muted-foreground">solo contrato</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <span className="h-3 w-3 shrink-0 rounded-full bg-orange-500" />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Sin contrato</p>
            <p className="text-sm font-semibold text-foreground">
              {semaforoSummary.sin_contrato} <span className="text-xs font-normal text-muted-foreground">solo cotización</span>
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card p-3">
          <span className="h-3 w-3 shrink-0 rounded-full bg-destructive" />
          <div className="min-w-0">
            <p className="text-xs text-muted-foreground">Sin ambos</p>
            <p className="text-sm font-semibold text-foreground">
              {semaforoSummary.sin_ambos} <span className="text-xs font-normal text-muted-foreground">ni contrato ni cotización</span>
            </p>
          </div>
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-base">Listado de clientes</CardTitle>
              <CardDescription>{filtered.length} de {clients.length} registrados</CardDescription>
            </div>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por nombre o ciudad"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-8 sm:w-72"
              />
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No hay clientes que coincidan con la búsqueda.
            </p>
          ) : (
            <>
            {(() => {
              const renderRow = (client: Client) => {
                const clientSites = sites[client.id] ?? [];
                const isOpen = !!expanded[client.id];
                const semaforo = getClientSemaforo(client);
                const semaforoConfig: Record<SemaforoStatus, { color: string; label: string; dot: string }> = {
                  completo: { color: "bg-success/10 text-success border-success/30", label: "Completo", dot: "bg-success" },
                  sin_cotizacion: { color: "bg-warning/10 text-warning border-warning/30", label: "Sin cotización", dot: "bg-warning" },
                  sin_contrato: { color: "bg-orange-500/10 text-orange-600 border-orange-500/30", label: "Sin contrato", dot: "bg-orange-500" },
                  sin_ambos: { color: "bg-destructive/10 text-destructive border-destructive/30", label: "Sin contrato y cotización", dot: "bg-destructive" },
                };
                const cfg = semaforoConfig[semaforo];
                return (
                  <Collapsible key={client.id} open={isOpen} onOpenChange={(v) => setExpanded((s) => ({ ...s, [client.id]: v }))}>
                    <div className="flex items-center gap-3 py-3">
                      {canEdit && (
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 shrink-0">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onClick={() => navigate(`/clientes/${client.id}`)}>
                              <FileClock className="h-4 w-4" />
                              Ver hoja de vida
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => setSiteFormTarget(client)}>
                              <MapPin className="h-4 w-4" />
                              Agregar sede
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingContract(null);
                                setContractFormTarget(client);
                              }}
                            >
                              <FileText className="h-4 w-4" />
                              Nuevo contrato
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => {
                                setEditingClient(client);
                                setFormOpen(true);
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                              Editar
                            </DropdownMenuItem>
                            {canDelete && (
                              <DropdownMenuItem
                                className="text-destructive focus:text-destructive"
                                onClick={() => setDeleteTarget(client)}
                              >
                                <Trash2 className="h-4 w-4" />
                                Eliminar
                              </DropdownMenuItem>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      )}
                      <button
                        className="flex flex-1 items-center gap-3 text-left"
                        onClick={() => setExpanded((s) => ({ ...s, [client.id]: !isOpen }))}
                      >
                        {isOpen ? (
                          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
                        ) : (
                          <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                        )}
                        <Avatar className="h-9 w-9 shrink-0">
                          {client.photo_url && <AvatarImage src={client.photo_url} alt={client.name} />}
                          <AvatarFallback className="bg-secondary text-secondary-foreground">
                            <Building2 className="h-4 w-4" />
                          </AvatarFallback>
                        </Avatar>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="truncate font-medium text-foreground">{client.name}</span>
                            <Badge variant={client.status === "activo" ? "success" : "secondary"}>
                              {client.status === "activo" ? "Activo" : "Inactivo"}
                            </Badge>
                            <span
                              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${cfg.color}`}
                              title={cfg.label}
                            >
                              <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} />
                              {cfg.label}
                            </span>
                          </div>
                          <p className="truncate text-xs text-muted-foreground">
                            {citiesMap.get(client.city_id ?? "")?.name ?? "Sin ciudad"} · {clientSites.length} sede(s)
                            {client.contact_name ? ` · ${client.contact_name}` : ""}
                          </p>
                        </div>
                      </button>
                    </div>
                    <CollapsibleContent>
                      <div className="ml-16 mb-3 space-y-3">
                        <div className="space-y-2">
                          {clientSites.length === 0 ? (
                            <p className="text-xs text-muted-foreground">Sin sedes registradas.</p>
                          ) : (
                            clientSites.map((site) => (
                              <div
                                key={site.id}
                                className="flex items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm"
                              >
                                <MapPin className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                <span className="font-medium">{site.name}</span>
                                <span className="text-xs text-muted-foreground">
                                  {[site.address, site.city].filter(Boolean).join(", ")}
                                </span>
                                <div className="ml-auto flex gap-1">
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6"
                                    onClick={() => {
                                      setSiteFormTarget(null);
                                      setEditingSite(site);
                                    }}
                                  >
                                    <Pencil className="h-3 w-3" />
                                  </Button>
                                  <Button
                                    variant="ghost"
                                    size="icon"
                                    className="h-6 w-6 text-destructive hover:text-destructive"
                                    onClick={() => setDeleteSiteTarget(site)}
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            ))
                          )}
                        </div>
                        {(contracts[client.id] ?? []).length > 0 && (
                          <div className="space-y-2">
                            <p className="text-xs font-medium text-muted-foreground">Contratos</p>
                            {(contracts[client.id] ?? []).map((contract) => {
                              const services = contractServices[contract.id] ?? [];
                              const servicesLabel = services
                                .map((s) => `${serviceTypesMap.get(s.service_type_id) ?? "—"} (${s.staff_count})`)
                                .join(", ");
                              const hasScanned = !!contract.scanned_pdf_url;
                              return (
                                <div
                                  key={contract.id}
                                  className="flex w-full items-center gap-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm"
                                >
                                  <button
                                    onClick={() => {
                                      setEditingContract(contract);
                                      setContractFormTarget(client);
                                    }}
                                    className="flex flex-1 items-center gap-2 text-left hover:opacity-80"
                                  >
                                    {hasScanned ? (
                                      <ScanLine className="h-3.5 w-3.5 shrink-0 text-primary" />
                                    ) : (
                                      <FileText className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                                    )}
                                    <span className="font-medium">
                                      {contract.contract_number || "Sin número"}
                                    </span>
                                    <span className="text-xs text-muted-foreground">
                                      {contract.start_date} {contract.end_date ? `→ ${contract.end_date}` : ""}
                                      {servicesLabel ? ` · ${servicesLabel}` : ""}
                                    </span>
                                    {hasScanned && (
                                      <Badge variant="secondary" className="gap-1">
                                        <ScanLine className="h-3 w-3" />
                                        Escaneado
                                      </Badge>
                                    )}
                                    <Badge
                                      variant={contract.status === "vigente" ? "success" : "secondary"}
                                      className="ml-auto"
                                    >
                                      {CONTRACT_STATUS_LABELS[contract.status]}
                                    </Badge>
                                  </button>
                                  {hasScanned ? (
                                    <>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 shrink-0"
                                        onClick={() => window.open(contract.scanned_pdf_url!, "_blank", "noopener,noreferrer")}
                                        title="Descargar PDF escaneado"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 shrink-0"
                                        onClick={() => window.open(contract.scanned_pdf_url!, "_blank", "noopener,noreferrer")}
                                        title="Ver PDF escaneado"
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  ) : (
                                    <>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 shrink-0"
                                        onClick={() => handleContractPdf(client, contract)}
                                        title="Descargar PDF"
                                      >
                                        <Download className="h-3.5 w-3.5" />
                                      </Button>
                                      <Button
                                        variant="ghost"
                                        size="icon"
                                        className="h-7 w-7 shrink-0"
                                        onClick={() => handleContractPdf(client, contract, true)}
                                        title="Ver PDF"
                                      >
                                        <Eye className="h-3.5 w-3.5" />
                                      </Button>
                                    </>
                                  )}
                                  {canDelete && (
                                    <Button
                                      variant="ghost"
                                      size="icon"
                                      className="h-7 w-7 shrink-0 text-destructive hover:text-destructive"
                                      onClick={() => setDeleteContractTarget(contract)}
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </Button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    </CollapsibleContent>
                  </Collapsible>
                );
              };
              return (
                <div className="space-y-4">
                  {activeClients.length > 0 && (
                    <div>
                      <p className="mb-2 text-sm font-semibold text-foreground">Clientes activos ({activeClients.length})</p>
                      <div className="divide-y divide-border">
                        {activeClients.map(renderRow)}
                      </div>
                    </div>
                  )}
                  {inactiveClients.length > 0 && (
                    <div>
                      <p className="mb-2 border-t border-border pt-2 text-sm font-semibold text-muted-foreground">Clientes inactivos ({inactiveClients.length})</p>
                      <div className="divide-y divide-border">
                        {inactiveClients.map(renderRow)}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}
            </>
          )}
        </CardContent>
      </Card>

      <ClientFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        client={editingClient}
        prefillData={prefillData}
        onSaved={fetchData}
      />

      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title="Importar Clientes"
        description="Sube un archivo Excel (.xlsx) con las columnas: nombre, nit, categoria, departamento, ciudad, barrio, direccion, contacto, telefono, celular, correo."
        templateHeaders={[
          "nombre",
          "nit",
          "categoria",
          "departamento",
          "ciudad",
          "barrio",
          "direccion",
          "contacto",
          "telefono",
          "celular",
          "correo",
        ]}
        templateFileName="plantilla-clientes"
        templateExampleRow={[
          "ACME Colombia S.A.S.",
          "900123456-1",
          "Logística",
          "Antioquia",
          "Medellín",
          "El Poblado",
          "Calle 10 # 40-50",
          "Carlos Pérez",
          "6041234567",
          "3001234567",
          "carlos.perez@acme.com",
        ]}
        onImport={handleImportRows}
        onImported={fetchData}
      />

      <SiteFormDialog
        open={!!siteFormTarget || !!editingSite}
        onOpenChange={(open) => {
          if (!open) {
            setSiteFormTarget(null);
            setEditingSite(null);
          }
        }}
        client={siteFormTarget}
        site={editingSite}
        onSaved={fetchData}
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
            <AlertDialogAction
              onClick={async () => {
                if (!deleteSiteTarget) return;
                const { error } = await supabase
                  .from("client_sites")
                  .delete()
                  .eq("id", deleteSiteTarget.id);
                if (error) {
                  toast.error("No se pudo eliminar la sede", { description: error.message });
                } else {
                  toast.success("Sede eliminada");
                  fetchData();
                }
                setDeleteSiteTarget(null);
              }}
            >
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ContractFormDialog
        open={!!contractFormTarget}
        onOpenChange={(open) => !open && setContractFormTarget(null)}
        client={contractFormTarget}
        contract={editingContract}
        onSaved={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar cliente?</AlertDialogTitle>
            <AlertDialogDescription>
              Esta acción eliminará a {deleteTarget?.name}, sus sedes y las asignaciones asociadas.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={!!deleteContractTarget} onOpenChange={(open) => !open && setDeleteContractTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar contrato?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el contrato "{deleteContractTarget?.contract_number || "Sin número"}". Esta acción no
              se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteContract}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Clients;
