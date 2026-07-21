import { useEffect, useState } from "react";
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
import { Loader2, Plus, PenLine, CheckCircle2 } from "lucide-react";
import {
  DAYS_OF_WEEK,
  SPECIALTY_LABELS,
  type Client,
  type ClientContract,
  type ContractAddonOption,
  type ContractType,
} from "@/lib/types";

const schema = z.object({
  contract_type_id: z.string().optional(),
  contract_number: z.string().optional(),
  service_type: z.enum(["aseo", "mantenimiento", "limpieza", "jardineria", "plomeria", "locativo_varios", "otro"]),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  staff_count: z.string().optional(),
  shift_start_time: z.string().optional(),
  shift_end_time: z.string().optional(),
  monthly_rate: z.string().optional(),
  billing_terms: z.string().optional(),
  status: z.enum(["vigente", "vencido", "terminado"]),
  notes: z.string().optional(),
  custom_clause_text: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface ContractFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client: Client | null;
  contract?: ClientContract | null;
  onSaved: () => void;
}

const NONE = "none";

export function ContractFormDialog({ open, onOpenChange, client, contract, onSaved }: ContractFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [selectedDays, setSelectedDays] = useState<string[]>(contract?.days_of_week ?? []);
  const [addonOptions, setAddonOptions] = useState<ContractAddonOption[]>([]);
  const [selectedAddons, setSelectedAddons] = useState<string[]>([]);
  const [newAddonName, setNewAddonName] = useState("");
  const [creatingAddon, setCreatingAddon] = useState(false);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [currentContract, setCurrentContract] = useState<ClientContract | null | undefined>(contract);
  const isEdit = !!contract;

  useEffect(() => {
    setCurrentContract(contract);
  }, [contract]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      contract_type_id: contract?.contract_type_id ?? "",
      contract_number: contract?.contract_number ?? "",
      service_type: contract?.service_type ?? "otro",
      start_date: contract?.start_date ?? "",
      end_date: contract?.end_date ?? "",
      staff_count: contract?.staff_count != null ? String(contract.staff_count) : "",
      shift_start_time: contract?.shift_start_time ?? "",
      shift_end_time: contract?.shift_end_time ?? "",
      monthly_rate: contract?.monthly_rate != null ? String(contract.monthly_rate) : "",
      billing_terms: contract?.billing_terms ?? "",
      status: contract?.status ?? "vigente",
      notes: contract?.notes ?? "",
      custom_clause_text: contract?.custom_clause_text ?? "",
    },
  });

  useEffect(() => {
    setSelectedDays(contract?.days_of_week ?? []);
  }, [contract]);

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
    if (contract) {
      supabase
        .from("contract_addons")
        .select("addon_id")
        .eq("contract_id", contract.id)
        .then(({ data }) => setSelectedAddons((data ?? []).map((r) => r.addon_id)));
    } else {
      setSelectedAddons([]);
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

  const toggleDay = (day: string) => {
    setSelectedDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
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

  const onSubmit = async (values: FormValues) => {
    if (!client) return;
    setSubmitting(true);
    const payload = {
      client_id: client.id,
      contract_type_id: values.contract_type_id || null,
      contract_number: values.contract_number || null,
      service_type: values.service_type,
      start_date: values.start_date,
      end_date: values.end_date || null,
      staff_count: scope.requires_staff_count && values.staff_count ? Number(values.staff_count) : null,
      shift_start_time: scope.requires_shift_times ? values.shift_start_time || null : null,
      shift_end_time: scope.requires_shift_times ? values.shift_end_time || null : null,
      days_of_week: scope.requires_days_of_week ? selectedDays : [],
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
              <Label>Tipo de contrato</Label>
              <Select
                value={form.watch("contract_type_id") || NONE}
                onValueChange={(v) => form.setValue("contract_type_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el tipo de contrato" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir (mostrar todos los campos)</SelectItem>
                  {contractTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="contract_number">Número de contrato</Label>
              <Input id="contract_number" {...form.register("contract_number")} />
            </div>
            <div className="space-y-2">
              <Label>Tipo de servicio</Label>
              <Select
                value={form.watch("service_type")}
                onValueChange={(v) => form.setValue("service_type", v as FormValues["service_type"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(SPECIALTY_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
            {scope.requires_staff_count && (
              <div className="space-y-2">
                <Label htmlFor="staff_count">Cantidad de personal pactado</Label>
                <Input id="staff_count" type="number" min="0" {...form.register("staff_count")} />
              </div>
            )}
            {scope.requires_monthly_rate && (
              <div className="space-y-2">
                <Label htmlFor="monthly_rate">Tarifa mensual (COP)</Label>
                <Input id="monthly_rate" type="number" step="1000" {...form.register("monthly_rate")} />
              </div>
            )}
            {scope.requires_shift_times && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="shift_start_time">Hora inicio turno</Label>
                  <Input id="shift_start_time" type="time" {...form.register("shift_start_time")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="shift_end_time">Hora fin turno</Label>
                  <Input id="shift_end_time" type="time" {...form.register("shift_end_time")} />
                </div>
              </>
            )}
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

          {scope.requires_days_of_week && (
            <div className="space-y-2">
              <Label>Días de la semana pactados</Label>
              <div className="flex flex-wrap gap-3">
                {DAYS_OF_WEEK.map((day) => (
                  <label key={day.value} className="flex items-center gap-1.5 text-sm">
                    <Checkbox
                      checked={selectedDays.includes(day.value)}
                      onCheckedChange={() => toggleDay(day.value)}
                    />
                    {day.label}
                  </label>
                ))}
              </div>
            </div>
          )}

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
            <Label htmlFor="custom_clause_text">Cláusulas particulares / texto parametrizado</Label>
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
            <div className="flex items-center justify-between rounded-lg border border-border p-3">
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
