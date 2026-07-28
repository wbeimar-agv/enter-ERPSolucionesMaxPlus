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
import { type Employee, type PayrollEventTypeCatalog } from "@/lib/types";

const schema = z.object({
  employee_id: z.string().min(1, "Selecciona un empleado"),
  event_type_id: z.string().min(1, "Selecciona un tipo de novedad"),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  hours: z.string().optional(),
  amount: z.string().optional(),
  description: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface PayrollEventFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  fixedEmployeeId?: string;
  onSaved: () => void;
}

export function PayrollEventFormDialog({
  open,
  onOpenChange,
  employees,
  fixedEmployeeId,
  onSaved,
}: PayrollEventFormDialogProps) {
  const { profile } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [eventTypes, setEventTypes] = useState<PayrollEventTypeCatalog[]>([]);

  useEffect(() => {
    if (!open) return;
    supabase
      .from("payroll_event_types")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data, error }) => {
        if (error) toast.error("No se cargaron los tipos de novedad", { description: error.message });
        setEventTypes(data ?? []);
      });
  }, [open]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      employee_id: fixedEmployeeId ?? "",
      event_type_id: "",
      start_date: "",
      end_date: "",
      hours: "",
      amount: "",
      description: "",
    },
    values: {
      employee_id: fixedEmployeeId ?? "",
      event_type_id: "",
      start_date: "",
      end_date: "",
      hours: "",
      amount: "",
      description: "",
    },
  });

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    const payload = {
      employee_id: values.employee_id,
      event_type_id: values.event_type_id,
      start_date: values.start_date,
      end_date: values.end_date || null,
      hours: values.hours ? Number(values.hours) : null,
      amount: values.amount ? Number(values.amount) : null,
      description: values.description || null,
      status: "pendiente" as const,
      created_by: profile?.id,
    };

    const { error } = await supabase.from("payroll_events").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la novedad", { description: error.message });
      return;
    }
    toast.success("Novedad registrada, queda pendiente de aprobación");
    form.reset();
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Registrar novedad de nómina</DialogTitle>
          <DialogDescription>
            Ausentismos, incapacidades, permisos, vacaciones, horas extra, bonificaciones y
            descuentos del empleado.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          {!fixedEmployeeId && (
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
          )}
          <div className="space-y-2">
            <Label>Tipo de novedad</Label>
            <Select
              value={form.watch("event_type_id")}
              onValueChange={(v) => form.setValue("event_type_id", v)}
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecciona un tipo" />
              </SelectTrigger>
              <SelectContent>
                {eventTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {form.formState.errors.event_type_id && (
              <p className="text-xs text-destructive">{form.formState.errors.event_type_id.message}</p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-4">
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
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="hours">Horas (tardanza / horas extra)</Label>
              <Input id="hours" type="number" step="0.5" {...form.register("hours")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount">Monto COP (bonos / descuentos / préstamos)</Label>
              <Input id="amount" type="number" step="1" {...form.register("amount")} />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea id="description" rows={3} {...form.register("description")} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar novedad
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
