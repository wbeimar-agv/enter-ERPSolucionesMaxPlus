import { useEffect, useState } from "react";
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
import { Loader2, PenLine, CheckCircle2, FileText, Link2, Copy } from "lucide-react";
import { DAYS_OF_WEEK, type BankEntity, type ContractTemplate, type ContractType, type Employee, type EmployeeContract, type JobPosition, type WageRateParameter } from "@/lib/types";

const schema = z.object({
  contract_type_id: z.string().min(1, "Selecciona el tipo de contrato"),
  position_title: z.string().optional(),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  monthly_rate: z.string().optional(),
  minimum_wage_value: z.string().optional(),
  transport_allowance_value: z.string().optional(),
  non_salary_allowance_value: z.string().optional(),
  non_salary_bonus_value: z.string().optional(),
  is_indefinite: z.boolean(),
  shift_start_time: z.string().optional(),
  shift_end_time: z.string().optional(),
  billing_terms: z.string().optional(),
  status: z.enum(["vigente", "vencido", "terminado"]),
  notes: z.string().optional(),
  custom_clause_text: z.string().optional(),
  has_probation_period: z.boolean(),
});

type FormValues = z.infer<typeof schema>;

interface EmployeeContractFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  contract?: EmployeeContract | null;
  defaultPositionTitle?: string;
  onSaved: () => void;
}

