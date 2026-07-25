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
import { Loader2 } from "lucide-react";
import { PhotoUploadField } from "@/components/shared/photo-upload-field";
import { sanitizeStorageKey } from "@/lib/storage";
import {
  type Area,
  type ArlProvider,
  type Employee,
  type EpsProvider,
  type JobPosition,
  type PensionFund,
  type SeveranceFund,
  type ServiceCosting,
  type WageRateParameter,
  type WellnessFund,
} from "@/lib/types";

const schema = z.object({
  full_name: z.string().min(2, "Ingresa el nombre completo"),
  document_id: z.string().min(3, "Ingresa el número de documento"),
  phone: z.string().optional(),
  email: z.string().email("Correo inválido").optional().or(z.literal("")),
  job_position_id: z.string().min(1, "Selecciona el cargo"),
  hire_date: z.string().optional(),
  status: z.enum(["activo", "inactivo"]),
  eps_id: z.string().optional(),
  pension_fund_id: z.string().optional(),
  arl_id: z.string().optional(),
  severance_fund_id: z.string().optional(),
  wellness_fund_id: z.string().optional(),
  base_salary: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface EmployeeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  onSaved: () => void;
  onCreated?: (employee: Employee) => void;
}

const NONE = "none";

export function EmployeeFormDialog({ open, onOpenChange, employee, onSaved, onCreated }: EmployeeFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const isEdit = !!employee;

  const [epsOptions, setEpsOptions] = useState<EpsProvider[]>([]);
  const [pensionOptions, setPensionOptions] = useState<PensionFund[]>([]);
  const [arlOptions, setArlOptions] = useState<ArlProvider[]>([]);
  const [severanceOptions, setSeveranceOptions] = useState<SeveranceFund[]>([]);
  const [wellnessOptions, setWellnessOptions] = useState<WellnessFund[]>([]);
  const [jobPositionOptions, setJobPositionOptions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [serviceCosting, setServiceCosting] = useState<ServiceCosting[]>([]);
  const [wageRates, setWageRates] = useState<WageRateParameter[]>([]);
  const [wageSelections, setWageSelections] = useState<Record<string, { applies: boolean; quantity: string }>>({});
  const areasMap = new Map(areas.map((a) => [a.id, a.name]));

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoFieldKey, setPhotoFieldKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null);
    setPhotoRemoved(false);
    setPhotoFieldKey((k) => k + 1);
    const load = async () => {
      const [eps, pension, arl, severance, wellness, rates, jobPositions, costing, areasRes] = await Promise.all([
        supabase.from("eps_providers").select("*").eq("status", "activo").order("name"),
        supabase.from("pension_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("arl_providers").select("*").eq("status", "activo").order("name"),
        supabase.from("severance_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("wellness_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("wage_rate_parameters").select("*").eq("status", "activo").order("name"),
        supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
        supabase.from("service_costing").select("*").eq("status", "activo"),
        supabase.from("areas").select("*").eq("status", "activo").order("name"),
      ]);
      setEpsOptions(eps.data ?? []);
      setPensionOptions(pension.data ?? []);
      setArlOptions(arl.data ?? []);
      setSeveranceOptions(severance.data ?? []);
      setWellnessOptions(wellness.data ?? []);
      setWageRates(rates.data ?? []);
      setJobPositionOptions(jobPositions.data ?? []);
      setServiceCosting(costing.data ?? []);
      setAreas(areasRes.data ?? []);

      if (employee?.id) {
        const { data: selections } = await supabase
          .from("employee_wage_selections")
          .select("*")
          .eq("employee_id", employee.id);
        const map: Record<string, { applies: boolean; quantity: string }> = {};
        for (const s of selections ?? []) {
          map[s.parameter_id] = { applies: s.applies, quantity: String(s.quantity) };
        }
        setWageSelections(map);
      } else {
        setWageSelections({});
      }
    };
    load();
  }, [open, employee?.id]);

  const toggleWageParameter = (parameterId: string, checked: boolean) => {
    setWageSelections((prev) => ({
      ...prev,
      [parameterId]: { applies: checked, quantity: prev[parameterId]?.quantity ?? "1" },
    }));
  };

  const setWageQuantity = (parameterId: string, quantity: string) => {
    setWageSelections((prev) => ({
      ...prev,
      [parameterId]: { applies: prev[parameterId]?.applies ?? false, quantity },
    }));
  };

  const estimatedTotal = wageRates.reduce((total, rate) => {
    const selection = wageSelections[rate.id];
    if (!selection?.applies) return total;
    const quantity = Number(selection.quantity) || 0;
    if (rate.unit === "cop") {
      return total + rate.value * quantity;
    }
    // Percent-based concepts (overtime/surcharges) are expressed as a % of the ordinary hourly
    // rate, if that parameter exists in the same catalog; otherwise they're informational only.
    const hourlyRate = wageRates.find((r) => r.code === "hora_ordinaria");
    if (!hourlyRate) return total;
    const hourValue = hourlyRate.value * (1 + rate.value / 100);
    return total + hourValue * quantity;
  }, 0);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      full_name: employee?.full_name ?? "",
      document_id: employee?.document_id ?? "",
      phone: employee?.phone ?? "",
      email: employee?.email ?? "",
      job_position_id: employee?.job_position_id ?? "",
      hire_date: employee?.hire_date ?? "",
      status: employee?.status ?? "activo",
      eps_id: employee?.eps_id ?? "",
      pension_fund_id: employee?.pension_fund_id ?? "",
      arl_id: employee?.arl_id ?? "",
      severance_fund_id: employee?.severance_fund_id ?? "",
      wellness_fund_id: employee?.wellness_fund_id ?? "",
      base_salary: employee?.base_salary != null ? String(employee.base_salary) : "",
      notes: employee?.notes ?? "",
    },
  });

  const selectedJobPositionId = form.watch("job_position_id");
  const costingRate = (() => {
    const position = jobPositionOptions.find((p) => p.id === selectedJobPositionId);
    if (!position?.service_type_id) return null;
    const costing = serviceCosting.find((c) => c.service_type_id === position.service_type_id);
    return costing ? costing.monthly_rate : null;
  })();
  const selectedArea = (() => {
    const position = jobPositionOptions.find((p) => p.id === selectedJobPositionId);
    return position?.area_id ? areasMap.get(position.area_id) ?? null : null;
  })();

  // When the selected position belongs to a service type with a defined costing rate, the base
  // salary is locked to that rate — it's no longer freely editable.
  useEffect(() => {
    if (costingRate != null) {
      form.setValue("base_salary", String(costingRate));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [costingRate]);

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);

    let photoUrl: string | null = employee?.photo_url ?? null;
    if (photoFile) {
      const fileExt = photoFile.name.split(".").pop() || "jpg";
      const filePath = `employees/${sanitizeStorageKey(values.document_id)}-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("profile-photos")
        .upload(filePath, photoFile, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir la foto", { description: uploadError.message });
        return;
      }
      const { data: publicUrlData } = supabase.storage.from("profile-photos").getPublicUrl(filePath);
      photoUrl = publicUrlData.publicUrl;
    } else if (photoRemoved) {
      photoUrl = null;
    }

    const selectedPosition = jobPositionOptions.find((p) => p.id === values.job_position_id);
    const payload = {
      full_name: values.full_name,
      document_id: values.document_id,
      phone: values.phone || null,
      email: values.email || null,
      job_position_id: values.job_position_id,
      area_id: selectedPosition?.area_id ?? null,
      hire_date: values.hire_date || null,
      status: values.status,
      eps_id: values.eps_id || null,
      pension_fund_id: values.pension_fund_id || null,
      arl_id: values.arl_id || null,
      severance_fund_id: values.severance_fund_id || null,
      wellness_fund_id: values.wellness_fund_id || null,
      base_salary: values.base_salary ? Number(values.base_salary) : null,
      notes: values.notes || null,
      photo_url: photoUrl,
    };

    const { data: savedEmployee, error } = isEdit
      ? await supabase.from("employees").update(payload).eq("id", employee!.id).select().single()
      : await supabase.from("employees").insert(payload).select().single();

    if (error || !savedEmployee) {
      setSubmitting(false);
      toast.error("No se pudo guardar el empleado", { description: error?.message });
      return;
    }

    // Sync wage parameter selections (checklist) against the join table.
    await supabase.from("employee_wage_selections").delete().eq("employee_id", savedEmployee.id);
    const selectedRows = Object.entries(wageSelections)
      .filter(([, sel]) => sel.applies)
      .map(([parameter_id, sel]) => ({
        employee_id: savedEmployee.id,
        parameter_id,
        applies: true,
        quantity: Number(sel.quantity) || 0,
      }));
    if (selectedRows.length > 0) {
      await supabase.from("employee_wage_selections").insert(selectedRows);
    }

    setSubmitting(false);
    toast.success(isEdit ? "Empleado actualizado" : "Empleado creado");
    onOpenChange(false);
    onSaved();
    if (!isEdit) {
      onCreated?.(savedEmployee);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar empleado" : "Nuevo empleado"}</DialogTitle>
          <DialogDescription>
            Registra la información básica, de seguridad social y de contacto del empleado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <PhotoUploadField
            key={photoFieldKey}
            label="Foto del empleado"
            value={employee?.photo_url ?? null}
            onFileSelected={(file) => {
              setPhotoFile(file);
              setPhotoRemoved(file === null);
            }}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="full_name">Nombre completo</Label>
              <Input id="full_name" {...form.register("full_name")} />
              {form.formState.errors.full_name && (
                <p className="text-xs text-destructive">{form.formState.errors.full_name.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="document_id">Número de documento</Label>
              <Input id="document_id" {...form.register("document_id")} />
              {form.formState.errors.document_id && (
                <p className="text-xs text-destructive">{form.formState.errors.document_id.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input id="phone" {...form.register("phone")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Correo electrónico</Label>
              <Input id="email" type="email" {...form.register("email")} />
              {form.formState.errors.email && (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Cargo</Label>
              <Select
                value={form.watch("job_position_id")}
                onValueChange={(v) => form.setValue("job_position_id", v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el cargo" />
                </SelectTrigger>
                <SelectContent>
                  {jobPositionOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.job_position_id && (
                <p className="text-xs text-destructive">{form.formState.errors.job_position_id.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="employee-area">Área</Label>
              <Input id="employee-area" value={selectedArea ?? ""} disabled placeholder="Según el cargo seleccionado" />
              <p className="text-xs text-muted-foreground">Se asigna automáticamente según el cargo seleccionado.</p>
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
                  <SelectItem value="activo">Activo</SelectItem>
                  <SelectItem value="inactivo">Inactivo</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="hire_date">Fecha de ingreso</Label>
              <Input id="hire_date" type="date" {...form.register("hire_date")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="base_salary">Salario base (COP)</Label>
              <Input
                id="base_salary"
                type="number"
                step="1000"
                disabled={costingRate != null}
                {...form.register("base_salary")}
              />
              {costingRate != null && (
                <p className="text-xs text-muted-foreground">
                  Definido automáticamente según el costeo del cargo seleccionado.
                </p>
              )}
            </div>
            <div className="space-y-2">
              <Label>EPS</Label>
              <Select
                value={form.watch("eps_id") || NONE}
                onValueChange={(v) => form.setValue("eps_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona la EPS" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {epsOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>ARL</Label>
              <Select
                value={form.watch("arl_id") || NONE}
                onValueChange={(v) => form.setValue("arl_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona la ARL" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {arlOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Fondo de pensión</Label>
              <Select
                value={form.watch("pension_fund_id") || NONE}
                onValueChange={(v) => form.setValue("pension_fund_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el fondo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {pensionOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Fondo de cesantías</Label>
              <Select
                value={form.watch("severance_fund_id") || NONE}
                onValueChange={(v) => form.setValue("severance_fund_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el fondo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {severanceOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Fondo de bienestar</Label>
              <Select
                value={form.watch("wellness_fund_id") || NONE}
                onValueChange={(v) => form.setValue("wellness_fund_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el fondo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {wellnessOptions.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {wageRates.length > 0 && (
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Parámetros salariales aplicables</Label>
              <p className="text-xs text-muted-foreground">
                Marca los conceptos que aplican a este empleado e indica la cantidad (horas, veces al mes,
                etc.). El sistema suma el valor estimado a cancelar usando las tarifas vigentes.
              </p>
              <div className="space-y-2 pt-1">
                {wageRates.map((rate) => {
                  const selection = wageSelections[rate.id];
                  return (
                    <div key={rate.id} className="flex items-center gap-3 rounded-md bg-muted/40 px-2 py-1.5">
                      <Checkbox
                        checked={selection?.applies ?? false}
                        onCheckedChange={(checked) => toggleWageParameter(rate.id, !!checked)}
                      />
                      <div className="flex-1 text-sm">
                        <span className="font-medium">{rate.name}</span>
                        <span className="ml-2 text-xs text-muted-foreground">
                          {rate.unit === "cop"
                            ? `$ ${rate.value.toLocaleString("es-CO")}`
                            : `${rate.value}% recargo`}
                        </span>
                      </div>
                      <Input
                        type="number"
                        min="0"
                        step="0.5"
                        disabled={!selection?.applies}
                        value={selection?.quantity ?? "1"}
                        onChange={(e) => setWageQuantity(rate.id, e.target.value)}
                        className="h-8 w-24"
                        placeholder="Cantidad"
                      />
                    </div>
                  );
                })}
              </div>
              <div className="flex items-center justify-between rounded-md bg-primary/10 px-3 py-2 text-sm font-medium text-primary">
                <span>Valor estimado a cancelar (salario base + parámetros marcados)</span>
                <span>
                  ${" "}
                  {(
                    (Number(form.watch("base_salary")) || 0) + estimatedTotal
                  ).toLocaleString("es-CO")}
                </span>
              </div>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" rows={3} {...form.register("notes")} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Guardar cambios" : "Crear empleado"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
