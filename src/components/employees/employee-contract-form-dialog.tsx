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
import { Loader2, PenLine, CheckCircle2, FileText } from "lucide-react";
import { DAYS_OF_WEEK, type ContractTemplate, type ContractType, type Employee, type EmployeeContract } from "@/lib/types";

const schema = z.object({
  contract_type_id: z.string().optional(),
  position_title: z.string().optional(),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  monthly_rate: z.string().optional(),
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

const NONE = "none";

export function EmployeeContractFormDialog({
  open,
  onOpenChange,
  employee,
  contract,
  defaultPositionTitle,
  onSaved,
}: EmployeeContractFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [selectedDays, setSelectedDays] = useState<string[]>(contract?.days_of_week ?? []);
  const [contractTypes, setContractTypes] = useState<ContractType[]>([]);
  const [templates, setTemplates] = useState<ContractTemplate[]>([]);
  const [signDialogOpen, setSignDialogOpen] = useState(false);
  const [currentContract, setCurrentContract] = useState<EmployeeContract | null | undefined>(contract);
  const isEdit = !!contract;

  useEffect(() => {
    setCurrentContract(contract);
  }, [contract]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      contract_type_id: contract?.contract_type_id ?? "",
      position_title: contract?.position_title ?? defaultPositionTitle ?? "",
      start_date: contract?.start_date ?? "",
      end_date: contract?.end_date ?? "",
      monthly_rate: contract?.monthly_rate != null ? String(contract.monthly_rate) : "",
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
  }, [open]);

  const selectedTypeId = form.watch("contract_type_id");
  const selectedType = contractTypes.find((t) => t.id === selectedTypeId);
  const scope = selectedType ?? {
    requires_shift_times: true,
    requires_days_of_week: true,
    requires_monthly_rate: true,
    requires_billing_terms: true,
  };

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
      "{{cargo}}": values.position_title || "",
      "{{fecha_inicio}}": values.start_date || "",
      "{{salario_mensual}}": values.monthly_rate ? `$ ${Number(values.monthly_rate).toLocaleString("es-CO")} COP` : "",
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
      position_title: values.position_title || null,
      start_date: values.start_date,
      end_date: values.end_date || null,
      monthly_rate: scope.requires_monthly_rate && values.monthly_rate ? Number(values.monthly_rate) : null,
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
              <Input
                id="contract_number"
                disabled
                value={currentContract?.contract_number ?? "Se generará automáticamente al guardar"}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="position_title">Cargo</Label>
              <Input id="position_title" {...form.register("position_title")} />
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
            {scope.requires_monthly_rate && (
              <div className="space-y-2">
                <Label htmlFor="monthly_rate">Salario mensual (COP)</Label>
                <Input id="monthly_rate" type="number" step="1000" {...form.register("monthly_rate")} />
              </div>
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
