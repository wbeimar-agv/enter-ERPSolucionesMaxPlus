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
import {
  SPECIALTY_LABELS,
  type ArlProvider,
  type Employee,
  type EpsProvider,
  type PensionFund,
  type SeveranceFund,
  type WellnessFund,
} from "@/lib/types";

const schema = z.object({
  full_name: z.string().min(2, "Ingresa el nombre completo"),
  document_id: z.string().min(3, "Ingresa el número de documento"),
  phone: z.string().optional(),
  email: z.string().email("Correo inválido").optional().or(z.literal("")),
  specialty: z.enum(["aseo", "mantenimiento", "limpieza", "jardineria", "plomeria", "locativo_varios", "otro"]),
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
}

const NONE = "none";

export function EmployeeFormDialog({ open, onOpenChange, employee, onSaved }: EmployeeFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const isEdit = !!employee;

  const [epsOptions, setEpsOptions] = useState<EpsProvider[]>([]);
  const [pensionOptions, setPensionOptions] = useState<PensionFund[]>([]);
  const [arlOptions, setArlOptions] = useState<ArlProvider[]>([]);
  const [severanceOptions, setSeveranceOptions] = useState<SeveranceFund[]>([]);
  const [wellnessOptions, setWellnessOptions] = useState<WellnessFund[]>([]);

  useEffect(() => {
    if (!open) return;
    const load = async () => {
      const [eps, pension, arl, severance, wellness] = await Promise.all([
        supabase.from("eps_providers").select("*").eq("status", "activo").order("name"),
        supabase.from("pension_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("arl_providers").select("*").eq("status", "activo").order("name"),
        supabase.from("severance_funds").select("*").eq("status", "activo").order("name"),
        supabase.from("wellness_funds").select("*").eq("status", "activo").order("name"),
      ]);
      setEpsOptions(eps.data ?? []);
      setPensionOptions(pension.data ?? []);
      setArlOptions(arl.data ?? []);
      setSeveranceOptions(severance.data ?? []);
      setWellnessOptions(wellness.data ?? []);
    };
    load();
  }, [open]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      full_name: employee?.full_name ?? "",
      document_id: employee?.document_id ?? "",
      phone: employee?.phone ?? "",
      email: employee?.email ?? "",
      specialty: employee?.specialty ?? "otro",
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

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    const payload = {
      full_name: values.full_name,
      document_id: values.document_id,
      phone: values.phone || null,
      email: values.email || null,
      specialty: values.specialty,
      hire_date: values.hire_date || null,
      status: values.status,
      eps_id: values.eps_id || null,
      pension_fund_id: values.pension_fund_id || null,
      arl_id: values.arl_id || null,
      severance_fund_id: values.severance_fund_id || null,
      wellness_fund_id: values.wellness_fund_id || null,
      base_salary: values.base_salary ? Number(values.base_salary) : null,
      notes: values.notes || null,
    };

    const { error } = isEdit
      ? await supabase.from("employees").update(payload).eq("id", employee!.id)
      : await supabase.from("employees").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el empleado", { description: error.message });
      return;
    }
    toast.success(isEdit ? "Empleado actualizado" : "Empleado creado");
    onOpenChange(false);
    onSaved();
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
              <Label>Especialidad</Label>
              <Select
                value={form.watch("specialty")}
                onValueChange={(v) => form.setValue("specialty", v as FormValues["specialty"])}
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
              <Input id="base_salary" type="number" step="1000" {...form.register("base_salary")} />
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
