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
import { Loader2, Plus, Trash2, CalendarDays } from "lucide-react";
import { PhotoUploadField } from "@/components/shared/photo-upload-field";
import { useAuth } from "@/hooks/use-auth";
import { sanitizeStorageKey } from "@/lib/storage";
import {
  type Area,
  type ArlProvider,
  type ArlRisk,
  type BankEntity,
  type DocumentType,
  type Employee,
  type EpsProvider,
  type GarmentSize,
  type InventoryItemType,
  type Interview,
  type JobPosition,
  type JobPositionServiceType,
  type PensionFund,
  type SeveranceFund,
  type ServiceCosting,
  type ServiceType,
  type WellnessFund,
  EDUCATION_LEVEL_LABELS,
} from "@/lib/types";
import { computeAge } from "@/lib/date-utils";
import { type PaymentBankAccount } from "@/lib/payment-formats";

const schema = z.object({
  full_name: z.string().min(2, "Ingresa el nombre completo"),
  document_id: z.string().min(3, "Ingresa el número de documento"),
  document_type_id: z.string().optional(),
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
  payment_bank_account_id: z.string().optional(),
  notes: z.string().optional(),
  birth_date: z.string().optional(),
  address: z.string().optional(),
  emergency_contact: z.string().optional(),
  education_level: z.string().optional(),
  gender: z.string().optional(),
  termination_reason: z.string().optional(),
  termination_reason_other: z.string().max(25, "Máximo 25 caracteres").optional(),
  is_special: z.boolean().optional(),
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
  const [paymentAccounts, setPaymentAccounts] = useState<PaymentBankAccount[]>([]);
  const [paymentFormats, setPaymentFormats] = useState<{ code: string; label: string }[]>([]);
  const [documentTypes, setDocumentTypes] = useState<DocumentType[]>([]);
  const [inventoryItemTypes, setInventoryItemTypes] = useState<InventoryItemType[]>([]);
  const [garmentSizes, setGarmentSizes] = useState<GarmentSize[]>([]);
  // Filas de talla/referencia de dotación por tipo de inventario.
  const [uniformRows, setUniformRows] = useState<{ key: string; inventory_item_type_id: string; garment_size_id: string }[]>([]);
  const areasMap = new Map(areas.map((a) => [a.id, a.name]));

  const { profile } = useAuth();
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoFieldKey, setPhotoFieldKey] = useState(0);
  const [resignationFile, setResignationFile] = useState<File | null>(null);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null);
    setPhotoRemoved(false);
    setPhotoFieldKey((k) => k + 1);
    setResignationFile(null);
    setCatalogLoaded(false);
    const load = async () => {
      const [eps, pension, arl, arlRisksRes, severance, wellness, jobPositions, costing, areasRes, bankEntitiesRes, serviceTypesRes, positionLinksRes, invTypesRes, sizesRes, docTypesRes, payAccountsRes, payFormatsRes, empUniformRes] = await Promise.all([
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
        supabase.from("inventory_item_types").select("id, name").eq("status", "activo").order("name"),
        supabase.from("garment_sizes").select("id, name").eq("status", "activo").order("name"),
        supabase.from("document_types").select("*").eq("status", "activo").order("code"),
        supabase.from("company_bank_accounts").select("id, bank_name, account_type, account_number, payment_format_code, bank_entity_id, is_payment_account").eq("is_payment_account", true).order("bank_name"),
        supabase.from("payment_formats").select("code, label").order("label"),
        employee
          ? supabase.from("employee_uniform_sizes").select("id, inventory_item_type_id, garment_size_id").eq("employee_id", employee.id)
          : Promise.resolve({ data: [] as { id: string; inventory_item_type_id: string; garment_size_id: string | null }[], error: null }),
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
      setInventoryItemTypes((invTypesRes.data ?? []) as InventoryItemType[]);
      setGarmentSizes((sizesRes.data ?? []) as GarmentSize[]);
      setDocumentTypes((docTypesRes.data ?? []) as DocumentType[]);
      setPaymentAccounts((payAccountsRes.data ?? []) as PaymentBankAccount[]);
      setPaymentFormats((payFormatsRes.data ?? []) as { code: string; label: string }[]);
      const existingUniform = (empUniformRes.data ?? []).map((r) => ({
        key: crypto.randomUUID(),
        inventory_item_type_id: r.inventory_item_type_id,
        garment_size_id: r.garment_size_id ?? "",
      }));
      setUniformRows(existingUniform.length > 0 ? existingUniform : []);
      setCatalogLoaded(true);
    };
    load();
  }, [open, employee?.id]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      full_name: employee?.full_name ?? prefillFromInterview?.candidate_name ?? "",
      document_id: employee?.document_id ?? prefillFromInterview?.candidate_document ?? "",
      document_type_id: employee?.document_type_id ?? "",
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
      payment_bank_account_id: employee?.payment_bank_account_id ?? "",
      notes: employee?.notes ?? "",
      birth_date: employee?.birth_date ?? "",
      address: employee?.address ?? "",
      emergency_contact: employee?.emergency_contact ?? "",
      education_level: employee?.education_level ?? "",
      gender: employee?.gender ?? "",
      termination_reason: employee?.termination_reason ?? "",
      termination_reason_other: employee?.termination_reason_other ?? "",
      is_special: employee?.is_special ?? false,
    },
  });

  const selectedJobPositionId = form.watch("job_position_id");
  // Detectar si el cargo seleccionado tiene plantilla de horario
  const [hasScheduleTemplate, setHasScheduleTemplate] = useState(false);
  useEffect(() => {
    if (!selectedJobPositionId || isEdit) {
      setHasScheduleTemplate(false);
      return;
    }
    supabase
      .from("job_position_weekly_schedules")
      .select("id", { count: "exact", head: true })
      .eq("job_position_id", selectedJobPositionId)
      .then(({ count }) => setHasScheduleTemplate((count ?? 0) > 0));
  }, [selectedJobPositionId, isEdit]);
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

    // Al retirar por renuncia voluntaria (nuevo retiro), exigir el documento soporte.
    const isNewRetirement =
      values.status === "inactivo" &&
      values.termination_reason === "renuncia_voluntaria" &&
      (!isEdit || employee?.status === "activo");
    if (isNewRetirement && !resignationFile) {
      toast.error("Carga el documento soporte de la renuncia (PDF o imagen)");
      return;
    }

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
      document_type_id: values.document_type_id || null,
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
      payment_bank_account_id: values.payment_bank_account_id || null,
      notes: values.notes || null,
      photo_url: photoUrl,
      birth_date: values.birth_date || null,
      address: values.address || null,
      emergency_contact: values.emergency_contact || null,
      education_level: values.education_level || null,
      gender: values.gender || null,
      termination_reason: values.status === "inactivo" ? (values.termination_reason || null) : null,
      termination_reason_other:
        values.status === "inactivo" && values.termination_reason === "otro"
          ? (values.termination_reason_other || null)
          : null,
      is_special: values.is_special ?? false,
    };

    const { data: savedEmployee, error } = isEdit
      ? await supabase.from("employees").update(payload).eq("id", employee!.id).select().single()
      : await supabase.from("employees").insert(payload).select().single();

    if (error || !savedEmployee) {
      setSubmitting(false);
      toast.error("No se pudo guardar el empleado", { description: error?.message });
      return;
    }

    // Sincronizar las tallas de dotación por tipo de inventario.
    const empId = savedEmployee.id;
    const validRows = uniformRows.filter((r) => r.inventory_item_type_id);
    // Borrar las existentes y reinsertar las seleccionadas.
    await supabase.from("employee_uniform_sizes").delete().eq("employee_id", empId);
    if (validRows.length > 0) {
      const inserts = validRows.map((r) => ({
        employee_id: empId,
        inventory_item_type_id: r.inventory_item_type_id,
        garment_size_id: r.garment_size_id || null,
      }));
      await supabase.from("employee_uniform_sizes").insert(inserts);
    }

    // Al retirar al empleado, cerrar su periodo de empleo activo registrando el motivo.
    if (values.status === "inactivo") {
      const { data: activeTenure } = await supabase
        .from("employee_tenures")
        .select("id")
        .eq("employee_id", empId)
        .eq("status", "activo")
        .maybeSingle();
      if (activeTenure) {
        await supabase
          .from("employee_tenures")
          .update({
            termination_date: values.termination_date || null,
            termination_reason: values.termination_reason || null,
            termination_reason_other:
              values.termination_reason === "otro" ? (values.termination_reason_other || null) : null,
            status: "cerrado",
            updated_at: new Date().toISOString(),
          })
          .eq("id", activeTenure.id);
      }
    }

    // Si el retiro es por renuncia voluntaria, cargar el documento soporte y
    // registrarlo en la hoja de vida del empleado (employee_documents).
    if (values.status === "inactivo" && values.termination_reason === "renuncia_voluntaria" && resignationFile) {
      const ext = (resignationFile.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `doc-${empId}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "bin"}`;
      const { error: upErr } = await supabase.storage
        .from("employee-documents")
        .upload(path, resignationFile, { upsert: true });
      if (upErr) {
        toast.error("No se pudo subir el documento soporte de la renuncia", { description: upErr.message });
      } else {
        const fileUrl = supabase.storage.from("employee-documents").getPublicUrl(path).data.publicUrl;
        await supabase.from("employee_documents").insert({
          employee_id: empId,
          document_type_id: null,
          name: "Soporte de renuncia voluntaria",
          file_url: fileUrl,
          content_type: resignationFile.type || null,
          uploaded_by: profile?.id ?? null,
        });
      }
    }

    // Al crear el empleado, importar automáticamente la plantilla de horario del cargo.
    if (!isEdit && values.job_position_id) {
      const { data: tplRows } = await supabase
        .from("job_position_weekly_schedules")
        .select("*")
        .eq("job_position_id", values.job_position_id);
      if (tplRows && tplRows.length > 0) {
        const schedInserts = tplRows.map((r: { day_of_week: number; is_working_day: boolean; start_time: string | null; end_time: string | null; breakfast_time: string | null; breakfast_duration_minutes: number; lunch_time: string | null; lunch_duration_minutes: number }) => ({
          employee_id: empId,
          day_of_week: r.day_of_week,
          is_working_day: r.is_working_day,
          start_time: r.start_time,
          end_time: r.end_time,
          breakfast_time: r.breakfast_time,
          breakfast_duration_minutes: r.breakfast_duration_minutes,
          lunch_time: r.lunch_time,
          lunch_duration_minutes: r.lunch_duration_minutes,
        }));
        const { error: schedErr } = await supabase.from("employee_weekly_schedules").insert(schedInserts);
        if (!schedErr) {
          toast.success("Horario semanal importado del cargo", {
            description: "Se precargó la plantilla de horario del cargo asignado. Puedes ajustarla en la ficha del empleado → Horario semanal.",
          });
        }
      }
    }

    setSubmitting(false);
    toast.success(isEdit ? "Empleado actualizado" : "Empleado creado", {
      description:
        isEdit && employee?.status === "activo" && values.status === "inactivo"
          ? "El acceso al sistema del empleado quedó inactivo."
          : undefined,
    });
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
            visadoContext={[
              form.watch("full_name") || undefined,
              form.watch("document_id") ? `CC ${form.watch("document_id")}` : undefined,
              "Empleado",
            ].filter(Boolean)}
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
              <Label>Tipo de identificación</Label>
              <Select
                value={form.watch("document_type_id") || NONE}
                onValueChange={(v) => form.setValue("document_type_id", v === NONE ? "" : v)}
              >
                <SelectTrigger><SelectValue placeholder="Selecciona el tipo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {documentTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.code} — {t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
              {hasScheduleTemplate && (
                <p className="flex items-center gap-1 text-xs text-success">
                  <CalendarDays className="h-3 w-3" />
                  Este cargo tiene plantilla de horario semanal. Se cargará automáticamente al crear el empleado.
                </p>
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
            <div className="flex items-center gap-2 pt-6">
              <input
                id="emp-is-special"
                type="checkbox"
                checked={form.watch("is_special") ?? false}
                onChange={(e) => form.setValue("is_special", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <Label htmlFor="emp-is-special" className="text-sm">Empresa especial</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Marca este empleado para gestionarlo en el módulo de Empresas especial (no aparece en informes del módulo normal).
            </p>
            <div className="space-y-2">
              <Label htmlFor="hire_date">Fecha de ingreso</Label>
              <Input id="hire_date" type="date" {...form.register("hire_date")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="termination_date">Fecha de retiro</Label>
              <Input id="termination_date" type="date" {...form.register("termination_date")} />
              <p className="text-xs text-muted-foreground">Déjalo vacío si el empleado está activo.</p>
            </div>
            {form.watch("status") === "inactivo" && (
              <div className="space-y-2">
                <Label>Motivo de retiro</Label>
                <Select
                  value={form.watch("termination_reason") || NONE}
                  onValueChange={(v) => form.setValue("termination_reason", v === NONE ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="Selecciona el motivo" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    <SelectItem value="renuncia_voluntaria">Renuncia Voluntaria</SelectItem>
                    <SelectItem value="vencimiento_contrato">Vencimiento de Contrato</SelectItem>
                    <SelectItem value="terminacion_justa_causa">Terminación Por Justa Causa</SelectItem>
                    <SelectItem value="terminacion_sin_justa_causa">Terminación Sin Justa Causa</SelectItem>
                    <SelectItem value="fuerza_mayor">Fuerza Mayor</SelectItem>
                    <SelectItem value="otro">Otro</SelectItem>
                  </SelectContent>
                </Select>
                {form.watch("termination_reason") === "otro" && (
                  <Input
                    placeholder="Especifica el motivo (máx. 25 caracteres)"
                    maxLength={25}
                    {...form.register("termination_reason_other")}
                  />
                )}
                {form.watch("termination_reason") === "renuncia_voluntaria" && (
                  <div className="space-y-1">
                    <Label className="text-xs">Documento soporte de la renuncia</Label>
                    <Input
                      type="file"
                      accept=".pdf,image/*"
                      onChange={(e) => setResignationFile(e.target.files?.[0] ?? null)}
                    />
                    <p className="text-xs text-muted-foreground">
                      Carga la carta de renuncia en PDF o imagen. Se incluirá en la hoja de vida.
                      {resignationFile ? ` Archivo: ${resignationFile.name}` : ""}
                    </p>
                  </div>
                )}
              </div>
            )}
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

          {/* Datos demográficos y de contacto */}
          <div className="space-y-4 rounded-lg border border-border p-3">
            <div>
              <p className="text-sm font-semibold text-foreground">Datos personales y contacto</p>
              <p className="text-xs text-muted-foreground">
                Fecha de nacimiento, dirección, contacto de emergencia, escolaridad y género.
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="birth_date">Fecha de nacimiento</Label>
                <Input id="birth_date" type="date" {...form.register("birth_date")} />
                {form.watch("birth_date") && (
                  <p className="text-xs text-muted-foreground">
                    Edad: <span className="font-medium text-foreground">{computeAge(form.watch("birth_date"))}</span>
                  </p>
                )}
              </div>
              <div className="space-y-2">
                <Label>Género</Label>
                <Select
                  value={form.watch("gender") || NONE}
                  onValueChange={(v) => form.setValue("gender", v === NONE ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="Selecciona el género" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    <SelectItem value="masculino">Masculino</SelectItem>
                    <SelectItem value="femenino">Femenino</SelectItem>
                    <SelectItem value="otro">Otro</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Escolaridad</Label>
                <Select
                  value={form.watch("education_level") || NONE}
                  onValueChange={(v) => form.setValue("education_level", v === NONE ? "" : v)}
                >
                  <SelectTrigger><SelectValue placeholder="Selecciona el nivel" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {(Object.keys(EDUCATION_LEVEL_LABELS) as (keyof typeof EDUCATION_LEVEL_LABELS)[]).map((k) => (
                      <SelectItem key={k} value={k}>{EDUCATION_LEVEL_LABELS[k]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label htmlFor="emergency_contact">Contacto de emergencia</Label>
                <Input id="emergency_contact" placeholder="Nombre y teléfono" {...form.register("emergency_contact")} />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="address">Dirección de residencia</Label>
                <Input id="address" placeholder="Dirección completa" {...form.register("address")} />
              </div>
            </div>
          </div>

          {/* Cuadrante de Dotación — tallas/referencias por tipo de inventario */}
          <div className="space-y-4 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">Dotación</p>
                <p className="text-xs text-muted-foreground">
                  Registra la talla/referencia del empleado por cada tipo de inventario.
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() =>
                  setUniformRows((rows) => [
                    ...rows,
                    { key: crypto.randomUUID(), inventory_item_type_id: "", garment_size_id: "" },
                  ])
                }
              >
                <Plus className="h-3.5 w-3.5" />
                Agregar
              </Button>
            </div>
            {uniformRows.length === 0 ? (
              <p className="py-3 text-center text-xs text-muted-foreground">
                Sin tallas registradas. Presiona "Agregar" para registrar una.
              </p>
            ) : (
              <div className="space-y-2">
                {uniformRows.map((row) => (
                  <div key={row.key} className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
                    <Select
                      value={row.inventory_item_type_id || NONE}
                      onValueChange={(v) =>
                        setUniformRows((rows) =>
                          rows.map((r) => (r.key === row.key ? { ...r, inventory_item_type_id: v === NONE ? "" : v } : r))
                        )
                      }
                    >
                      <SelectTrigger><SelectValue placeholder="Tipo de inventario" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Sin definir</SelectItem>
                        {inventoryItemTypes.map((t) => (
                          <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Select
                      value={row.garment_size_id || NONE}
                      onValueChange={(v) =>
                        setUniformRows((rows) =>
                          rows.map((r) => (r.key === row.key ? { ...r, garment_size_id: v === NONE ? "" : v } : r))
                        )
                      }
                    >
                      <SelectTrigger><SelectValue placeholder="Talla / referencia" /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Sin definir</SelectItem>
                        {garmentSizes.map((s) => (
                          <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-9 w-9 text-destructive hover:text-destructive"
                      onClick={() => setUniformRows((rows) => rows.filter((r) => r.key !== row.key))}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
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
              <div className="space-y-2 sm:col-span-2">
                <Label>Banco para reporte pago/banco</Label>
                <Select
                  value={form.watch("payment_bank_account_id") || NONE}
                  onValueChange={(v) => form.setValue("payment_bank_account_id", v === NONE ? "" : v)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Sin definir" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {paymentAccounts.map((a) => {
                      const fmt = paymentFormats.find((f) => f.code === a.payment_format_code);
                      return (
                        <SelectItem key={a.id} value={a.id}>
                          {a.bank_name} · {a.account_number}{fmt ? ` (${fmt.label})` : ""}
                        </SelectItem>
                      );
                    })}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">
                  Indica por qué banco de la empresa se genera el reporte de pago/banco del empleado,
                  según el formato asociado a la cuenta.
                </p>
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
