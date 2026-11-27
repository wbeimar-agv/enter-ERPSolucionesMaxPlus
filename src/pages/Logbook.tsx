import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { LogbookEntryFormDialog } from "@/components/logbook/logbook-entry-form-dialog";
import { ResolveLogbookDialog } from "@/components/logbook/resolve-logbook-dialog";
import { ValidateLogbookDialog } from "@/components/logbook/validate-logbook-dialog";
import {
  generateLogbookReportPdf,
  generateLogbookReportSummaryPdf,
  runPdfAction,
  type LogbookPdfEntry,
} from "@/lib/pdf";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_CLIENTS,
  LOGBOOK_STATUS_LABELS,
  STAFF_ROLES,
  type Client,
  type LogbookEntry,
  type LogbookEntryStatus,
  type LogbookType,
} from "@/lib/types";
import {
  Loader2,
  Plus,
  MoreVertical,
  Eye,
  CheckCircle2,
  BadgeCheck,
  FileDown,
  Trash2,
  Send,
  NotebookPen,
  Pencil,
} from "lucide-react";

type EntryWithRelations = LogbookEntry & {
  logbook_types: LogbookType | null;
  clients: { name: string } | null;
};

const ALL = "all";

const statusVariant: Record<LogbookEntryStatus, "warning" | "secondary" | "success" | "destructive"> = {
  pendiente: "warning",
  resuelta: "secondary",
  validada: "success",
  rechazada: "destructive",
};

