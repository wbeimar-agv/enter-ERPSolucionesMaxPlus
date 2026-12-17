import { useEffect, useMemo, useState, useCallback } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Plus, X, Search, Check, ChevronsUpDown, AlertTriangle } from "lucide-react";
import {
  DAYS_OF_WEEK,
  type AddonDuration,
  type Client,
  type ContractAddonOption,
  type JobPosition,
  type Quote,
  type QuoteService,
  type ServiceCosting,
  type ServiceType,
} from "@/lib/types";

const schema = z.object({
  client_id: z.string().min(1, "Selecciona un cliente"),
  issue_date: z.string().min(1, "Ingresa la fecha de emisión"),
  valid_until: z.string().optional(),
  staff_count: z.string().optional(),
  monthly_rate: z.string().optional(),
  billing_terms: z.string().optional(),
  custom_clause_text: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface ServiceLine {
  key: string;
  service_type_id: string;
  job_position_id: string;
  staff_count: string;
  unit_rate: string;
  shift_start_time: string;
  shift_end_time: string;
  days_of_week: string[];
  flexible_schedule: boolean;
}

interface QuoteFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clients: Client[];
  quote?: Quote | null;
  onSaved: () => void;
}

const NONE = "none";

/** Builds a stable string snapshot of everything the client actually sees/signs, so edits that
 * don't change the signable content don't force re-signing the already-accepted quote. */
function buildSignableSnapshot(
  values: { valid_until?: string; billing_terms?: string; custom_clause_text?: string; notes?: string },
  lines: ServiceLine[],
  addonIds: string[]
): string {
  const sortedLines = [...lines]
    .filter((l) => l.service_type_id)
    .map((l) => ({
      service_type_id: l.service_type_id,
      staff_count: Number(l.staff_count) || 0,
      shift_start_time: l.flexible_schedule ? null : (l.shift_start_time || null),
      shift_end_time: l.flexible_schedule ? null : (l.shift_end_time || null),
      days_of_week: [...l.days_of_week].sort(),
      flexible_schedule: l.flexible_schedule,
    }))
    .sort((a, b) => a.service_type_id.localeCompare(b.service_type_id));
  const sortedAddons = [...addonIds].sort();
  return JSON.stringify({
    valid_until: values.valid_until || null,
    billing_terms: values.billing_terms || null,
    custom_clause_text: values.custom_clause_text || null,
    notes: values.notes || null,
    lines: sortedLines,
    addons: sortedAddons,
  });
}

export function QuoteFormDialog({ open, onOpenChange, clients, quote, onSaved }: QuoteFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [costing, setCosting] = useState<ServiceCosting[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [cargoCosts, setCargoCosts] = useState<Record<string, number>>({});
  const [serviceLines, setServiceLines] = useState<ServiceLine[]>([]);
  const [addonOptions, setAddonOptions] = useState<ContractAddonOption[]>([]);
  const [addonDurations, setAddonDurations] = useState<AddonDuration[]>([]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [originalSnapshot, setOriginalSnapshot] = useState<string>("");
  const isEdit = !!quote;

  const costingMap = useMemo(
    () => new Map(costing.map((c) => [c.service_type_id, c.monthly_rate])),
    [costing]
  );
  const durationsMap = useMemo(() => new Map(addonDurations.map((d) => [d.id, d.name])), [addonDurations]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((j) => [j.id, j])), [jobPositions]);

  /** Costo mensual de un cargo (hoja de costeo más reciente con recargos). */
  const cargoCost = useCallback(
    (jobPositionId: string | undefined): number => (jobPositionId ? cargoCosts[jobPositionId] ?? 0 : 0),
    [cargoCosts]
  );

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      client_id: quote?.client_id ?? "",
      issue_date: quote?.issue_date ?? new Date().toISOString().slice(0, 10),
      valid_until: quote?.valid_until ?? "",
      staff_count: quote?.staff_count != null ? String(quote.staff_count) : "",
      monthly_rate: quote?.monthly_rate != null ? String(quote.monthly_rate) : "",
      billing_terms: quote?.billing_terms ?? "",
      custom_clause_text: quote?.custom_clause_text ?? "",
      notes: quote?.notes ?? "",
    },
  });

  useEffect(() => {
    if (!open) return;
    supabase
      .from("service_types")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setServiceTypes(data ?? []));
    supabase
      .from("service_costing")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to_payroll", false)
      .then(({ data }) => setCosting(data ?? []));
    supabase
      .from("contract_addon_options")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setAddonOptions(data ?? []));
    supabase
      .from("addon_durations")
      .select("*")
      .then(({ data }) => setAddonDurations(data ?? []));
    supabase
      .from("job_positions")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setJobPositions(data ?? []));
    // Cargar costos de los cargos (hoja de costeo más reciente con recargos)
    supabase
      .from("costing_sheets")
      .select("job_position_id, costo_total_con_recargos, version")
      .eq("status", "activo")
      .order("version", { ascending: false })
      .then(({ data }) => {
        const costMap: Record<string, number> = {};
        for (const row of (data ?? []) as { job_position_id: string; costo_total_con_recargos: number | null; version: number }[]) {
          if (row.job_position_id && !(row.job_position_id in costMap)) {
            costMap[row.job_position_id] = row.costo_total_con_recargos ?? 0;
          }
        }
        setCargoCosts(costMap);
      });
    if (quote) {
      Promise.all([
        supabase.from("quote_addons").select("addon_id").eq("quote_id", quote.id),
        supabase.from("quote_services").select("*").eq("quote_id", quote.id),
      ]).then(([addonsRes, servicesRes]) => {
        const addonIds = (addonsRes.data ?? []).map((r) => r.addon_id);
        const lines: ServiceLine[] = ((servicesRes.data ?? []) as QuoteService[]).map((row) => ({
          key: row.id,
          service_type_id: row.service_type_id,
          job_position_id: (row as unknown as { job_position_id?: string }).job_position_id ?? "",
          staff_count: String(row.staff_count),
          unit_rate: row.unit_rate != null ? String(row.unit_rate) : "",
          shift_start_time: row.shift_start_time ?? "",
          shift_end_time: row.shift_end_time ?? "",
          days_of_week: row.days_of_week ?? [],
          flexible_schedule: row.flexible_schedule ?? false,
        }));
        setSelectedAddons(addonIds);
        setServiceLines(lines);
        setOriginalSnapshot(
          buildSignableSnapshot(
            {
              valid_until: quote.valid_until ?? "",
              billing_terms: quote.billing_terms ?? "",
              custom_clause_text: quote.custom_clause_text ?? "",
              notes: quote.notes ?? "",
            },
            lines,
            addonIds
          )
        );
      });
    } else {
      setSelectedAddons([]);
      setServiceLines([]);
      setOriginalSnapshot("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, quote?.id]);

  const toggleAddon = (id: string) => {
    setSelectedAddons((prev) => (prev.includes(id) ? prev.filter((a) => a !== id) : [...prev, id]));
  };

  const addServiceLine = () => {
    setServiceLines((prev) => [
      ...prev,
      {
        key: crypto.randomUUID(),
        service_type_id: "",
        job_position_id: "",
        staff_count: "1",
        unit_rate: "",
        shift_start_time: "",
        shift_end_time: "",
        days_of_week: [],
        flexible_schedule: false,
      },
    ]);
  };

  const updateServiceLine = (key: string, patch: Partial<ServiceLine>) => {
    setServiceLines((prev) => prev.map((line) => (line.key === key ? { ...line, ...patch } : line)));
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

  // Tarifa efectiva de una línea: si el usuario digitó un valor manual, ese manda;
  // si la dejó vacía, cae al valor de la tabla maestra de tarifas (service_costing).
  const lineRate = (line: ServiceLine) =>
    line.unit_rate !== "" && line.unit_rate != null
      ? Number(line.unit_rate) || 0
      : costingMap.get(line.service_type_id) ?? 0;

  /** Costo mensual unitario de una línea: si hay cargo asociado, usa el costo de su
   *  hoja de costeo (con recargos); si no, 0. */
  const lineUnitCost = useCallback(
    (line: ServiceLine) => cargoCost(line.job_position_id),
    [cargoCost]
  );

  /** AIU 10% sobre el costo: precio mínimo sugerido = costo + AIU. */
  const AIU_PCT = 10;
  const lineMinPrice = useCallback(
    (line: ServiceLine) => {
      const cost = lineUnitCost(line);
      return cost > 0 ? Math.round(cost * (1 + AIU_PCT / 100)) : 0;
    },
    [lineUnitCost]
  );

  /** Indica si una línea está por debajo del costo (con AIU). */
  const isBelowCost = useCallback(
    (line: ServiceLine) => {
      const min = lineMinPrice(line);
      if (min <= 0) return false;
      return lineRate(line) < min;
    },
    [lineMinPrice]
  );

  const hasBelowCostLines = useMemo(
    () => serviceLines.some((line) => line.service_type_id && line.job_position_id && isBelowCost(line)),
    [serviceLines, isBelowCost]
  );

  const serviceLinesTotal = useMemo(
    () =>
      serviceLines.reduce((total, line) => {
        const rate = lineRate(line);
        const count = Number(line.staff_count) || 0;
        return total + rate * count;
      }, 0),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [serviceLines, costingMap]
  );

  const serviceLinesStaffTotal = useMemo(
    () => serviceLines.reduce((total, line) => total + (Number(line.staff_count) || 0), 0),
    [serviceLines]
  );

  useEffect(() => {
    form.setValue("monthly_rate", String(serviceLinesTotal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceLinesTotal]);

  useEffect(() => {
    form.setValue("staff_count", String(serviceLinesStaffTotal));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [serviceLinesStaffTotal]);

  const onSubmit = async (values: FormValues) => {
    const validLines = serviceLines.filter((line) => line.service_type_id);

    // Validar que ninguna línea esté por debajo del costo (con AIU 10%)
    const belowCostLines = validLines.filter((line) => isBelowCost(line));
    if (belowCostLines.length > 0) {
      const names = belowCostLines.map((line) => {
        const idx = serviceLines.indexOf(line) + 1;
        return serviceTypes.find((s) => s.id === line.service_type_id)?.name ?? `línea ${idx}`;
      });
      toast.error("Cotización por debajo del costo", {
        description: `Estas líneas están por debajo del costo + AIU 10%: ${names.join(", ")}. Aumenta la tarifa o revisa el costeo del cargo.`,
      });
      return;
    }

    // Each contracted service line must define its shift window and at least one weekday — these
    // fields aren't part of the zod schema (they live in the serviceLines state), so validate them
    // manually with a clear message pointing at the offending line.
    for (const line of validLines) {
      const lineIndex = serviceLines.indexOf(line) + 1;
      const serviceName =
        serviceTypes.find((s) => s.id === line.service_type_id)?.name ?? `línea ${lineIndex}`;
      if (!line.flexible_schedule && !line.shift_start_time) {
        toast.error("Falta la hora de inicio", {
          description: `Indica la hora de inicio del servicio "${serviceName}", o activa "Horario flexible".`,
        });
        return;
      }
      if (!line.flexible_schedule && !line.shift_end_time) {
        toast.error("Falta la hora de fin", {
          description: `Indica la hora de fin del servicio "${serviceName}", o activa "Horario flexible".`,
        });
        return;
      }
      if (line.days_of_week.length === 0) {
        toast.error("Selecciona al menos un día", {
          description: `El servicio "${serviceName}" debe tener al menos un día de la semana.`,
        });
        return;
      }
    }

    setSubmitting(true);

    // Detect whether the content the client actually signs has changed. If the quote's public
    // link was already used (link_disabled) and the content changed, reactivate the link and
    // clear the previous signature — the client must accept the updated terms again.
    const newSnapshot = buildSignableSnapshot(values, validLines, selectedAddons);
    const contentChanged = isEdit && newSnapshot !== originalSnapshot;
    const shouldReactivateLink = isEdit && quote?.link_disabled && contentChanged;

    const payload: Record<string, unknown> = {
      client_id: values.client_id,
      issue_date: values.issue_date,
      valid_until: values.valid_until || null,
      staff_count: values.staff_count ? Number(values.staff_count) : null,
      monthly_rate: values.monthly_rate ? Number(values.monthly_rate) : null,
      billing_terms: values.billing_terms || null,
      custom_clause_text: values.custom_clause_text || null,
      notes: values.notes || null,
    };

    if (shouldReactivateLink) {
      payload.link_disabled = false;
      payload.status = "enviada";
      payload.approved_at = null;
      payload.client_signature_data = null;
      payload.client_signed_by_name = null;
      payload.client_signed_at = null;
      payload.client_photo_url = null;
    }

    const { data: savedQuote, error } = quote
      ? await supabase.from("quotes").update(payload).eq("id", quote.id).select().single()
      : await supabase.from("quotes").insert(payload).select().single();

    if (error || !savedQuote) {
      setSubmitting(false);
      toast.error("No se pudo guardar la cotización", { description: error?.message });
      return;
    }

    await supabase.from("quote_addons").delete().eq("quote_id", savedQuote.id);
    if (selectedAddons.length > 0) {
      await supabase
        .from("quote_addons")
        .insert(selectedAddons.map((addon_id) => ({ quote_id: savedQuote.id, addon_id })));
    }

    await supabase.from("quote_services").delete().eq("quote_id", savedQuote.id);
    if (validLines.length > 0) {
      await supabase.from("quote_services").insert(
        validLines.map((line) => ({
          quote_id: savedQuote.id,
          service_type_id: line.service_type_id,
          job_position_id: line.job_position_id || null,
          staff_count: Number(line.staff_count) || 0,
          unit_rate: lineRate(line),
          shift_start_time: line.flexible_schedule ? null : (line.shift_start_time || null),
          shift_end_time: line.flexible_schedule ? null : (line.shift_end_time || null),
          days_of_week: line.days_of_week,
          flexible_schedule: line.flexible_schedule,
        }))
      );
    }

    setSubmitting(false);
    toast.success(
      shouldReactivateLink
        ? "Cotización actualizada — se reactivó el enlace de firma para el cliente"
        : isEdit
        ? "Cotización actualizada"
        : "Cotización creada"
    );
    onOpenChange(false);
    onSaved();
  };

  const selectedClient = clients.find((c) => c.id === form.watch("client_id")) ?? null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar cotización" : "Nueva cotización"}</DialogTitle>
          <DialogDescription>
            Define los servicios solicitados por el cliente. El número de cotización se genera
            automáticamente.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {selectedClient && (
            <div className="flex items-center gap-4 rounded-lg border border-border bg-muted/30 p-3">
              {selectedClient.photo_url ? (
                <img
                  src={selectedClient.photo_url}
                  alt={selectedClient.name}
                  className="h-16 w-16 rounded-full border-2 border-border object-cover shadow-sm"
                />
              ) : (
                <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-border bg-background text-xl font-semibold text-muted-foreground">
                  {selectedClient.name.charAt(0).toUpperCase()}
                </div>
              )}
              <div>
                <p className="text-xs text-muted-foreground">Cliente cotizado</p>
                <p className="font-medium">{selectedClient.name}</p>
              </div>
            </div>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label>Cliente</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    role="combobox"
                    className="w-full justify-between font-normal"
                  >
                    {selectedClient
                      ? <span className="truncate">{selectedClient.name}</span>
                      : <span className="text-muted-foreground">Buscar cliente por nombre, NIT o contacto…</span>}
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[--radix-popover-trigger-width] p-0" align="start">
                  <Command>
                    <CommandInput placeholder="Escribe para buscar…" />
                    <CommandList>
                      <CommandEmpty>No se encontró ningún cliente.</CommandEmpty>
                      <CommandGroup>
                        {clients.map((c) => (
                          <CommandItem
                            key={c.id}
                            value={`${c.name} ${c.nit ?? ""} ${c.contact_name ?? ""} ${c.contact_email ?? ""}`}
                            onSelect={() => form.setValue("client_id", c.id)}
                          >
                            <Check
                              className={`mr-2 h-4 w-4 ${form.watch("client_id") === c.id ? "opacity-100" : "opacity-0"}`}
                            />
                            <div className="flex min-w-0 flex-col">
                              <span className="truncate">{c.name}</span>
                              {c.nit && (
                                <span className="text-xs text-muted-foreground">NIT: {c.nit}</span>
                              )}
                            </div>
                          </CommandItem>
                        ))}
                      </CommandGroup>
                    </CommandList>
                  </Command>
                </PopoverContent>
              </Popover>
              {form.formState.errors.client_id && (
                <p className="text-xs text-destructive">{form.formState.errors.client_id.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="quote_number">Número de cotización</Label>
              <Input
                id="quote_number"
                disabled
                value={quote?.quote_number ?? "Se generará automáticamente al guardar"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="issue_date">Fecha de emisión</Label>
              <Input id="issue_date" type="date" {...form.register("issue_date")} />
              {form.formState.errors.issue_date && (
                <p className="text-xs text-destructive">{form.formState.errors.issue_date.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="valid_until">Válida hasta</Label>
              <Input id="valid_until" type="date" {...form.register("valid_until")} />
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
                  const rate = lineRate(line);
                  const count = Number(line.staff_count) || 0;
                  const unitCost = lineUnitCost(line);
                  const minPrice = lineMinPrice(line);
                  const below = isBelowCost(line);
                  return (
                    <div key={line.key} className={`space-y-2 rounded-md p-2 ${below ? "bg-destructive/10 ring-1 ring-destructive/30" : "bg-muted/40"}`}>
                      <div className="flex flex-wrap items-end gap-2">
                        <div className="min-w-[160px] flex-1 space-y-1">
                          <Label className="text-xs text-muted-foreground">Tipo de servicio</Label>
                          <Select
                            value={line.service_type_id || NONE}
                            onValueChange={(v) => {
                              const id = v === NONE ? "" : v;
                              updateServiceLine(line.key, {
                                service_type_id: id,
                                unit_rate: id ? String(costingMap.get(id) ?? "") : "",
                              });
                            }}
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
                        </div>
                        <div className="min-w-[140px] flex-1 space-y-1">
                          <Label className="text-xs text-muted-foreground">Cargo (costeo)</Label>
                          <Select
                            value={line.job_position_id || NONE}
                            onValueChange={(v) => {
                              const id = v === NONE ? "" : v;
                              updateServiceLine(line.key, {
                                job_position_id: id,
                                unit_rate: id && unitCost === 0 ? String(cargoCosts[id] ? Math.round(cargoCosts[id] * 1.1) : "") : line.unit_rate,
                              });
                            }}
                          >
                            <SelectTrigger className="h-8 text-sm">
                              <SelectValue placeholder="Sin cargo" />
                            </SelectTrigger>
                            <SelectContent>
                              <SelectItem value={NONE}>Sin cargo</SelectItem>
                              {jobPositions.map((j) => (
                                <SelectItem key={j.id} value={j.id}>
                                  {j.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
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
                        <div className="w-36 space-y-1">
                          <Label className="text-xs text-muted-foreground">Tarifa unitaria</Label>
                          <Input
                            type="number"
                            min="0"
                            step="any"
                            className="h-8 text-sm"
                            placeholder="Manual"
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

                      {line.job_position_id && unitCost > 0 && (
                        <div className={`flex flex-wrap items-center gap-3 rounded-md px-3 py-1.5 text-xs ${below ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}`}>
                          <span>Costo cargo: <strong>$ {unitCost.toLocaleString("es-CO")}</strong></span>
                          <span>Mín. (costo + AIU 10%): <strong>$ {minPrice.toLocaleString("es-CO")}</strong></span>
                          {below && (
                            <span className="flex items-center gap-1 font-medium"><AlertTriangle className="h-3 w-3" /> ¡Por debajo del costo!</span>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap items-end gap-3 border-t border-border/60 pt-2">
                        <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Checkbox
                            className="h-3.5 w-3.5"
                            checked={line.flexible_schedule}
                            onCheckedChange={(checked) =>
                              updateServiceLine(line.key, { flexible_schedule: !!checked })
                            }
                          />
                          Horario flexible
                        </label>
                        {line.flexible_schedule ? (
                          <div className="flex h-8 flex-1 items-center rounded-md border border-dashed border-input bg-muted/50 px-3 text-sm text-muted-foreground">
                            Horario flexible (a petición del cliente)
                          </div>
                        ) : (
                          <>
                            <div className="w-32 space-y-1">
                              <Label className="text-xs text-muted-foreground">
                                Hora inicio <span className="text-destructive">*</span>
                              </Label>
                              <Input
                                type="time"
                                className="h-8 text-sm"
                                value={line.shift_start_time}
                                onChange={(e) => updateServiceLine(line.key, { shift_start_time: e.target.value })}
                              />
                            </div>
                            <div className="w-32 space-y-1">
                              <Label className="text-xs text-muted-foreground">
                                Hora fin <span className="text-destructive">*</span>
                              </Label>
                              <Input
                                type="time"
                                className="h-8 text-sm"
                                value={line.shift_end_time}
                                onChange={(e) => updateServiceLine(line.key, { shift_end_time: e.target.value })}
                              />
                            </div>
                          </>
                        )}
                        <div className="flex-1 space-y-1">
                          <Label className="text-xs text-muted-foreground">
                            Días de la semana <span className="text-destructive">*</span>
                          </Label>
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
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {hasBelowCostLines && (
              <div className="flex items-center gap-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                <span>Hay líneas por debajo del costo + AIU 10%. No se podrá guardar hasta corregir las tarifas.</span>
              </div>
            )}
            <div className="flex items-center justify-between rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
              <span>Tarifa mensual total (COP)</span>
              <span>$ {serviceLinesTotal.toLocaleString("es-CO")}</span>
            </div>
            <div className="space-y-1">
              <Label htmlFor="staff_count">Cantidad de personal pactado</Label>
              <Input id="staff_count" disabled value={form.watch("staff_count") || "0"} />
              <p className="text-xs text-muted-foreground">
                Se calcula automáticamente sumando la cantidad de cada servicio contratado.
              </p>
            </div>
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
                    {addon.duration_id && (
                      <span className="text-xs text-muted-foreground">
                        ({durationsMap.get(addon.duration_id) ?? "—"})
                      </span>
                    )}
                  </label>
                ))}
              </div>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="billing_terms">Condiciones de facturación</Label>
            <Textarea id="billing_terms" rows={2} {...form.register("billing_terms")} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="custom_clause_text">Cláusulas particulares / texto parametrizado</Label>
            <Textarea
              id="custom_clause_text"
              rows={5}
              placeholder="Redacta aquí condiciones específicas de esta cotización que se incluirán en el PDF..."
              {...form.register("custom_clause_text")}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" rows={2} {...form.register("notes")} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting || hasBelowCostLines}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Guardar cambios" : "Crear cotización"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
