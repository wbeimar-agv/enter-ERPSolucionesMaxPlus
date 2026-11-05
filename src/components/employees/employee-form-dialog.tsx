import { useEffect, useMemo, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
  type ArlRisk,
  type BankEntity,
  type Employee,
  type EpsProvider,
  type Interview,
  type JobPosition,
  type JobPositionServiceType,
  type PensionFund,
  type SeveranceFund,
  type ServiceCosting,
  type ServiceType,
  type WellnessFund,
} from "@/lib/types";

const schema = z.object({
  full_name: z.string().min(2, "Ingresa el nombre completo"),
  document_id: z.string().min(3, "Ingresa el número de documento"),
  phone: z.string().optional(),
  email: z.string().email("Correo inválido").optional().or(z.literal("")),
  job_position_id: z.string().min(1, "Selecciona el cargo"),
  service_type_id: z.string().optional(),
  hire_date: z.string().optional(),
  termination_date: z.string().optional(),
  status: z.enum(["activo", "inactivo"]),
  eps_id: z.string().optional(),
  pension_fund_id: z.string().optional(),
  arl_id: z.string().optional(),
  arl_risk_id: z.string().optional(),
  severance_fund_id: z.string().optional(),
  wellness_fund_id: z.string().optional(),
  base_salary: z.string().optional(),
  food_allowance: z.string().optional(),
  performance_bonus: z.string().optional(),
  special_dates_bonus: z.string().optional(),
  extralegal_allowance: z.string().optional(),
  bank_account_number: z.string().optional(),
  bank_account_type: z.enum(["ahorros", "corriente"]).optional().or(z.literal("")),
  bank_entity_id: z.string().optional(),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface EmployeeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee?: Employee | null;
  prefillFromInterview?: Interview | null;
  onSaved: () => void;
  onCreated?: (employee: Employee) => void;
}

const NONE = "none";

export function EmployeeFormDialog({ open, onOpenChange, employee, prefillFromInterview, onSaved, onCreated }: EmployeeFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const isEdit = !!employee;

  const [epsOptions, setEpsOptions] = useState<EpsProvider[]>([]);
  const [pensionOptions, setPensionOptions] = useState<PensionFund[]>([]);
  const [arlOptions, setArlOptions] = useState<ArlProvider[]>([]);
  const [arlRisks, setArlRisks] = useState<ArlRisk[]>([]);
  const [severanceOptions, setSeveranceOptions] = useState<SeveranceFund[]>([]);
  const [wellnessOptions, setWellnessOptions] = useState<WellnessFund[]>([]);
  const [jobPositionOptions, setJobPositionOptions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [serviceCosting, setServiceCosting] = useState<ServiceCosting[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [positionLinks, setPositionLinks] = useState<JobPositionServiceType[]>([]);
  const [catalogLoaded, setCatalogLoaded] = useState(false);
  const [bankEntities, setBankEntities] = useState<BankEntity[]>([]);
  const areasMap = new Map(areas.map((a) => [a.id, a.name]));

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoFieldKey, setPhotoFieldKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null);
    setPhotoRemoved(false);
    setPhotoFieldKey((k) => k + 1);
    setCatalogLoaded(false);
    const load = async () => {
      const [eps, pension, arl, arlRisksRes, severance, wellness, jobPositions, costing, areasRes, bankEntitiesRes, serviceTypesRes, positionLinksRes] = await Promise.all([
        supabase.from("eps_providers").select("*").eq("status", "activo").order("name"),
        supabase.from("pension_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("arl_providers").select("*").eq("status", "activo").order("name"),
        supabase.from("arl_risks").select("*").order("clase"),
        supabase.from("severance_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("wellness_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
        supabase.from("service_costing").select("*").eq("status", "activo").eq("applies_to_payroll", true),
        supabase.from("areas").select("*").eq("status", "activo").order("name"),
        supabase.from("bank_entities").select("*").eq("status", "activo").order("name"),
        supabase.from("service_types").select("*").order("name"),
        supabase.from("job_position_service_types").select("*"),
      ]);
      setEpsOptions(eps.data ?? []);
      setPensionOptions(pension.data ?? []);
      setArlOptions(arl.data ?? []);
      setArlRisks((arlRisksRes.data ?? []) as ArlRisk[]);
      setSeveranceOptions(severance.data ?? []);
      setWellnessOptions(wellness.data ?? []);
      setJobPositionOptions(jobPositions.data ?? []);
      setServiceCosting(costing.data ?? []);
      setAreas(areasRes.data ?? []);
      setBankEntities(bankEntitiesRes.data ?? []);
      setServiceTypes(serviceTypesRes.data ?? []);
      setPositionLinks(positionLinksRes.data ?? []);
      setCatalogLoaded(true);
    };
    load();
  }, [open, employee?.id]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      full_name: employee?.full_name ?? prefillFromInterview?.candidate_name ?? "",
      document_id: employee?.document_id ?? prefillFromInterview?.candidate_document ?? "",
      phone: employee?.phone ?? prefillFromInterview?.candidate_phone ?? "",
      email: employee?.email ?? "",
      job_position_id: employee?.job_position_id ?? prefillFromInterview?.job_position_id ?? "",
      service_type_id: employee?.service_type_id ?? "",
      hire_date: employee?.hire_date ?? "",
      termination_date: employee?.termination_date ?? "",
      status: employee?.status ?? "activo",
      eps_id: employee?.eps_id ?? "",
      pension_fund_id: employee?.pension_fund_id ?? "",
      arl_id: employee?.arl_id ?? "",
      arl_risk_id: employee?.arl_risk_id ?? "",
      severance_fund_id: employee?.severance_fund_id ?? "",
      wellness_fund_id: employee?.wellness_fund_id ?? "",
      base_salary:
        employee?.base_salary != null
          ? String(employee.base_salary)
          : prefillFromInterview?.salary_expectation != null
            ? String(prefillFromInterview.salary_expectation)
            : "",
      food_allowance: employee?.food_allowance ? String(employee.food_allowance) : "",
      performance_bonus: employee?.performance_bonus ? String(employee.performance_bonus) : "",
      special_dates_bonus: employee?.special_dates_bonus ? String(employee.special_dates_bonus) : "",
      extralegal_allowance: employee?.extralegal_allowance ? String(employee.extralegal_allowance) : "",
      bank_account_number: employee?.bank_account_number ?? "",
      bank_account_type: (employee?.bank_account_type ?? "") as "ahorros" | "corriente" | "",
      bank_entity_id: employee?.bank_entity_id ?? "",
      notes: employee?.notes ?? "",
    },
  });

  const selectedJobPositionId = form.watch("job_position_id");
  // Tipos de servicio vinculados al cargo seleccionado (relación muchos a muchos en la
  // tabla puente job_position_service_types).
  const linkedServiceTypeIds = useMemo(
    () =>
      positionLinks
        .filter((l) => l.job_position_id === selectedJobPositionId)
        .map((l) => l.service_type_id),
    [positionLinks, selectedJobPositionId]
  );
  const selectedServiceTypeId = form.watch("service_type_id") || null;
  const costingRate = selectedServiceTypeId
    ? serviceCosting.find((c) => c.service_type_id === selectedServiceTypeId)?.employee_salary ?? null
    : null;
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

  // Mantiene coherente el tipo de servicio elegido con los vínculos del cargo: si el cargo
  // no tiene tipos vinculados se limpia; si tiene uno se asigna automáticamente; si tiene
  // varios, se conserva la elección del usuario mientras siga siendo válida.
  useEffect(() => {
    if (!catalogLoaded) return;
    const current = form.getValues("service_type_id");
    if (linkedServiceTypeIds.length === 0) {
      if (current) form.setValue("service_type_id", "");
    } else if (linkedServiceTypeIds.length === 1) {
      const only = linkedServiceTypeIds[0];
      if (current !== only) form.setValue("service_type_id", only);
    } else if (current && !linkedServiceTypeIds.includes(current)) {
      form.setValue("service_type_id", "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogLoaded, linkedServiceTypeIds]);

  const onSubmit = async (values: FormValues) => {
    // Si el cargo tiene varios tipos de servicio vinculados, el empleado debe elegir cuál
    // le aplica; se valida antes de hacer nada (p. ej. subir la foto).
    const linkedIds = positionLinks
      .filter((l) => l.job_position_id === values.job_position_id)
      .map((l) => l.service_type_id);
    if (linkedIds.length >= 2 && !linkedIds.includes(values.service_type_id || "")) {
      form.setError("service_type_id", {
        type: "manual",
        message: "Selecciona el tipo de servicio aplicable al empleado.",
      });
      return;
    }
    const serviceTypeIdToSave =
      linkedIds.length === 0
        ? null
        : linkedIds.length === 1
          ? linkedIds[0]
          : values.service_type_id || null;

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
      service_type_id: serviceTypeIdToSave,
      area_id: selectedPosition?.area_id ?? null,
      hire_date: values.hire_date || null,
      termination_date: values.termination_date || null,
      status: values.status,
      eps_id: values.eps_id || null,
      pension_fund_id: values.pension_fund_id || null,
      arl_id: values.arl_id || null,
      arl_risk_id: values.arl_risk_id || null,
      severance_fund_id: values.severance_fund_id || null,
      wellness_fund_id: values.wellness_fund_id || null,
      base_salary: values.base_salary ? Number(values.base_salary) : null,
      food_allowance: values.food_allowance ? Number(values.food_allowance) : 0,
      performance_bonus: values.performance_bonus ? Number(values.performance_bonus) : 0,
      special_dates_bonus: values.special_dates_bonus ? Number(values.special_dates_bonus) : 0,
      extralegal_allowance: values.extralegal_allowance ? Number(values.extralegal_allowance) : 0,
      bank_account_number: values.bank_account_number || null,
      bank_account_type: values.bank_account_type || null,
      bank_entity_id: values.bank_entity_id || null,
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
              <Label htmlFor="termination_date">Fecha de retiro</Label>
              <Input id="termination_date" type="date" {...form.register("termination_date")} />
              <p className="text-xs text-muted-foreground">Déjalo vacío si el empleado está activo.</p>
            </div>
            {linkedServiceTypeIds.length >= 2 && (
              <div className="space-y-2">
                <Label>Tipo de servicio</Label>
                <Select
                  value={form.watch("service_type_id")}
                  onValueChange={(v) => form.setValue("service_type_id", v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona el tipo de servicio" />
                  </SelectTrigger>
                  <SelectContent>
                    {linkedServiceTypeIds.map((id) => {
                      const st = serviceTypes.find((s) => s.id === id);
                      return (
                        <SelectItem key={id} value={id}>
                          {st?.name ?? "—"}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                {form.formState.errors.service_type_id && (
                  <p className="text-xs text-destructive">
                    {form.formState.errors.service_type_id.message}
                  </p>
                )}
                <p className="text-xs text-muted-foreground">
                  El cargo se asocia a varios tipos de servicio; elige cuál aplica a este empleado.
                </p>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="base_salary">Salario estimado (COP)</Label>
              <Input
                id="base_salary"
                type="number"
                step="any"
                min="0"
                disabled={costingRate != null}
                {...form.register("base_salary")}
              />
              {costingRate != null && (
                <p className="text-xs text-muted-foreground">
                  Definido automáticamente según el salario del empleado configurado en el costeo del
                  tipo de servicio aplicable al cargo.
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
              <Label>Riesgo ARL</Label>
              <Select
                value={form.watch("arl_risk_id") || NONE}
                onValueChange={(v) => form.setValue("arl_risk_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el riesgo" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {arlRisks.map((r) => (
                    <SelectItem key={r.id} value={r.id}>
                      {r.clase} + {r.nivel} + {r.porcentaje != null ? `${Number(r.porcentaje).toLocaleString("es-CO")}%` : "0%"}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">
                Concatenado: clase + nivel + porcentaje.
              </p>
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

          <div className="space-y-4 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Datos de pago</p>
              <p className="text-xs text-muted-foreground">
                Cuenta bancaria para consignar el pago de nómina del empleado.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="bank_account_number">Número de cuenta</Label>
                <Input id="bank_account_number" {...form.register("bank_account_number")} />
              </div>
              <div className="space-y-2">
                <Label>Tipo de cuenta</Label>
                <Select
                  value={form.watch("bank_account_type") || NONE}
                  onValueChange={(v) =>
                    form.setValue("bank_account_type", (v === NONE ? "" : v) as "ahorros" | "corriente" | "")
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona el tipo de cuenta" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    <SelectItem value="ahorros">Ahorros</SelectItem>
                    <SelectItem value="corriente">Corriente</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label>Banco</Label>
                <Select
                  value={form.watch("bank_entity_id") || NONE}
                  onValueChange={(v) => form.setValue("bank_entity_id", v === NONE ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecciona el banco" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {bankEntities.map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>

          <div className="space-y-4 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Bonos y auxilios no salariales</p>
              <p className="text-xs text-muted-foreground">
                Valores mensuales fijos que se suman al total devengado y al neto a pagar, pero no
                generan descuento de seguridad social ni base de cesantías, prima o vacaciones.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="food_allowance">Bono de alimentación (COP)</Label>
                <Input id="food_allowance" type="number" step="1000" {...form.register("food_allowance")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="performance_bonus">Bono de cumplimiento de metas (COP)</Label>
                <Input id="performance_bonus" type="number" step="1000" {...form.register("performance_bonus")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="special_dates_bonus">Bono de fechas especiales (COP)</Label>
                <Input id="special_dates_bonus" type="number" step="1000" {...form.register("special_dates_bonus")} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="extralegal_allowance">Auxilios/subsidio extralegal (COP)</Label>
                <Input id="extralegal_allowance" type="number" step="1000" {...form.register("extralegal_allowance")} />
              </div>
            </div>
          </div>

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