export function EmployeeContractFormDialog({
  open,
  onOpenChange,
  employee,
  contract,
  defaultPositionTitle,
  onSaved,
}: EmployeeContractFormDialogProps) {
  const { companyProfile } = useCompanyProfile();
  const [submitting, setSubmitting] = useState(false);
  const [selectedDays, setSelectedDays] = useState<string[]>(contract?.days_of_week ?? []);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [wageRates, setWageRates] = useState<WageRateParameter[]>([]);
  const [bankEntities, setBankEntities] = useState<BankEntity[]>([]);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [currentContract, setCurrentContract] = useState<EmployeeContract | null | undefined>(contract);
  const [linkGenerating, setLinkGenerating] = useState(false);
  const isEdit = !!contract;

  useEffect(() => {
    setCurrentContract(contract);
  }, [contract]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      contract_type_id: contract?.contract_type_id ?? "",
      position_title: contract?.position_title ?? defaultPositionTitle ?? "",
      start_date: contract?.start_date ?? employee?.hire_date ?? "",
      end_date: contract?.end_date ?? "",
      monthly_rate: contract?.monthly_rate != null ? String(contract.monthly_rate) : "",
      minimum_wage_value: contract?.minimum_wage_value != null ? String(contract.minimum_wage_value) : "",
      transport_allowance_value: contract?.transport_allowance_value != null ? String(contract.transport_allowance_value) : "",
      non_salary_allowance_value: contract?.non_salary_allowance_value != null ? String(contract.non_salary_allowance_value) : "",
      non_salary_bonus_value: contract?.non_salary_bonus_value != null ? String(contract.non_salary_bonus_value) : "",
      is_indefinite: contract?.is_indefinite ?? false,
      shift_start_time: contract?.shift_start_time ?? "",
      shift_end_time: contract?.shift_end_time ?? "",
      billing_terms: contract?.billing_terms ?? "",
      status: contract?.status ?? "vigente",
      notes: contract?.notes ?? "",
      custom_clause_text: contract?.custom_clause_text ?? "",
      has_probation_period: contract?.has_probation_period ?? false,
    },
  });

  useEffect(() => {
    setSelectedDays(contract?.days_of_week ?? []);
  }, [contract]);

  useEffect(() => {
    if (!open) return;
    supabase
      .from("contract_types")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to", "empleado")
      .order("name")
      .then(({ data }) => setContractTypes(data ?? []));
    supabase
      .from("contract_templates")
      .select("*")
      .eq("status", "activo")
      .eq("applies_to", "empleado")
      .order("name")
      .then(({ data }) => setTemplates(data ?? []));
    supabase
      .from("job_positions")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setJobPositions(data ?? []));
    supabase
      .from("wage_rate_parameters")
      .select("*")
      .eq("status", "activo")
      .then(({ data }) => setWageRates(data ?? []));
    supabase
      .from("bank_entities")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setBankEntities(data ?? []));
  }, [open]);

  const selectedTypeId = form.watch("contract_type_id");
  const selectedType = contractTypes.find((t) => t.id === selectedTypeId);
  const scope = selectedType ?? {
    requires_shift_times: true,
    requires_days_of_week: true,
    requires_monthly_rate: true,
    requires_billing_terms: true,
  };

  // Cargo is auto-loaded from the employee's current job position and shown read-only.
  const employeePositionName = employee?.job_position_id
    ? jobPositions.find((p) => p.id === employee.job_position_id)?.name ?? defaultPositionTitle ?? ""
    : defaultPositionTitle ?? "";

  const isInfinite = form.watch("is_indefinite");

  // Keep the read-only "Cargo" field synced with the employee's current job position.
  useEffect(() => {
    if (employeePositionName) {
      form.setValue("position_title", employeePositionName);
    }
  }, [employeePositionName, form]);

  // When creating a new contract, auto-load the salary snapshots from the active Tarifas.
  // On edit, the snapshot already stored on the contract is kept (no overwrite).
  useEffect(() => {
    if (!open || contract || wageRates.length === 0) return;
    const rateValue = (code: string) => {
      const v = wageRates.find((r) => r.code === code)?.value;
      return v != null ? String(v) : "";
    };
    form.setValue("minimum_wage_value", rateValue("smmlv"));
    form.setValue("transport_allowance_value", rateValue("auxilio_transporte"));
    form.setValue("non_salary_allowance_value", rateValue("auxilio_no_salarial"));
    form.setValue("non_salary_bonus_value", rateValue("bonificacion"));
  }, [open, wageRates, contract, form]);

  const toggleDay = (day: string) => {
    setSelectedDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const applyTemplate = (templateId: string) => {
    const template = templates.find((t) => t.id === templateId);
    if (!template) return;
    const values = form.getValues();
    const replacements: Record<string, string> = {
      "{{empleado_nombre}}": employee?.full_name ?? "",
      "{{empleado_documento}}": employee?.document_id ?? "",
      "{{empleado_numero_cuenta}}": employee?.bank_account_number ?? "",
      "{{empleado_tipo_cuenta}}":
        employee?.bank_account_type === "ahorros"
          ? "Ahorros"
          : employee?.bank_account_type === "corriente"
            ? "Corriente"
            : "",
      "{{empleado_banco}}": bankEntities.find((b) => b.id === employee?.bank_entity_id)?.name ?? "",
      "{{empresa_nombre}}": companyProfile?.legal_name ?? "",
      "{{empresa_nit}}": companyProfile?.nit ?? "",
      "{{empresa_direccion}}": companyProfile?.address ?? "",
      "{{empresa_representante_legal}}": companyProfile?.legal_rep_name ?? "",
      "{{cargo}}": values.position_title || "",
      "{{fecha_inicio}}": values.start_date || "",
      "{{salario_mensual}}": values.monthly_rate ? `$ ${Number(values.monthly_rate).toLocaleString("es-CO")} COP` : "",
      "{{salario_mensual_letras}}": values.monthly_rate ? amountToWordsCOP(Number(values.monthly_rate)) : "",
      "{{horario}}":
        values.shift_start_time && values.shift_end_time
          ? `${values.shift_start_time} - ${values.shift_end_time}`
          : "",
      "{{periodo_prueba}}": values.has_probation_period ? "2 meses (60 días)" : "No aplica",
    };
    let text = template.content;
    for (const [key, value] of Object.entries(replacements)) {
      text = text.split(key).join(value || key);
    }
    form.setValue("custom_clause_text", text);
    toast.success(`Plantilla "${template.name}" aplicada`);
  };

  const onSubmit = async (values: FormValues) => {
    if (!employee) return;
    setSubmitting(true);
    const payload = {
      employee_id: employee.id,
      contract_type_id: values.contract_type_id || null,
      job_position_id: employee.job_position_id ?? null,
      position_title: employeePositionName || values.position_title || null,
      start_date: values.start_date,
      end_date: values.is_indefinite ? null : values.end_date || null,
      monthly_rate: scope.requires_monthly_rate && values.monthly_rate ? Number(values.monthly_rate) : null,
      minimum_wage_value: scope.requires_monthly_rate && values.minimum_wage_value ? Number(values.minimum_wage_value) : null,
      transport_allowance_value: scope.requires_monthly_rate && values.transport_allowance_value ? Number(values.transport_allowance_value) : null,
      non_salary_allowance_value: scope.requires_monthly_rate && values.non_salary_allowance_value ? Number(values.non_salary_allowance_value) : null,
      non_salary_bonus_value: scope.requires_monthly_rate && values.non_salary_bonus_value ? Number(values.non_salary_bonus_value) : null,
      is_indefinite: values.is_indefinite,
      shift_start_time: scope.requires_shift_times ? values.shift_start_time || null : null,
      shift_end_time: scope.requires_shift_times ? values.shift_end_time || null : null,
      days_of_week: scope.requires_days_of_week ? selectedDays : [],
      billing_terms: scope.requires_billing_terms ? values.billing_terms || null : null,
      status: values.status,
      notes: values.notes || null,
      custom_clause_text: values.custom_clause_text || null,
      has_probation_period: values.has_probation_period,
    };

    const { data: savedContract, error } = currentContract
      ? await supabase.from("employee_contracts").update(payload).eq("id", currentContract.id).select().single()
      : await supabase.from("employee_contracts").insert(payload).select().single();

    if (error || !savedContract) {
      setSubmitting(false);
      toast.error("No se pudo guardar el contrato", { description: error?.message });
      return;
    }

    const wasNew = !currentContract;
    setSubmitting(false);
    setCurrentContract(savedContract);
    toast.success(wasNew ? "Contrato creado" : "Contrato actualizado");
    onSaved();
    if (wasNew) return;
    onOpenChange(false);
  };

  const handleGenerateLink = async () => {
    if (!currentContract?.id) return;
    setLinkGenerating(true);
    let token = currentContract.public_token;
    if (!token) {
      token = crypto.randomUUID();
      const { error } = await supabase
        .from("employee_contracts")
        .update({ public_token: token })
        .eq("id", currentContract.id);
      if (error) {
        setLinkGenerating(false);
        toast.error("No se pudo generar el enlace", { description: error.message });
        return;
      }
      setCurrentContract({ ...currentContract, public_token: token });
    }
    const url = `${window.location.origin}/firma-contrato/${token}`;
    const ok = await copyToClipboard(url);
    setLinkGenerating(false);
    if (ok) toast.success("Enlace copiado", { description: url });
    else toast.error("No se pudo copiar", { description: url });
  };

  const isSigned = !!currentContract?.company_rep_signature_data || !!currentContract?.counterpart_signature_data;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar contrato" : "Nuevo contrato de empleado"}</DialogTitle>
          <DialogDescription>
            {employee ? `Contrato de ${employee.full_name}.` : ""}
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
              <Label htmlFor="position_title">Cargo</Label>
              <Input id="position_title" disabled {...form.register("position_title")} />
              <p className="text-xs text-muted-foreground">
                Se autocarga desde el cargo asignado al empleado.
              </p>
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
              <Input id="end_date" type="date" disabled={isInfinite} {...form.register("end_date")} />
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={isInfinite}
                  onCheckedChange={(checked) => {
                    form.setValue("is_indefinite", !!checked);
                    if (checked) form.setValue("end_date", "");
                  }}
                />
                Contrato a término indefinido
              </label>
            </div>
            {scope.requires_monthly_rate && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="monthly_rate">Salario mensual (COP)</Label>
                  <Input id="monthly_rate" type="number" min="0.01" step="any" {...form.register("monthly_rate")} />
                  {!!Number(form.watch("monthly_rate")) && (
                    <p className="text-xs font-medium uppercase text-muted-foreground">
                      {amountToWordsCOP(Number(form.watch("monthly_rate")))}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="minimum_wage_value">Salario mínimo legal vigente (COP)</Label>
                  <Input id="minimum_wage_value" type="number" step="1000" disabled {...form.register("minimum_wage_value")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="transport_allowance_value">Auxilio de transporte (COP)</Label>
                  <Input id="transport_allowance_value" type="number" step="1000" disabled {...form.register("transport_allowance_value")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="non_salary_allowance_value">Auxilio no salarial (COP)</Label>
                  <Input id="non_salary_allowance_value" type="number" step="1000" {...form.register("non_salary_allowance_value")} />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="non_salary_bonus_value">Bonificación no salarial (COP)</Label>
                  <Input id="non_salary_bonus_value" type="number" step="1000" {...form.register("non_salary_bonus_value")} />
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
          </div>

          {scope.requires_days_of_week && (
            <div className="space-y-2">
              <Label>Días de la semana</Label>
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
            <label className="flex items-center gap-2 text-sm font-medium">
              <Checkbox
                checked={form.watch("has_probation_period")}
                onCheckedChange={(checked) => form.setValue("has_probation_period", !!checked)}
              />
              Aplica periodo de prueba (2 meses)
            </label>
            <p className="text-xs text-muted-foreground">
              La fecha de vencimiento del periodo de prueba se calcula automáticamente sumando 60 días a partir
              de la fecha en que el empleado firme el contrato.
            </p>
            {currentContract?.probation_end_date && (
              <p className="text-xs font-medium text-foreground">
                Vence el: {currentContract.probation_end_date}
              </p>
            )}
          </div>

          {scope.requires_billing_terms && (
            <div className="space-y-2">
              <Label htmlFor="billing_terms">Condiciones</Label>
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
                  <span>Enlace de firma remota</span>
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
        table="employee_contracts"
        contractId={currentContract?.id ?? null}
        counterpartLabel="Empleado"
        defaultCounterpartName={employee?.full_name ?? ""}
        onSigned={() => {
          onSaved();
          if (currentContract) {
            supabase
              .from("employee_contracts")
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
