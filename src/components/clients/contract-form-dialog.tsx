import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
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
import { SignContractDialog } from "@/components/clients/sign-contract-dialog";
import { amountToWordsCOP } from "@/lib/number-to-words";
import { copyToClipboard } from "@/lib/utils";
import { Loader2, Plus, PenLine, CheckCircle2, X, FileText, Link2, Copy, UploadCloud, ScanLine, ExternalLink } from "lucide-react";
import {
  DAYS_OF_WEEK,
  type Client,
  type ClientContract,
  type ClientContractService,
  type ContractAddonOption,
  type ContractTemplate,
  type ContractType,
  type JobPosition,
  type ScheduleEntry,
  type ServiceCosting,
  type ServiceType,
} from "@/lib/types";

const schema = z.object({
  contract_type_id: z.string().min(1, "Selecciona el tipo de contrato"),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  staff_count: z.string().optional(),
  monthly_rate: z.string().optional(),
  billing_terms: z.string().optional(),
  status: z.enum(["vigente", "vencido", "terminado"]),
  notes: z.string().optional(),
  custom_clause_text: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface ServiceLine {
  key: string;
  service_type_id: string;
  staff_count: string;
  unit_rate: string;
  shift_start_time: string;
  shift_end_time: string;
  days_of_week: string[];
}

interface ContractFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: Client | null;
  contract?: ClientContract | null;
  onSaved: () => void;
}

const NONE = "none";

export function ContractFormDialog({ open, onOpenChange, client, contract, onSaved }: ContractFormDialogProps) {
  const { companyProfile } = useCompanyProfile();
  const [submitting, setSubmitting] = useState(false);
  const [addonOptions, setAddonOptions] = useState<ContractAddonOption[]>([]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [newAddonName, setNewAddonName] = useState("");
  const [creatingAddon, setCreatingAddon] = useState(false);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [costing, setCosting] = useState<ServiceCosting[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [serviceLines, setServiceLines] = useState<ServiceLine[]>([]);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [currentContract, setCurrentContract] = useState<ClientContract | null | undefined>(contract);
  const [legalRepDepartmentName, setLegalRepDepartmentName] = useState("");
  const [legalRepCityName, setLegalRepCityName] = useState("");
  const [linkGenerating, setLinkGenerating] = useState(false);
  const [scannedPdfUploading, setScannedPdfUploading] = useState(false);
  const [scannedPdfUrl, setScannedPdfUrl] = useState<string | null>(contract?.scanned_pdf_url ?? null);
  const isEdit = !!contract;

  const costingMap = useMemo(
    () => new Map(costing.map((c) => [c.service_type_id, c.monthly_rate])),
    [costing]
  );

  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);

  useEffect(() => {
    setCurrentContract(contract);
    setScannedPdfUrl(contract?.scanned_pdf_url ?? null);
  }, [contract]);

  useEffect(() => {
    setLegalRepDepartmentName("");
    setLegalRepCityName("");
    if (client?.legal_rep_department_id) {
      supabase
        .from("departments")
        .select("name")
        .eq("id", client.legal_rep_department_id)
        .maybeSingle()
        .then(({ data }) => setLegalRepDepartmentName(data?.name ?? ""));
    }
    if (client?.legal_rep_city_id) {
      supabase
        .from("cities")
        .select("name")
        .eq("id", client.legal_rep_city_id)
        .maybeSingle()
        .then(({ data }) => setLegalRepCityName(data?.name ?? ""));
    }
  }, [client?.legal_rep_department_id, client?.legal_rep_city_id]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      contract_type_id: contract?.contract_type_id ?? "",
      start_date: contract?.start_date ?? "",
      end_date: contract?.end_date ?? "",
      staff_count: contract?.staff_count != null ? String(contract.staff_count) : "",
      monthly_rate: contract?.monthly_rate != null ? String(contract.monthly_rate) : "",
      billing_terms: contract?.billing_terms ?? "",
      status: contract?.status ?? "vigente",
      notes: contract?.notes ?? "",
      custom_clause_text: contract?.custom_clause_text ?? "",
    },
  });

  const fetchAddonOptions = async () => {
    const { data } = await supabase
      .from("contract_addon_options")
      .select("*")
      .eq("status", "activo")
      .order("name");
    setAddonOptions(data ?? []);
  };

  useEffect(() => {
    if (!open) return;
    fetchAddonOptions();
    supabase
      .from("contract_types")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to", "cliente")
      .order("name")
      .then(({ data }) => setContractTypes(data ?? []));
    supabase
      .from("contract_templates")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to", "cliente")
      .order("name")
      .then(({ data }) => setTemplates(data ?? []));
    supabase
      .from("service_types")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setServiceTypes(data ?? []));
    supabase
      .from("job_positions")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setJobPositions(data ?? []));
    supabase
      .from("service_costing")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to_payroll", false)
      .then(({ data }) => setCosting(data ?? []));
    if (contract) {
      supabase
        .from("contract_addons")
        .select("addon_id")
        .eq("contract_id", contract.id)
        .then(({ data }) => setSelectedAddons((data ?? []).map((r) => r.addon_id)));
      supabase
        .from("client_contract_services")
        .select("*")
        .eq("contract_id", contract.id)
        .then(({ data }) =>
          setServiceLines(
            ((data ?? []) as ClientContractService[]).map((row) => ({
              key: row.id,
              service_type_id: row.service_type_id,
              staff_count: String(row.staff_count),
              unit_rate: String(row.unit_rate ?? costingMap.get(row.service_type_id) ?? 0),
              shift_start_time: row.shift_start_time ?? "",
              shift_end_time: row.shift_end_time ?? "",
              days_of_week: row.days_of_week ?? [],
            }))
          )
        );
    } else {
      setSelectedAddons([]);
      setServiceLines([]);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, contract?.id]);

  const selectedTypeId = form.watch("contract_type_id");
  const selectedType = contractTypes.find((t) => t.id === selectedTypeId);
  // With no type selected, show every scope field as before (non-breaking default behavior).
  const scope = selectedType ?? {
    requires_staff_count: true,
    requires_shift_times: true,
    requires_days_of_week: true,
    requires_monthly_rate: true,
    requires_billing_terms: true,
  };

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  };

  const handleCreateAddon = async () => {
    if (!newAddonName.trim()) return;
    setCreatingAddon(true);
    const { data, error } = await supabase
      .from("contract_addon_options")
      .insert({ name: newAddonName.trim() })
      .select()
      .single();
    setCreatingAddon(false);
    if (error) {
      toast.error("No se pudo crear el valor agregado", { description: error.message });
      return;
    }
    setAddonOptions((prev) => [...prev, data].sort((a, b) => a.name.localeCompare(b.name)));
    setSelectedAddons((prev) => [...prev, data.id]);
    setNewAddonName("");
  };

  const addServiceLine = () => {
    setServiceLines((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        service_type_id: "",
        staff_count: "1",
        unit_rate: "0",
        shift_start_time: "",
        shift_end_time: "",
        days_of_week: [],
      },
    ]);
  };

  const updateServiceLine = (key: string, patch: Partial<ServiceLine>) => {
    setServiceLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
  };

  // Al seleccionar un tipo de servicio con cargo asociado, propone automáticamente los días y el
  // rango de horario (unión de días, mínimo inicio / máximo fin) del cronograma maestro del cargo,
  // pero solo si la línea está vacía: nunca sobreescribe datos que el usuario ya haya capturado.
  const handleServiceTypeChange = async (key: string, serviceTypeId: string) => {
    const proposedRate = serviceTypeId ? (costingMap.get(serviceTypeId) ?? 0) : 0;
    updateServiceLine(key, { service_type_id: serviceTypeId, unit_rate: String(proposedRate) });
    if (!serviceTypeId) return;
    const serviceType = serviceTypes.find((s) => s.id === serviceTypeId);
    const jobPositionId = serviceType?.job_position_id;
    if (!jobPositionId) return;
    const line = serviceLines.find((l) => l.key === key);
    if (!line) return;
    const hasData =
      line.days_of_week.length > 0 || line.shift_start_time || line.shift_end_time;
    if (hasData) return;
    const { data: entries } = await supabase
      .from("schedule_entries")
      .select("*")
      .eq("job_position_id", jobPositionId);
    const list = (entries ?? []) as ScheduleEntry[];
    if (list.length === 0) return;
    const days = Array.from(new Set(list.flatMap((e) => e.days_of_week ?? [])));
    const startTimes = list.map((e) => e.start_time).filter((v): v is string => !!v).sort();
    const endTimes = list.map((e) => e.end_time).filter((v): v is string => !!v).sort();
    updateServiceLine(key, {
      days_of_week: days,
      shift_start_time: startTimes[0] ?? "",
      shift_end_time: endTimes[endTimes.length - 1] ?? "",
    });
  };

  const toggleServiceLineDay = (key: string, day: string) => {
    setServiceLines((prev) =>
      prev.map((line) =>
        line.key === key
          ? {
              ...line,
              days_of_week: line.days_of_week.includes(day)
                ? line.days_of_week.filter((d) => d !== day)
                : [...line.days_of_week, day],
            }
          : line
      )
    );
  };

  const removeServiceLine = (key: string) => {
    setServiceLines((prev) => prev.filter((line) => line.key !== key));
  };

  const applyTemplate = (templateId: string) => {
    const template = templates.find((t) => t.id === templateId);
    if (!template) return;
    const values = form.getValues();
    const servicesLabel = serviceLines
      .map((line) => serviceTypes.find((s) => s.id === line.service_type_id)?.name)
      .filter(Boolean)
      .join(", ");
    const replacements: Record<string, string> = {
      "{{cliente_nombre}}": client?.name ?? "",
      "{{cliente_nit}}": client?.nit ?? "",
      "{{cliente_direccion}}": client?.address ?? "",
      "{{cliente_telefono}}": client?.contact_phone || client?.contact_mobile || "",
      "{{cliente_correo}}": client?.contact_email ?? "",
      "{{cliente_representante_legal}}": client?.legal_rep_name ?? "",
      "{{cliente_representante_legal_documento}}": client?.legal_rep_document_id ?? "",
      "{{cliente_representante_legal_telefono}}": client?.legal_rep_phone ?? "",
      "{{cliente_representante_legal_departamento}}": legalRepDepartmentName,
      "{{cliente_representante_legal_ciudad}}": legalRepCityName,
      "{{empresa_nombre}}": companyProfile?.legal_name ?? "",
      "{{empresa_nit}}": companyProfile?.nit ?? "",
      "{{empresa_direccion}}": companyProfile?.address ?? "",
      "{{empresa_representante_legal}}": companyProfile?.legal_rep_name ?? "",
      "{{fecha_inicio}}": values.start_date || "",
      "{{fecha_fin}}": values.end_date || "",
      "{{servicios}}": servicesLabel,
      "{{tarifa_mensual}}": values.monthly_rate ? `$ ${Number(values.monthly_rate).toLocaleString("es-CO")} COP` : "",
      "{{tarifa_mensual_letras}}": values.monthly_rate ? amountToWordsCOP(Number(values.monthly_rate)) : "",
      "{{condiciones_facturacion}}": values.billing_terms || "",
    };
    let text = template.content;
    for (const [key, value] of Object.entries(replacements)) {
      text = text.split(key).join(value || key);
    }
    form.setValue("custom_clause_text", text);
    toast.success(`Plantilla "${template.name}" aplicada`);
  };

  const serviceLinesTotal = useMemo(
    () =>
      serviceLines.reduce((total, line) => {
        const rate = line.unit_rate ? Number(line.unit_rate) : (costingMap.get(line.service_type_id) ?? 0);
        const count = Number(line.staff_count) || 0;
        return total + rate * count;
      }, 0),
    [serviceLines, costingMap]
  );

  const serviceLinesStaffTotal = useMemo(
    () => serviceLines.reduce((total, line) => total + (Number(line.staff_count) || 0), 0),
    [serviceLines]
  );

  // Keep the monthly rate always in sync with the sum of (quantity × tariff) of every contracted
  // service line — it's a fully computed, read-only field now.
  useEffect(() => {
    form.setValue("monthly_rate", String(serviceLinesTotal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceLinesTotal]);

  // Keep the pledged staff count always in sync with the sum of quantities of every contracted
  // service line — it's a fully computed, read-only field now.
  useEffect(() => {
    form.setValue("staff_count", String(serviceLinesStaffTotal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceLinesStaffTotal]);

  // Crea automáticamente un acta de entrega en borrador cuando el contrato recién creado
  // incluye valores agregados vinculados a una categoría de inventario "aplica contratos
  // de clientes", precargando los ítems de esas categorías para que se complete luego.
  const maybeCreateDraftDeliveryAct = async (contractId: string, clientId: string) => {
    const linked = addonOptions.filter((a) => selectedAddons.includes(a.id) && a.inventory_category_id);
    if (linked.length === 0) return;
    const categoryIds = Array.from(
      new Set(linked.map((a) => a.inventory_category_id).filter((c): c is string => !!c))
    );
    const { data: existing } = await supabase
      .from("client_delivery_acts")
      .select("id")
      .eq("contract_id", contractId)
      .eq("kind", "entrega")
      .eq("status", "borrador")
      .maybeSingle();
    if (existing) return;
    const { count } = await supabase.from("client_delivery_acts").select("*", { count: "exact", head: true });
    const seq = (count ?? 0) + 1;
    const actNumber = `ACTA-${new Date().getFullYear()}-${String(seq).padStart(4, "0")}`;
    const { data: act, error } = await supabase
      .from("client_delivery_acts")
      .insert({ act_number: actNumber, kind: "entrega", client_id: clientId, contract_id: contractId, status: "borrador" })
      .select("*")
      .maybeSingle();
    if (error || !act) return;
    const { data: invItems } = await supabase
      .from("inventory_items")
      .select("*")
      .in("category_id", categoryIds)
      .order("name");
    const rows = ((invItems ?? []) as { id: string; name: string }[]).map((it) => ({
      act_id: act.id,
      inventory_item_id: it.id,
      description: it.name,
      quantity: 1,
    }));
    if (rows.length > 0) await supabase.from("client_delivery_act_items").insert(rows);
  };

  const handleScannedPdfUpload = async (file: File) => {
    if (!currentContract?.id) {
      toast.error("Guarda primero el contrato", {
        description: "Crea el contrato para poder adjuntar el PDF escaneado.",
      });
      return;
    }
    if (file.type !== "application/pdf") {
      toast.error("Archivo no válido", { description: "Solo se permiten archivos PDF." });
      return;
    }
    setScannedPdfUploading(true);
    try {
      const objectPath = `contracts-scanned/${currentContract.id}/${crypto.randomUUID()}.pdf`;
      const { error: uploadErr } = await supabase.storage
        .from("documents")
        .upload(objectPath, file, { contentType: "application/pdf", upsert: false });
      if (uploadErr) throw uploadErr;
      const { data: urlData } = supabase.storage.from("documents").getPublicUrl(objectPath);
      const url = urlData.publicUrl;
      const { error: updateErr } = await supabase
        .from("client_contracts")
        .update({ scanned_pdf_url: url })
        .eq("id", currentContract.id);
      if (updateErr) throw updateErr;
      setScannedPdfUrl(url);
      setCurrentContract({ ...currentContract, scanned_pdf_url: url });
      toast.success("Contrato escaneado cargado", {
        description: "El PDF escaneado se adjuntó al contrato.",
      });
      onSaved();
    } catch (err) {
      toast.error("No se pudo cargar el PDF escaneado", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setScannedPdfUploading(false);
    }
  };

  const handleRemoveScannedPdf = async () => {
    if (!currentContract?.id) return;
    setScannedPdfUploading(true);
    try {
      const { error: updateErr } = await supabase
        .from("client_contracts")
        .update({ scanned_pdf_url: null })
        .eq("id", currentContract.id);
      if (updateErr) throw updateErr;
      setScannedPdfUrl(null);
      setCurrentContract({ ...currentContract, scanned_pdf_url: null });
      toast.success("PDF escaneado retirado");
      onSaved();
    } catch (err) {
      toast.error("No se pudo retirar el PDF escaneado", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setScannedPdfUploading(false);
    }
  };

  const onSubmit = async (values: FormValues) => {
    if (!client) return;
    setSubmitting(true);
    const payload = {
      client_id: client.id,
      contract_type_id: values.contract_type_id || null,
      start_date: values.start_date,
      end_date: values.end_date || null,
      staff_count: scope.requires_staff_count && values.staff_count ? Number(values.staff_count) : null,
      monthly_rate: scope.requires_monthly_rate && values.monthly_rate ? Number(values.monthly_rate) : null,
      billing_terms: scope.requires_billing_terms ? values.billing_terms || null : null,
      status: values.status,
      notes: values.notes || null,
      custom_clause_text: values.custom_clause_text || null,
    };

    const { data: savedContract, error } = currentContract
      ? await supabase.from("client_contracts").update(payload).eq("id", currentContract.id).select().single()
      : await supabase.from("client_contracts").insert(payload).select().single();

    if (error || !savedContract) {
      setSubmitting(false);
      toast.error("No se pudo guardar el contrato", { description: error?.message });
      return;
    }

    // Sync selected value-added options against the join table.
    await supabase.from("contract_addons").delete().eq("contract_id", savedContract.id);
    if (selectedAddons.length > 0) {
      await supabase
        .from("contract_addons")
        .insert(selectedAddons.map((addon_id) => ({ contract_id: savedContract.id, addon_id })));
    }

    if (!currentContract) {
      await maybeCreateDraftDeliveryAct(savedContract.id, client.id);
    }

    // Sync contracted service lines, snapshotting the unit rate at save time.
    await supabase.from("client_contract_services").delete().eq("contract_id", savedContract.id);
    const validLines = serviceLines.filter((line) => line.service_type_id);
    if (validLines.length > 0) {
      await supabase.from("client_contract_services").insert(
        validLines.map((line) => ({
          contract_id: savedContract.id,
          service_type_id: line.service_type_id,
          staff_count: Number(line.staff_count) || 0,
          unit_rate: line.unit_rate ? Number(line.unit_rate) : (costingMap.get(line.service_type_id) ?? 0),
          shift_start_time: scope.requires_shift_times ? line.shift_start_time || null : null,
          shift_end_time: scope.requires_shift_times ? line.shift_end_time || null : null,
          days_of_week: scope.requires_days_of_week ? line.days_of_week : [],
        }))
      );
    }

    const wasNew = !currentContract;
    setSubmitting(false);
    setCurrentContract(savedContract);
    toast.success(wasNew ? "Contrato creado" : "Contrato actualizado");
    onSaved();
    if (wasNew) {
      // Keep the dialog open right after creation so the user can immediately sign it if desired.
      return;
    }
    onOpenChange(false);
  };

  const isSigned = !!currentContract?.company_rep_signature_data || !!currentContract?.counterpart_signature_data;

  const handleGenerateLink = async () => {
    if (!currentContract?.id) return;
    setLinkGenerating(true);
    let token = currentContract.public_token;
    if (!token) {
      token = crypto.randomUUID();
      const { error } = await supabase
        .from("client_contracts")
        .update({ public_token: token })
        .eq("id", currentContract.id);
      if (error) {
        setLinkGenerating(false);
        toast.error("No se pudo generar el enlace", { description: error.message });
        return;
      }
      setCurrentContract({ ...currentContract, public_token: token });
    }
    const url = `${window.location.origin}/#/firma-cliente/${token}`;
    const ok = await copyToClipboard(url);
    setLinkGenerating(false);
    if (ok) toast.success("Enlace copiado", { description: url });
    else toast.error("No se pudo copiar", { description: url });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar contrato" : "Nueva proforma de contrato"}</DialogTitle>
          <DialogDescription>
            {client ? `Contrato con ${client.name}. ` : ""}Estos datos se sugieren automáticamente al crear una
            nueva asignación para este cliente, pero se pueden editar libremente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>
                Tipo de contrato <span className="text-destructive">*</span>
              </Label>
              <Select
                value={form.watch("contract_type_id")}
                onValueChange={(v) => form.setValue("contract_type_id", v, { shouldValidate: true })}
              >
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
              {form.formState.errors.contract_type_id && (
                <p className="text-xs text-destructive">{form.formState.errors.contract_type_id.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="contract_number">Número de contrato</Label>
              <Input
                id="contract_number"
                disabled
                value={currentContract?.contract_number ?? "Se generará automáticamente al guardar"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="start_date">Fecha inicio</Label>
              <Input id="start_date" type="date" {...form.register("start_date")} />
              {form.formState.errors.start_date && (
                <p className="text-xs text-destructive">{form.formState.errors.start_date.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="end_date">Fecha fin</Label>
              <Input id="end_date" type="date" {...form.register("end_date")} />
            </div>
            <div className="space-y-2">
              <Label>Estado</Label>
              <Select
                value={form.watch("status")}
                onValueChange={(v) => form.setValue("status", v as FormValues["status"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="vigente">Vigente</SelectItem>
                  <SelectItem value="vencido">Vencido</SelectItem>
                  <SelectItem value="terminado">Terminado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <Label>Servicios contratados</Label>
              <Button type="button" size="sm" variant="outline" onClick={addServiceLine}>
                <Plus className="h-3.5 w-3.5" />
                Agregar servicio
              </Button>
            </div>
            {serviceLines.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Agrega los tipos de servicio solicitados, con la cantidad de personas requeridas.
              </p>
            ) : (
              <div className="space-y-2">
                {serviceLines.map((line) => {
                  const rate = line.unit_rate ? Number(line.unit_rate) : (costingMap.get(line.service_type_id) ?? 0);
                  const count = Number(line.staff_count) || 0;
                  const serviceType = line.service_type_id
                    ? serviceTypes.find((s) => s.id === line.service_type_id)
                    : null;
                  const associatedPositionName = serviceType?.job_position_id
                    ? jobPositionsMap.get(serviceType.job_position_id)
                    : null;
                  return (
                    <div key={line.key} className="space-y-2 rounded-md bg-muted/40 p-2">
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[160px] flex-1 space-y-1">
                          <Label className="text-xs text-muted-foreground">Tipo de servicio</Label>
                          <Select
                            value={line.service_type_id || NONE}
                            onValueChange={(v) => handleServiceTypeChange(line.key, v === NONE ? "" : v)}
                          >
                            <SelectTrigger className="h-8 text-sm">
                              <SelectValue placeholder="Selecciona el servicio" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>Sin definir</SelectItem>
                              {serviceTypes.map((s) => (
                                <SelectItem key={s.id} value={s.id}>
                                  {s.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {associatedPositionName && (
                            <p className="text-xs text-muted-foreground">
                              Cargo asociado: {associatedPositionName}
                            </p>
                          )}
                        </div>
                        <div className="w-28 space-y-1">
                          <Label className="text-xs text-muted-foreground">Cantidad</Label>
                          <Input
                            type="number"
                            min="0"
                            className="h-8 text-sm"
                            value={line.staff_count}
                            onChange={(e) => updateServiceLine(line.key, { staff_count: e.target.value })}
                          />
                        </div>
                        <div className="w-32 space-y-1">
                          <Label className="text-xs text-muted-foreground">Tarifa unitaria</Label>
                          <Input
                            type="number"
                            min="0"
                            className="h-8 text-sm"
                            value={line.unit_rate}
                            onChange={(e) => updateServiceLine(line.key, { unit_rate: e.target.value })}
                          />
                        </div>
                        <div className="w-32 space-y-1">
                          <Label className="text-xs text-muted-foreground">Subtotal</Label>
                          <div className="flex h-8 items-center rounded-md border border-input bg-muted px-2 text-sm font-medium">
                            $ {(rate * count).toLocaleString("es-CO")}
                          </div>
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => removeServiceLine(line.key)}
                        >
                          <X className="h-3.5 w-3.5" />
                        </Button>
                      </div>

                      {(scope.requires_shift_times || scope.requires_days_of_week) && (
                        <div className="flex flex-wrap items-end gap-3 border-t border-border/60 pt-2">
                          {scope.requires_shift_times && (
                            <>
                              <div className="w-32 space-y-1">
                                <Label className="text-xs text-muted-foreground">Hora inicio</Label>
                                <Input
                                  type="time"
                                  className="h-8 text-sm"
                                  value={line.shift_start_time}
                                  onChange={(e) =>
                                    updateServiceLine(line.key, { shift_start_time: e.target.value })
                                  }
                                />
                              </div>
                              <div className="w-32 space-y-1">
                                <Label className="text-xs text-muted-foreground">Hora fin</Label>
                                <Input
                                  type="time"
                                  className="h-8 text-sm"
                                  value={line.shift_end_time}
                                  onChange={(e) => updateServiceLine(line.key, { shift_end_time: e.target.value })}
                                />
                              </div>
                            </>
                          )}
                          {scope.requires_days_of_week && (
                            <div className="flex-1 space-y-1">
                              <Label className="text-xs text-muted-foreground">Días de la semana</Label>
                              <div className="flex flex-wrap gap-2">
                                {DAYS_OF_WEEK.map((day) => (
                                  <label key={day.value} className="flex items-center gap-1 text-xs">
                                    <Checkbox
                                      className="h-3.5 w-3.5"
                                      checked={line.days_of_week.includes(day.value)}
                                      onCheckedChange={() => toggleServiceLineDay(line.key, day.value)}
                                    />
                                    {day.label}
                                  </label>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
            {scope.requires_monthly_rate && (
              <div className="space-y-1 rounded-md bg-primary/10 px-3 py-2 text-primary">
                <div className="flex items-center justify-between text-sm font-medium">
                  <span>Tarifa mensual total (COP)</span>
                  <span>$ {serviceLinesTotal.toLocaleString("es-CO")}</span>
                </div>
                {serviceLinesTotal > 0 && (
                  <p className="text-xs font-medium uppercase text-primary/80">
                    {amountToWordsCOP(serviceLinesTotal)}
                  </p>
                )}
              </div>
            )}
            {scope.requires_staff_count && (
              <div className="space-y-1">
                <Label htmlFor="staff_count">Cantidad de personal pactado</Label>
                <Input id="staff_count" disabled value={form.watch("staff_count") || "0"} />
                <p className="text-xs text-muted-foreground">
                  Se calcula automáticamente sumando la cantidad de cada servicio contratado.
                </p>
              </div>
            )}
          </div>

          <div className="space-y-2 rounded-lg border border-border p-3">
            <Label>Valores agregados</Label>
            {addonOptions.length === 0 ? (
              <p className="text-xs text-muted-foreground">Aún no hay valores agregados registrados.</p>
            ) : (
              <div className="flex flex-wrap gap-3">
                {addonOptions.map((addon) => (
                  <label key={addon.id} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={selectedAddons.includes(addon.id)}
                      onCheckedChange={() => toggleAddon(addon.id)}
                    />
                    {addon.name}
                  </label>
                ))}
              </div>
            )}
            <div className="flex gap-2 pt-1">
              <Input
                placeholder="Nuevo valor agregado (ej. Supervisión nocturna)"
                value={newAddonName}
                onChange={(e) => setNewAddonName(e.target.value)}
                className="h-8 text-sm"
              />
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={creatingAddon || !newAddonName.trim()}
                onClick={handleCreateAddon}
              >
                {creatingAddon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                Agregar
              </Button>
            </div>
          </div>

          {scope.requires_billing_terms && (
            <div className="space-y-2">
              <Label htmlFor="billing_terms">Condiciones de facturación</Label>
              <Textarea id="billing_terms" rows={2} {...form.register("billing_terms")} />
            </div>
          )}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label htmlFor="custom_clause_text">Cláusulas particulares / texto parametrizado</Label>
              {templates.length > 0 && (
                <Select onValueChange={applyTemplate}>
                  <SelectTrigger className="h-7 w-[220px] text-xs">
                    <FileText className="h-3.5 w-3.5" />
                    <SelectValue placeholder="Cargar desde plantilla" />
                  </SelectTrigger>
                  <SelectContent>
                    {templates.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
            <Textarea
              id="custom_clause_text"
              rows={5}
              placeholder="Redacta aquí condiciones específicas de este contrato que se incluirán en el PDF..."
              {...form.register("custom_clause_text")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" rows={2} {...form.register("notes")} />
          </div>

          {currentContract && (
            <div className="space-y-3 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm">
                  <PenLine className="h-4 w-4 text-muted-foreground" />
                  <span>Firmas del contrato</span>
                  {isSigned && (
                    <Badge variant="success">
                      <CheckCircle2 className="mr-1 h-3 w-3" />
                      Firmado
                    </Badge>
                  )}
                </div>
                <Button type="button" size="sm" variant="outline" onClick={() => setSignDialogOpen(true)}>
                  <PenLine className="h-3.5 w-3.5" />
                  {isSigned ? "Ver / actualizar firmas" : "Firmar contrato"}
                </Button>
              </div>
              <div className="flex items-center justify-between border-t border-border/60 pt-2">
                <div className="flex items-center gap-2 text-sm">
                  <Link2 className="h-4 w-4 text-muted-foreground" />
                  <span>Enlace de firma remota del cliente</span>
                  {currentContract.link_disabled && (
                    <Badge variant="secondary">Ya firmado</Badge>
                  )}
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  disabled={linkGenerating || currentContract.link_disabled}
                  onClick={handleGenerateLink}
                >
                  {linkGenerating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Copy className="h-3.5 w-3.5" />}
                  {currentContract.public_token ? "Copiar enlace" : "Generar enlace"}
                </Button>
              </div>
            </div>
          )}

          {currentContract && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-sm">
                  <ScanLine className="h-4 w-4 text-muted-foreground" />
                  <span>Contrato escaneado (PDF)</span>
                  {scannedPdfUrl && (
                    <Badge variant="secondary">Cargado</Badge>
                  )}
                </div>
                <input
                  type="file"
                  id="scanned-contract-input"
                  className="hidden"
                  accept="application/pdf"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleScannedPdfUpload(file);
                    e.target.value = "";
                  }}
                />
                <div className="flex gap-2">
                  {scannedPdfUrl && (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => window.open(scannedPdfUrl, "_blank", "noopener,noreferrer")}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Ver PDF
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={scannedPdfUploading}
                        onClick={handleRemoveScannedPdf}
                        className="text-destructive hover:text-destructive"
                      >
                        <X className="h-3.5 w-3.5" />
                        Quitar
                      </Button>
                    </>
                  )}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={scannedPdfUploading}
                    onClick={() => document.getElementById("scanned-contract-input")?.click()}
                  >
                    {scannedPdfUploading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <UploadCloud className="h-3.5 w-3.5" />
                    )}
                    {scannedPdfUrl ? "Reemplazar" : "Cargar PDF"}
                  </Button>
                </div>
              </div>
              <p className="text-xs text-muted-foreground">
                Adjunta un contrato físico escaneado en PDF. Funciona como contrato cargado y mantiene los mismos
                controles (tipo, fechas, estado, servicios, personal, tarifa, valores agregados y firmas) que el
                contrato generado por sistema.
              </p>
            </div>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              {currentContract ? "Cerrar" : "Cancelar"}
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {currentContract ? "Guardar cambios" : "Crear contrato"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>

      <SignContractDialog
        open={signDialogOpen}
        onOpenChange={setSignDialogOpen}
        table="client_contracts"
        contractId={currentContract?.id ?? null}
        counterpartLabel="Cliente"
        defaultCounterpartName={client?.contact_name ?? ""}
        onSigned={() => {
          onSaved();
          if (currentContract) {
            supabase
              .from("client_contracts")
              .select("*")
              .eq("id", currentContract.id)
              .single()
              .then(({ data }) => data && setCurrentContract(data));
          }
        }}
      />
    </Dialog>
  );
}
