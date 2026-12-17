import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ContractFormDialog } from "@/components/clients/contract-form-dialog";
import { exportToExcel } from "@/lib/excel";
import { generateAllContractsPdf, runPdfAction } from "@/lib/pdf";
import { Loader2, Plus, Search, Download, FileDown, CheckCircle2, PenLine, Eye, Upload } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  CAN_MANAGE_CONTRACTS,
  CONTRACT_STATUS_LABELS,
  type Client,
  type ClientContract,
  type ClientContractService,
  type ServiceType,
} from "@/lib/types";

const ClientContracts = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [contractServices, setContractServices] = useState<ClientContractService[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<ClientContract | null>(null);
  const [selectedClientId, setSelectedClientId] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [physicalOpen, setPhysicalOpen] = useState(false);

  const canManage = profile ? CAN_MANAGE_CONTRACTS.includes(profile.role) : false;

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const serviceTypesMap = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);
  const servicesByContract = useMemo(() => {
    const map = new Map<string, ClientContractService[]>();
    for (const row of contractServices) {
      const list = map.get(row.contract_id) ?? [];
      list.push(row);
      map.set(row.contract_id, list);
    }
    return map;
  }, [contractServices]);
  const contractServiceLabelsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const [contractId, rows] of servicesByContract.entries()) {
      map.set(
        contractId,
        rows.map((r) => `${serviceTypesMap.get(r.service_type_id) ?? "—"} (${r.staff_count})`).join(", ")
      );
    }
    return map;
  }, [servicesByContract, serviceTypesMap]);

  const load = async () => {
    setLoading(true);
    const [contractsRes, clientsRes, serviceTypesRes] = await Promise.all([
      supabase.from("client_contracts").select("*").order("start_date", { ascending: false }),
      supabase.from("clients").select("*").order("name"),
      supabase.from("service_types").select("*"),
    ]);
    if (contractsRes.error) {
      toast.error("No se pudieron cargar los contratos", { description: contractsRes.error.message });
    }
    const contractRows = contractsRes.data ?? [];
    setContracts(contractRows);
    setClients(clientsRes.data ?? []);
    setServiceTypes(serviceTypesRes.data ?? []);

    const contractIds = contractRows.map((c) => c.id);
    if (contractIds.length > 0) {
      const { data: servicesData } = await supabase
        .from("client_contract_services")
        .select("*")
        .in("contract_id", contractIds);
      setContractServices(servicesData ?? []);
    } else {
      setContractServices([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const vigencyOf = (c: ClientContract) => {
    if (c.status === "terminado") return "terminado";
    if (c.end_date && c.end_date < today) return "vencido";
    if (c.end_date && c.end_date <= in30Days) return "por_vencer";
    return "vigente";
  };

  const vigentesCount = contracts.filter((c) => vigencyOf(c) === "vigente").length;
  const porVencerCount = contracts.filter((c) => vigencyOf(c) === "por_vencer").length;
  const vencidosCount = contracts.filter((c) => vigencyOf(c) === "vencido").length;

  const filteredContracts = contracts.filter((c) => {
    const client = clientsMap.get(c.client_id);
    const matchesSearch =
      !search ||
      client?.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.contract_number ?? "").toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleRowClick = (contract: ClientContract) => {
    setSelectedClientId(contract.client_id);
    setEditingContract(contract);
    setFormOpen(true);
  };

  const handleNewContract = () => {
    if (!selectedClientId) {
      toast.error("Selecciona primero un cliente");
      return;
    }
    setEditingContract(null);
    setFormOpen(true);
  };

  const handleExport = () => {
    const rows = filteredContracts.map((c) => ({
      cliente: clientsMap.get(c.client_id)?.name ?? "—",
      numero_contrato: c.contract_number ?? "",
      servicios: contractServiceLabelsMap.get(c.id) ?? "",
      vigencia_inicio: c.start_date,
      vigencia_fin: c.end_date ?? "",
      personal_pactado: c.staff_count ?? "",
      tarifa_mensual: c.monthly_rate ?? "",
      estado: CONTRACT_STATUS_LABELS[c.status],
    }));
    exportToExcel(
      "Contratos de clientes",
      [
        { header: "Cliente", key: "cliente", width: 26 },
        { header: "N.º contrato", key: "numero_contrato", width: 16 },
        { header: "Servicios", key: "servicios", width: 30 },
        { header: "Inicio", key: "vigencia_inicio", width: 12 },
        { header: "Fin", key: "vigencia_fin", width: 12 },
        { header: "Personal pactado", key: "personal_pactado", width: 16 },
        { header: "Tarifa mensual", key: "tarifa_mensual", width: 16 },
        { header: "Estado", key: "estado", width: 14 },
      ],
      rows,
      "contratos-clientes",
      companyProfile
    );
  };

  const handleDownloadPdf = async (preview = false) => {
    setGeneratingPdf(true);
    try {
      await runPdfAction(() => generateAllContractsPdf(filteredContracts, [], clientsMap, new Map(), companyProfile, contractServiceLabelsMap), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const selectedClient = clients.find((c) => c.id === selectedClientId) ?? null;

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Contratos de clientes</h1>
          <p className="text-sm text-muted-foreground">
            Gestión, vigencia y firmas de los contratos de servicios con clientes.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="outline" onClick={handleExport}>
            <FileDown className="h-4 w-4" />
            Exportar Excel
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf()} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Reporte PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(true)} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Vigentes</p>
              <p className="font-display text-2xl font-semibold text-success">{vigentesCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Por vencer (30 días)</p>
              <p className="font-display text-2xl font-semibold text-warning">{porVencerCount}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="flex items-center justify-between p-4">
            <div>
              <p className="text-xs text-muted-foreground">Vencidos</p>
              <p className="font-display text-2xl font-semibold text-destructive">{vencidosCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage && (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <p className="text-sm font-medium text-foreground">Nuevo contrato</p>
              <Select value={selectedClientId} onValueChange={setSelectedClientId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleNewContract}>
              <Plus className="h-4 w-4" />
              Crear contrato
            </Button>
            <Button variant="outline" onClick={() => { if (!selectedClientId) { toast.error("Selecciona primero un cliente"); return; } setPhysicalOpen(true); }}>
              <Upload className="h-4 w-4" />
              Cargar contrato físico (PDF)
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por cliente o número de contrato..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="vigente">Vigente</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="terminado">Terminado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filteredContracts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No hay contratos registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Cliente</TableHead>
                  <TableHead>N.º contrato</TableHead>
                  <TableHead>Servicios</TableHead>
                  <TableHead>Vigencia</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Firmado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredContracts.map((c) => {
                  const vigency = vigencyOf(c);
                  return (
                    <TableRow key={c.id} className="cursor-pointer" onClick={() => handleRowClick(c)}>
                      <TableCell
                        className="font-medium text-primary hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/clientes/${c.client_id}`);
                        }}
                      >
                        {clientsMap.get(c.client_id)?.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.contract_number || "Sin número"}
                        {(c as unknown as { is_physical_contract?: boolean }).is_physical_contract && (
                          <Badge variant="secondary" className="ml-1 text-[9px]">Físico</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {contractServiceLabelsMap.get(c.id) || "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.start_date} {c.end_date ? `→ ${c.end_date}` : ""}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            vigency === "vencido"
                              ? "destructive"
                              : vigency === "por_vencer"
                              ? "warning"
                              : vigency === "terminado"
                              ? "secondary"
                              : "success"
                          }
                        >
                          {vigency === "por_vencer" ? "Por vencer" : CONTRACT_STATUS_LABELS[c.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {c.company_rep_signature_data || c.counterpart_signature_data ? (
                          <Badge variant="success">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Firmado
                          </Badge>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <PenLine className="h-3 w-3" /> Pendiente
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <ContractFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        client={selectedClient}
        contract={editingContract}
        onSaved={load}
      />

      <PhysicalContractDialog
        open={physicalOpen}
        onOpenChange={setPhysicalOpen}
        clientId={selectedClientId}
        clientName={selectedClient?.name ?? ""}
        onSaved={load}
      />
    </div>
  );
};

export default ClientContracts;

// ---------------- Carga de contrato físico (PDF) ----------------
function PhysicalContractDialog({ open, onOpenChange, clientId, clientName, onSaved }: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  clientId: string;
  clientName: string;
  onSaved: () => void;
}) {
  const [contractTypes, setContractTypes] = useState<{ id: string; name: string }[]>([]);
  const [contractTypeId, setContractTypeId] = useState("");
  const [startDate, setStartDate] = useState(new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    supabase
      .from("contract_types")
      .select("id, name")
      .eq("applies_to", "cliente")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setContractTypes(data ?? []));
  }, [open]);

  const handleSave = async () => {
    if (!file) { toast.error("Selecciona el archivo PDF del contrato"); return; }
    // Validar por extensión .pdf (file.type puede venir vacío en algunos navegadores/OS)
    const isPdf = file.name.toLowerCase().endsWith(".pdf") || file.type === "application/pdf";
    if (!isPdf) { toast.error("El archivo debe ser un PDF"); return; }
    setSaving(true);
    try {
      // 1. Crear el registro del contrato físico (is_physical_contract=true → trigger genera 'CF...')
      const { data: insertData, error: insertErr } = await supabase
        .from("client_contracts")
        .insert({
          client_id: clientId,
          contract_type_id: contractTypeId || null,
          start_date: startDate,
          end_date: endDate || null,
          status: "vigente",
          is_physical_contract: true,
        })
        .select();
      if (insertErr) {
        console.error("[PhysicalContract] insert error:", insertErr);
        throw new Error(insertErr.message || "Error al crear el contrato");
      }
      const contract = (insertData ?? [])[0];
      if (!contract) {
        throw new Error("La inserción no devolvió un registro. Verifica permisos RLS.");
      }

      // 2. Subir el PDF al storage
      const objectPath = `contracts-scanned/${contract.id}/${crypto.randomUUID()}.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from("documents")
        .upload(objectPath, file, { contentType: "application/pdf", upsert: false });
      if (uploadErr) {
        console.error("[PhysicalContract] storage upload error:", uploadErr);
        throw new Error(uploadErr.message || "Error al subir el PDF");
      }

      // 3. Actualizar el contrato con la URL del PDF
      const { data: pubData } = supabase.storage.from("documents").getPublicUrl(objectPath);
      const { error: updErr } = await supabase
        .from("client_contracts")
        .update({ scanned_pdf_url: pubData.publicUrl })
        .eq("id", contract.id);
      if (updErr) {
        console.error("[PhysicalContract] update error:", updErr);
        throw new Error(updErr.message || "Error al vincular el PDF al contrato");
      }

      toast.success("Contrato físico cargado", {
        description: `N.º ${contract.contract_number} — ${file.name}`,
      });
      setFile(null);
      setEndDate("");
      setContractTypeId("");
      onOpenChange(false);
      onSaved();
    } catch (err) {
      const msg = err instanceof Error ? err.message : typeof err === "string" ? err : "Error desconocido";
      console.error("[PhysicalContract] full error:", err);
      toast.error("No se pudo cargar el contrato", {
        description: msg,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Cargar contrato físico (PDF)</DialogTitle>
          <DialogDescription>
            Cliente: <strong>{clientName}</strong>. El documento se almacena en el sistema y recibe
            un consecutivo propio (CF...) independiente de los contratos generados por la plataforma.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-2">
            <Label>Tipo de contrato (opcional)</Label>
            <Select value={contractTypeId || "none"} onValueChange={(v) => setContractTypeId(v === "none" ? "" : v)}>
              <SelectTrigger><SelectValue placeholder="Sin definir" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Sin definir</SelectItem>
                {contractTypes.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Fecha de inicio</Label>
              <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label>Fecha de fin (opcional)</Label>
              <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>
          <div className="space-y-2">
            <Label>Documento contractual (PDF) *</Label>
            <div className="flex items-center gap-2">
              <Label
                htmlFor="physical-pdf"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent"
              >
                <Upload className="h-4 w-4" />
                {file ? file.name : "Seleccionar PDF"}
              </Label>
              <Input
                id="physical-pdf"
                type="file"
                accept="application/pdf"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <p className="text-xs text-muted-foreground">
              El consecutivo se genera automáticamente con prefijo CF (ej. CF202612170001).
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
          <Button onClick={handleSave} disabled={saving || !file}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}
            Cargar contrato
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
