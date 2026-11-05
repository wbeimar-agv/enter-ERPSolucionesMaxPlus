import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
import { Loader2, Upload, FileText, X, FileUp } from "lucide-react";
import { type Employee } from "@/lib/types";

const schema = z.object({
  contract_number: z.string().optional(),
  position_title: z.string().optional(),
  start_date: z.string().min(1, "Ingresa la fecha de inicio"),
  end_date: z.string().optional(),
  status: z.enum(["vigente", "vencido", "terminado"]),
});

type FormValues = z.infer<typeof schema>;

interface UploadContractDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee | null;
  onSaved: () => void;
}

/**
 * Diálogo para subir/importar un contrato físico digitalizado en PDF.
 * Registra un contrato en la hoja de vida del empleado con el PDF adjunto,
 * en lugar de generarlo digitalmente.
 */
export function UploadContractDialog({ open, onOpenChange, employee, onSaved }: UploadContractDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [pdfFile, setPdfFile] = useState<File | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      contract_number: "",
      position_title: employee?.job_position_id ? "" : "",
      start_date: employee?.hire_date ?? "",
      end_date: "",
      status: "vigente",
    },
  });

  useEffect(() => {
    if (!open) return;
    setPdfFile(null);
    form.reset({
      contract_number: "",
      position_title: "",
      start_date: employee?.hire_date ?? "",
      end_date: "",
      status: "vigente",
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, employee?.id]);

  const onSubmit = async (values: FormValues) => {
    if (!employee) return;
    if (!pdfFile) {
      toast.error("Selecciona el archivo PDF del contrato");
      return;
    }
    if (pdfFile.type !== "application/pdf") {
      toast.error("Solo se permiten archivos PDF");
      return;
    }
    setSubmitting(true);

    // Subir el PDF al bucket employee-documents.
    const path = `contrato-${employee.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.pdf`;
    const { error: upErr } = await supabase.storage
      .from("employee-documents")
      .upload(path, pdfFile, { upsert: true });
    if (upErr) {
      setSubmitting(false);
      toast.error("No se pudo subir el PDF", { description: upErr.message });
      return;
    }
    const pdfUrl = supabase.storage.from("employee-documents").getPublicUrl(path).data.publicUrl;

    // Crear el registro de contrato con el PDF adjunto.
    const payload = {
      employee_id: employee.id,
      job_position_id: employee.job_position_id ?? null,
      position_title: values.position_title || null,
      contract_number: values.contract_number || null,
      start_date: values.start_date,
      end_date: values.end_date || null,
      is_indefinite: !values.end_date,
      status: values.status,
      uploaded_pdf_url: pdfUrl,
      uploaded_pdf_name: pdfFile.name,
      days_of_week: [],
    };

    const { error } = await supabase.from("employee_contracts").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar el contrato", { description: error.message });
      return;
    }
    toast.success("Contrato físico digitalizado registrado");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <FileUp className="h-4 w-4 text-primary" />
            Subir contrato físico (PDF)
          </DialogTitle>
          <DialogDescription>
            Importa el PDF de un contrato físico digitalizado manualmente. Queda registrado en la
            hoja de vida del empleado como un contrato adjunto.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label>Archivo PDF del contrato <span className="text-destructive">*</span></Label>
            {pdfFile ? (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
                <FileText className="h-4 w-4 text-primary" />
                <span className="flex-1 truncate text-sm">{pdfFile.name}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 text-destructive"
                  onClick={() => setPdfFile(null)}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input p-3 text-sm text-muted-foreground hover:bg-accent">
                <Upload className="h-4 w-4" />
                Seleccionar PDF del contrato
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setPdfFile(f);
                  }}
                />
              </label>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>N.º contrato (opcional)</Label>
              <Input {...form.register("contract_number")} placeholder="Ej. C-2026-001" />
            </div>
            <div className="space-y-1.5">
              <Label>Cargo (opcional)</Label>
              <Input {...form.register("position_title")} placeholder="Cargo del empleado" />
            </div>
            <div className="space-y-1.5">
              <Label>Fecha inicio <span className="text-destructive">*</span></Label>
              <Input type="date" {...form.register("start_date")} />
              {form.formState.errors.start_date && (
                <p className="text-xs text-destructive">{form.formState.errors.start_date.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label>Fecha fin (opcional)</Label>
              <Input type="date" {...form.register("end_date")} />
            </div>
            <div className="col-span-2 space-y-1.5">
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

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar contrato
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
