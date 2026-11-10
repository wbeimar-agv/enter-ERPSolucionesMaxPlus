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
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Loader2, Upload, X, FileText } from "lucide-react";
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
  const [supportFile, setSupportFile] = useState<File | null>(null);
  const [supportError, setSupportError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setSupportFile(null);
    setSupportError(null);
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

  const selectedTypeId = form.watch("event_type_id");
  const selectedType = eventTypes.find((t) => t.id === selectedTypeId);
  // Las incapacidades están relacionadas con EPS/ARL y exigen soporte.
  const isIncapacidad = selectedType?.code === "incapacidad";

  useEffect(() => {
    setSupportError(null);
  }, [selectedTypeId]);

  const handleSupportFile = (file: File) => {
    const isValid = file.type.startsWith("image/") || file.type === "application/pdf";
    if (!isValid) {
      setSupportError("Solo se permiten imágenes o PDF");
      return;
    }
    setSupportFile(file);
    setSupportError(null);
  };

  const clearSupportFile = () => {
    setSupportFile(null);
    setSupportError(null);
  };

  const onSubmit = async (values: FormValues) => {
    if (isIncapacidad && !supportFile) {
      setSupportError("El soporte es obligatorio para incapacidades (EPS/ARL)");
      return;
    }

    setSubmitting(true);

    let supportUrl: string | null = null;
    let supportFileName: string | null = null;
    if (supportFile) {
      const fileExt = supportFile.name.split(".").pop() || "bin";
      const filePath = `payroll-support/${values.employee_id}-${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("employee-documents")
        .upload(filePath, supportFile, { contentType: supportFile.type, upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir el soporte", { description: uploadError.message });
        return;
      }
      supportUrl = supabase.storage
        .from("employee-documents")
        .getPublicUrl(filePath).data.publicUrl;
      supportFileName = supportFile.name;
    }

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
      support_url: supportUrl,
      support_file_name: supportFileName,
    };

    const { error } = await supabase.from("payroll_events").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la novedad", { description: error.message });
      return;
    }
    toast.success("Novedad registrada, queda pendiente de aprobación");
    form.reset();
    setSupportFile(null);
    setSupportError(null);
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
              <SearchableSelect
                options={employees.map((e) => ({ value: e.id, label: e.full_name }))}
                value={form.watch("employee_id")}
                onValueChange={(v) => form.setValue("employee_id", v)}
                placeholder="Selecciona un empleado"
                searchPlaceholder="Buscar por nombre..."
              />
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
          <div className="space-y-2">
            <Label htmlFor="support-file">
              Soporte {isIncapacidad ? "(obligatorio)" : "(opcional)"}
            </Label>
            <p className="text-xs text-muted-foreground">
              {isIncapacidad
                ? "Carga el certificado de incapacidad emitido por EPS/ARL. Imagen o PDF."
                : "Adjunta un soporte de la novedad. Imagen o PDF."}
            </p>
            {supportFile ? (
              <div className="flex items-center gap-2 rounded-md border border-border bg-module-soft p-2">
                {supportFile.type.startsWith("image/") ? (
                  <img
                    src={URL.createObjectURL(supportFile)}
                    alt="Vista previa del soporte"
                    className="h-16 w-16 rounded object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded bg-background">
                    <FileText className="h-7 w-7 text-module" />
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{supportFile.name}</p>
                  <p className="text-xs text-muted-foreground">
                    {(supportFile.size / 1024).toFixed(0)} KB
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-destructive hover:text-destructive"
                  onClick={clearSupportFile}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-3 text-sm text-muted-foreground hover:bg-module-soft">
                <Upload className="h-4 w-4 text-module" />
                Subir imagen o PDF
                <input
                  id="support-file"
                  type="file"
                  accept="image/*,application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleSupportFile(f);
                  }}
                />
              </label>
            )}
            {supportError && (
              <p className="text-xs text-destructive">{supportError}</p>
            )}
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