const Logbook = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const [entries, setEntries] = useState<EntryWithRelations[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [logbookTypes, setLogbookTypes] = useState<LogbookType[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentJobPositionId, setCurrentJobPositionId] = useState<string | null>(null);
  const [currentAffectsInventory, setCurrentAffectsInventory] = useState(true);

  const [clientFilter, setClientFilter] = useState<string>(ALL);
  const [typeFilter, setTypeFilter] = useState<string>(ALL);
  const [statusFilter, setStatusFilter] = useState<string>(ALL);
  const [search, setSearch] = useState("");

  const [reportClientId, setReportClientId] = useState<string>(ALL);
  const [sendingReport, setSendingReport] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<EntryWithRelations | null>(null);
  const [resolveTarget, setResolveTarget] = useState<EntryWithRelations | null>(null);
  const [validateTarget, setValidateTarget] = useState<EntryWithRelations | null>(null);
  const [detailTarget, setDetailTarget] = useState<EntryWithRelations | null>(null);
  const [detailMaterials, setDetailMaterials] = useState<{ name: string; quantity: number }[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<EntryWithRelations | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pdfBusy, setPdfBusy] = useState(false);

  const didTriggerReports = useRef(false);

  const canCreate = profile ? CAN_MANAGE_CLIENTS.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  const isStaff = profile ? STAFF_ROLES.includes(profile.role) : false;

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c.name])), [clients]);
  const clientPhotoMap = useMemo(() => new Map(clients.map((c) => [c.id, c.photo_url ?? null])), [clients]);

  const fetchEntries = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("logbook_entries")
      .select("*, logbook_types(*), clients(name)")
      .order("reported_at", { ascending: false });
    if (error) {
      toast.error("No se pudieron cargar las bitácoras", { description: error.message });
    }
    setEntries((data as EntryWithRelations[] | null) ?? []);
    setLoading(false);
  }, []);

  // Revisión on-demand de envíos vencidos: se dispara una sola vez, al cargar el
  // módulo (sin cron). Se calcula sobre las filas recién cargadas para no reenviar
  // tras cada creación/edición posterior.
  const triggerVencidosReports = useCallback(
    async (rows: EntryWithRelations[]) => {
      if (didTriggerReports.current) return;
      didTriggerReports.current = true;
      const vencidosClientIds = new Set<string>();
      const now = Date.now();
      for (const e of rows) {
        if (e.status === "validada") continue;
        const freq = e.logbook_types?.report_frequency_days ?? 7;
        const due = e.last_report_sent_at
          ? new Date(e.last_report_sent_at).getTime() + freq * 86400000
          : 0;
        if (!e.last_report_sent_at || due < now) {
          vencidosClientIds.add(e.client_id);
        }
      }
      if (vencidosClientIds.size === 0) return;
      const { data: sessionData } = await supabase.auth.getSession();
      await Promise.all(
        [...vencidosClientIds].map((clientId) =>
          supabase.functions.invoke("send-logbook-report-email", {
            body: { client_id: clientId },
            headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
          })
        )
      );
      fetchEntries();
    },
    [fetchEntries]
  );

  const fetchAll = useCallback(async () => {
    const [entriesRes, clientsRes, typesRes, jobRes] = await Promise.all([
      supabase
        .from("logbook_entries")
        .select("*, logbook_types(*), clients(name)")
        .order("reported_at", { ascending: false }),
      supabase.from("clients").select("id, name, contact_email, photo_url").eq("is_special", isSpecial).order("name"),
      supabase.from("logbook_types").select("*").order("name"),
      profile?.id
        ? supabase.rpc("get_current_job_position_id", { _user_id: profile.id })
        : Promise.resolve({ data: null }),
    ]);
    if (entriesRes.error) {
      toast.error("No se pudieron cargar las bitácoras", { description: entriesRes.error.message });
    }
    const rows = (entriesRes.data as EntryWithRelations[] | null) ?? [];
    setEntries(rows);
    setClients((clientsRes.data as Client[] | null) ?? []);
    setLogbookTypes((typesRes.data as LogbookType[] | null) ?? []);
    const jobPositionId = (jobRes.data as string | null) ?? null;
    setCurrentJobPositionId(jobPositionId);
    if (jobPositionId) {
      const { data: jp } = await supabase
        .from("job_positions")
        .select("affects_inventory")
        .eq("id", jobPositionId)
        .maybeSingle();
      setCurrentAffectsInventory(
        (jp as { affects_inventory?: boolean | null } | null)?.affects_inventory ?? true
      );
    } else {
      setCurrentAffectsInventory(true);
    }
    setLoading(false);
    triggerVencidosReports(rows);
  }, [profile?.id, triggerVencidosReports]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const typeOf = (entry: EntryWithRelations) => entry.logbook_types;
  const isResolver = (entry: EntryWithRelations) =>
    isStaff || (currentJobPositionId != null && typeOf(entry)?.responsible_job_position_id === currentJobPositionId);
  const isValidator = (entry: EntryWithRelations) =>
    isStaff ||
    (currentJobPositionId != null &&
      !!typeOf(entry)?.requires_supervisor_validation &&
      typeOf(entry)?.supervisor_job_position_id === currentJobPositionId);
  // Permite editar la bitácora al perfil interesado (responsable, reportante o
  // staff) sin importar el estado, incluso si ya está validada.
  const canEditEntry = (entry: EntryWithRelations) =>
    isStaff || isResolver(entry) || entry.reported_by === profile?.id;

  const filtered = useMemo(() => {
    return entries.filter((e) => {
      if (clientFilter !== ALL && e.client_id !== clientFilter) return false;
      if (typeFilter !== ALL && e.logbook_type_id !== typeFilter) return false;
      if (statusFilter !== ALL && e.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        const hay = `${e.description ?? ""} ${e.title ?? ""} ${clientsMap.get(e.client_id) ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, clientFilter, typeFilter, statusFilter, search, clientsMap]);

  const grouped = useMemo(() => {
    const map = new Map<string, EntryWithRelations[]>();
    for (const e of filtered) {
      const arr = map.get(e.logbook_type_id) ?? [];
      arr.push(e);
      map.set(e.logbook_type_id, arr);
    }
    return [...map.entries()]
      .map(([typeId, groupEntries]) => ({
        type: logbookTypes.find((t) => t.id === typeId) ?? null,
        entries: groupEntries,
      }))
      .sort((a, b) => (a.type?.name ?? "Sin tipo").localeCompare(b.type?.name ?? "Sin tipo"));
  }, [filtered, logbookTypes]);

  const fetchMaterials = async (entryId: string) => {
    const { data } = await supabase
      .from("logbook_entry_materials")
      .select("quantity_used, inventory_items(name)")
      .eq("logbook_entry_id", entryId);
    return ((data as { quantity_used: number; inventory_items: { name: string } | null }[] | null) ?? []).map(
      (m) => ({ name: m.inventory_items?.name ?? "—", quantity: Number(m.quantity_used) })
    );
  };

  const openDetail = async (entry: EntryWithRelations) => {
    setDetailTarget(entry);
    setDetailMaterials(await fetchMaterials(entry.id));
  };

  const sendReport = async (clientId: string) => {
    if (clientId === ALL) {
      toast.error("Selecciona un cliente para enviar el informe");
      return;
    }
    setSendingReport(true);
    const { data: sessionData } = await supabase.auth.getSession();
    const { data, error } = await supabase.functions.invoke("send-logbook-report-email", {
      body: { client_id: clientId },
      headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
    });
    setSendingReport(false);
    if (error) {
      toast.error("No se pudo enviar el informe", { description: error.message });
      return;
    }
    const sent = (data as { sent?: number } | null)?.sent ?? 0;
    if (sent > 0) {
      toast.success(`Informe enviado al cliente (${sent} pendiente(s))`);
    } else {
      toast.info("No hay pendientes vencidos para enviar en este momento");
    }
    fetchEntries();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("logbook_entries").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
      return;
    }
    toast.success("Bitácora eliminada");
    setDeleteTarget(null);
    fetchEntries();
  };

  const buildPdfEntry = async (entry: EntryWithRelations): Promise<LogbookPdfEntry> => ({
    entry,
    typeName: typeOf(entry)?.name ?? "—",
    clientName: clientsMap.get(entry.client_id) ?? entry.clients?.name ?? "—",
    clientPhotoUrl: clientPhotoMap.get(entry.client_id) ?? null,
    materials: await fetchMaterials(entry.id),
  });

  const downloadEntryPdf = async (entry: EntryWithRelations, preview = false) => {
    setPdfBusy(true);
    try {
      await runPdfAction(async () => generateLogbookReportPdf(await buildPdfEntry(entry), companyProfile), preview);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: (err as Error).message });
    }
    setPdfBusy(false);
  };

  const downloadSummaryPdf = async (preview = false) => {
    if (filtered.length === 0) {
      toast.error("No hay bitácoras para el resumen");
      return;
    }
    setPdfBusy(true);
    try {
      const items = await Promise.all(filtered.map(buildPdfEntry));
      await runPdfAction(() => generateLogbookReportSummaryPdf(items, companyProfile), preview);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: (err as Error).message });
    }
    setPdfBusy(false);
  };

  // Informe consolidado por cliente: PDF con todas las bitácoras del cliente
  // seleccionado en el selector de informe, sin aplicar los filtros de la tabla.
  const downloadClientReport = async (clientId: string, preview = false) => {
    if (clientId === ALL) {
      toast.error("Selecciona un cliente para el informe consolidado");
      return;
    }
    const clientEntries = entries.filter((e) => e.client_id === clientId);
    if (clientEntries.length === 0) {
      toast.info("Este cliente no tiene bitácoras registradas");
      return;
    }
    setPdfBusy(true);
    try {
      const items = await Promise.all(clientEntries.map(buildPdfEntry));
      const clientName = clientsMap.get(clientId) ?? "Cliente";
      await runPdfAction(() => generateLogbookReportSummaryPdf(
        items,
        companyProfile,
        `${clientName} — ${new Date().toLocaleDateString("es-CO")}`
      ), preview);
    } catch (err) {
      toast.error("No se pudo generar el PDF", { description: (err as Error).message });
    }
    setPdfBusy(false);
  };

  const statusLabel = (entry: EntryWithRelations) => {
    if (
      entry.status === "resuelta" &&
      typeOf(entry)?.requires_supervisor_validation &&
      !entry.validated_at
    ) {
      return "Resuelta · pend. validar";
    }
    return LOGBOOK_STATUS_LABELS[entry.status as LogbookEntryStatus] ?? entry.status;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <NotebookPen className="h-6 w-6 text-module" />
            Bitácora
          </h1>
          <p className="text-sm text-muted-foreground">
            Novedades y necesidades por cliente, con evidencia, resolución por cargo y validación.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => downloadSummaryPdf()} disabled={pdfBusy || filtered.length === 0}>
            <FileDown className="h-4 w-4" />
            Resumen PDF
          </Button>
          <Button variant="outline" size="sm" onClick={() => downloadSummaryPdf(true)} disabled={pdfBusy || filtered.length === 0}>
            <Eye className="h-4 w-4" />
            Ver
          </Button>
          {canCreate && (
            <Button size="sm" onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" />
              Nueva bitácora
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3 rounded-lg border border-border bg-card p-3">
        <div className="space-y-1">
          <Label className="text-xs">Cliente</Label>
          <Select value={clientFilter} onValueChange={setClientFilter}>
            <SelectTrigger className="h-9 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Tipo</Label>
          <Select value={typeFilter} onValueChange={setTypeFilter}>
            <SelectTrigger className="h-9 w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {logbookTypes.map((t) => (
                <SelectItem key={t.id} value={t.id}>
                  {t.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label className="text-xs">Estado</Label>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="h-9 w-40">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Todos</SelectItem>
              {(Object.keys(LOGBOOK_STATUS_LABELS) as LogbookEntryStatus[]).map((s) => (
                <SelectItem key={s} value={s}>
                  {LOGBOOK_STATUS_LABELS[s]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="min-w-[200px] flex-1 space-y-1">
          <Label className="text-xs">Buscar</Label>
          <Input
            placeholder="Descripción o cliente..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-9"
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 rounded-lg border border-dashed border-border bg-module-soft p-3">
        <div className="flex items-center gap-2">
          <Send className="h-4 w-4 text-module" />
          <span className="text-sm font-medium">Informe por correo</span>
        </div>
        <Select value={reportClientId} onValueChange={setReportClientId}>
          <SelectTrigger className="h-9 w-56">
            <SelectValue placeholder="Cliente del informe" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL}>Selecciona un cliente</SelectItem>
            {clients.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button size="sm" onClick={() => sendReport(reportClientId)} disabled={sendingReport || reportClientId === ALL}>
          {sendingReport ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Enviar informe ahora
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => downloadClientReport(reportClientId)}
          disabled={pdfBusy || reportClientId === ALL}
        >
          {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
          Informe consolidado PDF
        </Button>
        <Button
          variant="outline"
          size="sm"
          onClick={() => downloadClientReport(reportClientId, true)}
          disabled={pdfBusy || reportClientId === ALL}
        >
          {pdfBusy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
          Ver
        </Button>
        <div className="flex items-center gap-2">
          <Switch checked={false} disabled aria-label="WhatsApp próximamente" />
          <span className="text-xs text-muted-foreground">WhatsApp (próximamente)</span>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : filtered.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay bitácoras que coincidan con el filtro.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10" />
              <TableHead className="w-[40%]">Descripción</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Reportada</TableHead>
              <TableHead>Estado</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {grouped.map(({ type, entries: groupEntries }) => (
              <Fragment key={type?.id ?? "sin-tipo"}>
                <TableRow className="bg-module-soft hover:bg-module-soft">
                  <TableCell colSpan={5} className="py-2 font-semibold text-module">
                    {type?.name ?? "Sin tipo"}
                    <span className="ml-2 text-xs font-normal text-muted-foreground">
                      ({groupEntries.length})
                    </span>
                  </TableCell>
                </TableRow>
                {groupEntries.map((entry) => {
                  const t = typeOf(entry);
                  return (
                    <TableRow key={entry.id}>
                      <TableCell>
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8">
                              <MoreVertical className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start">
                            <DropdownMenuItem onClick={() => openDetail(entry)}>
                              <Eye className="h-4 w-4" />
                              Ver detalle
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadEntryPdf(entry)} disabled={pdfBusy}>
                              <FileDown className="h-4 w-4" />
                              Descargar PDF
                            </DropdownMenuItem>
                            <DropdownMenuItem onClick={() => downloadEntryPdf(entry, true)} disabled={pdfBusy}>
                              <Eye className="h-4 w-4" />
                              Ver PDF
                            </DropdownMenuItem>
                            {canEditEntry(entry) && (
                              <DropdownMenuItem onClick={() => setEditTarget(entry)}>
                                <Pencil className="h-4 w-4" />
                                Editar
                              </DropdownMenuItem>
                            )}
                            {entry.status === "pendiente" && isResolver(entry) && (
                              <DropdownMenuItem onClick={() => setResolveTarget(entry)}>
                                <CheckCircle2 className="h-4 w-4" />
                                Resolver
                              </DropdownMenuItem>
                            )}
                            {entry.status === "resuelta" &&
                              t?.requires_supervisor_validation &&
                              !entry.validated_at &&
                              isValidator(entry) && (
                                <DropdownMenuItem onClick={() => setValidateTarget(entry)}>
                                  <BadgeCheck className="h-4 w-4" />
                                  Validar
                                </DropdownMenuItem>
                              )}
                            {canDelete && (
                              <>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                  className="text-destructive focus:text-destructive"
                                  onClick={() => setDeleteTarget(entry)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                  Eliminar
                                </DropdownMenuItem>
                              </>
                            )}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                      <TableCell>
                        <p className="line-clamp-2 text-sm">
                          {entry.description || entry.title || "Sin descripción"}
                        </p>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {clientsMap.get(entry.client_id) ?? entry.clients?.name ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(entry.reported_at).toLocaleDateString("es-CO")}
                      </TableCell>
                      <TableCell>
                        <Badge variant={statusVariant[entry.status as LogbookEntryStatus] ?? "secondary"}>
                          {statusLabel(entry)}
                        </Badge>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </Fragment>
            ))}
          </TableBody>
        </Table>
      )}

      <LogbookEntryFormDialog
        open={createOpen || !!editTarget}
        onOpenChange={(open) => {
          if (!open) {
            setCreateOpen(false);
            setEditTarget(null);
          }
        }}
        clients={clients}
        logbookTypes={logbookTypes}
        onCreated={fetchEntries}
        inventorySubtractionAllowed={currentAffectsInventory !== false}
        editingEntry={editTarget}
      />

      <ResolveLogbookDialog
        open={!!resolveTarget}
        onOpenChange={(open) => !open && setResolveTarget(null)}
        entry={resolveTarget}
        logbookType={resolveTarget ? typeOf(resolveTarget) : null}
        onResolved={fetchEntries}
      />

      <ValidateLogbookDialog
        open={!!validateTarget}
        onOpenChange={(open) => !open && setValidateTarget(null)}
        entry={validateTarget}
        logbookType={validateTarget ? typeOf(validateTarget) : null}
        onReviewed={fetchEntries}
      />

      <Dialog open={!!detailTarget} onOpenChange={(open) => !open && setDetailTarget(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{detailTarget?.description || detailTarget?.title || "Novedad"}</DialogTitle>
            <DialogDescription>
              {detailTarget ? `${clientsMap.get(detailTarget.client_id) ?? detailTarget.clients?.name ?? "—"} · ${typeOf(detailTarget)?.name ?? "—"}` : ""}
            </DialogDescription>
          </DialogHeader>
          {detailTarget && (
            <div className="space-y-4 text-sm">
              <div className="flex flex-wrap gap-2">
                <Badge variant={statusVariant[detailTarget.status as LogbookEntryStatus] ?? "secondary"}>
                  {statusLabel(detailTarget)}
                </Badge>
                <span className="text-muted-foreground">
                  Reportada: {new Date(detailTarget.reported_at).toLocaleString("es-CO")}
                </span>
              </div>
              {detailTarget.description && (
                <div>
                  <p className="text-xs font-medium uppercase text-muted-foreground">Descripción</p>
                  <p className="whitespace-pre-wrap">{detailTarget.description}</p>
                </div>
              )}
              <EvidencePreview label="Evidencia antes" url={detailTarget.evidence_before_url} type={detailTarget.evidence_before_type} />
              {detailTarget.resolution_description && (
                <div className="rounded-lg border border-module-border bg-module-soft p-3">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Solución</p>
                  <p className="whitespace-pre-wrap">{detailTarget.resolution_description}</p>
                  {detailTarget.resolved_at && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Resuelta: {new Date(detailTarget.resolved_at).toLocaleString("es-CO")}
                    </p>
                  )}
                </div>
              )}
              {detailMaterials.length > 0 && (
                <div>
                  <p className="text-xs font-medium uppercase text-muted-foreground">Materiales usados</p>
                  <ul className="mt-1 space-y-0.5">
                    {detailMaterials.map((m, i) => (
                      <li key={i}>
                        {m.name} — <strong>{m.quantity}</strong>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
              <EvidencePreview label="Evidencia después" url={detailTarget.evidence_after_url} type={detailTarget.evidence_after_type} />
              {detailTarget.supervisor_comments && (
                <div className="rounded-lg border border-module-border bg-module-soft p-3">
                  <p className="text-xs font-medium uppercase text-muted-foreground">Comentarios del supervisor</p>
                  <p className="whitespace-pre-wrap">{detailTarget.supervisor_comments}</p>
                  {detailTarget.validated_at && (
                    <p className="mt-1 text-xs text-muted-foreground">
                      Validada: {new Date(detailTarget.validated_at).toLocaleString("es-CO")}
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar bitácora?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{deleteTarget?.description || deleteTarget?.title || "la novedad"}" y los materiales registrados.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function EvidencePreview({
  label,
  url,
  type,
}: {
  label: string;
  url: string | null;
  type: string | null;
}) {
  if (!url) return null;
  return (
    <div>
      <p className="text-xs font-medium uppercase text-muted-foreground">{label}</p>
      {type === "video" ? (
        <video src={url} controls className="mt-1 h-48 rounded-lg border border-module-border bg-black object-contain" />
      ) : (
        <img src={url} alt={label} className="mt-1 h-48 rounded-lg border border-module-border object-cover" />
      )}
    </div>
  );
}

export default Logbook;
