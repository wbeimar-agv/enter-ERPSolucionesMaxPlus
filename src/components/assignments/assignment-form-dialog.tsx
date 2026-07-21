import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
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
import {
  DAYS_OF_WEEK,
  SPECIALTY_LABELS,
  type Assignment,
  type Client,
  type ClientSite,
  type Employee,
} from "@/lib/types";

const schema = z.object({
  employee_id: z.string().min(1, "Selecciona un empleado"),
  client_id: z.string().min(1, "Selecciona un cliente"),
  site_id: z.string().optional(),
  service_type: z.enum(["aseo", "mantenimiento", "limpieza", "jardineria", "plomeria", "locativo_varios", "otro"]),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  shift_start_time: z.string().optional(),
  shift_end_time: z.string().optional(),
  status: z.enum(["activa", "finalizada"]),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface AssignmentFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  assignment?: Assignment | null;
  employees: Employee[];
  clients: Client[];
  sites: ClientSite[];
  onSaved: () => void;
}

export function AssignmentFormDialog({
  open,
  onOpenChange,
  assignment,
  employees,
  clients,
  sites,
  onSaved,
}: AssignmentFormDialogProps) {
  const { profile } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [selectedDays, setSelectedDays] = useState<string[]>(assignment?.days_of_week ?? []);
  const isEdit = !!assignment;

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      employee_id: assignment?.employee_id ?? "",
      client_id: assignment?.client_id ?? "",
      site_id: assignment?.site_id ?? "",
      service_type: assignment?.service_type ?? "otro",
      start_date: assignment?.start_date ?? "",
      end_date: assignment?.end_date ?? "",
      shift_start_time: assignment?.shift_start_time ?? "",
      shift_end_time: assignment?.shift_end_time ?? "",
      status: assignment?.status ?? "activa",
      notes: assignment?.notes ?? "",
    },
  });

  useEffect(() => {
    setSelectedDays(assignment?.days_of_week ?? []);
  }, [assignment]);

  const selectedClientId = form.watch("client_id");
  const filteredSites = sites.filter((s) => s.client_id === selectedClientId);

  // Al crear una nueva asignación, si el cliente tiene un contrato vigente, se sugieren sus
  // datos (servicio, horario, días) como valores por defecto editables — no se bloquea nada.
  useEffect(() => {
    if (isEdit || !selectedClientId) return;
    const loadContractDefaults = async () => {
      const { data } = await supabase
        .from("client_contracts")
        .select("*")
        .eq("client_id", selectedClientId)
        .eq("status", "vigente")
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (!data) return;
      form.setValue("service_type", data.service_type);
      if (data.shift_start_time) form.setValue("shift_start_time", data.shift_start_time);
      if (data.shift_end_time) form.setValue("shift_end_time", data.shift_end_time);
      if (data.days_of_week.length) setSelectedDays(data.days_of_week);
      toast.info("Se sugirieron horario y servicio según el contrato vigente del cliente", {
        description: "Puedes editarlos libremente.",
      });
    };
    loadContractDefaults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedClientId, isEdit]);

  const toggleDay = (day: string) => {
    setSelectedDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    const payload = {
      employee_id: values.employee_id,
      client_id: values.client_id,
      site_id: values.site_id || null,
      service_type: values.service_type,
      start_date: values.start_date,
      end_date: values.end_date || null,
      shift_start_time: values.shift_start_time || null,
      shift_end_time: values.shift_end_time || null,
      status: values.status,
      notes: values.notes || null,
      days_of_week: selectedDays,
      ...(isEdit ? {} : { created_by: profile?.id }),
    };

    const { error } = isEdit
      ? await supabase.from("assignments").update(payload).eq("id", assignment!.id)
      : await supabase.from("assignments").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la asignación", { description: error.message });
      return;
    }
    toast.success(isEdit ? "Asignación actualizada" : "Asignación creada");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar asignación" : "Nueva asignación"}</DialogTitle>
          <DialogDescription>
            Programa al empleado en un cliente/sede, con su horario y días de servicio.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Empleado</Label>
              <Select value={form.watch("employee_id")} onValueChange={(v) => form.setValue("employee_id", v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un empleado" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.employee_id && (
                <p className="text-xs text-destructive">{form.formState.errors.employee_id.message}</p>
              )}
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
              <Label>Cliente</Label>
              <Select
                value={form.watch("client_id")}
                onValueChange={(v) => {
                  form.setValue("client_id", v);
                  form.setValue("site_id", "");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un cliente" />
                </SelectTrigger>
                <SelectContent>
                  {clients.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {form.formState.errors.client_id && (
                <p className="text-xs text-destructive">{form.formState.errors.client_id.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label>Sede (opcional)</Label>
              <Select
                value={form.watch("site_id") || "none"}
                onValueChange={(v) => form.setValue("site_id", v === "none" ? "" : v)}
                disabled={!selectedClientId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Sede principal" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sin sede específica</SelectItem>
                  {filteredSites.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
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
              <Label htmlFor="end_date">Fecha fin (opcional)</Label>
              <Input id="end_date" type="date" {...form.register("end_date")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="shift_start_time">Hora inicio turno</Label>
              <Input id="shift_start_time" type="time" {...form.register("shift_start_time")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="shift_end_time">Hora fin turno</Label>
              <Input id="shift_end_time" type="time" {...form.register("shift_end_time")} />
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
                  <SelectItem value="activa">Activa</SelectItem>
                  <SelectItem value="finalizada">Finalizada</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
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
          <div className="space-y-2">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" rows={2} {...form.register("notes")} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Guardar cambios" : "Crear asignación"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
