import { useEffect } from "react";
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
import {
  SGSST_AUDIENCE_LABELS,
  SGSST_STATUS_LABELS,
  type SgsstAudience,
  type SgsstSurvey,
  type SgsstSurveyStatus,
} from "@/lib/types";

const schema = z.object({
  title: z.string().min(1, "Ingresa el título de la encuesta"),
  description: z.string().optional(),
  audience: z.enum(["empleado", "cliente"]),
  status: z.enum(["borrador", "abierta", "cerrada"]),
});

type FormValues = z.infer<typeof schema>;

interface SurveyFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  survey?: SgsstSurvey | null;
  onSaved: (id: string) => void;
}

export function SurveyFormDialog({ open, onOpenChange, survey, onSaved }: SurveyFormDialogProps) {
  const { profile } = useAuth();
  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      title: survey?.title ?? "",
      description: survey?.description ?? "",
      audience: (survey?.audience ?? "empleado") as SgsstAudience,
      status: (survey?.status ?? "borrador") as SgsstSurveyStatus,
    },
  });

  useEffect(() => {
    form.reset({
      title: survey?.title ?? "",
      description: survey?.description ?? "",
      audience: (survey?.audience ?? "empleado") as SgsstAudience,
      status: (survey?.status ?? "borrador") as SgsstSurveyStatus,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [survey, open]);

  const submitting = form.formState.isSubmitting;

  const onSubmit = async (values: FormValues) => {
    const payload = {
      title: values.title,
      description: values.description || null,
      audience: values.audience,
      status: values.status,
      created_by: profile?.id ?? null,
    };
    const { data: saved, error } = survey
      ? await supabase.from("sgsst_surveys").update(payload).eq("id", survey.id).select().single()
      : await supabase.from("sgsst_surveys").insert(payload).select().single();
    if (error || !saved) {
      toast.error("No se pudo guardar la encuesta", { description: error?.message });
      return;
    }
    toast.success(survey ? "Encuesta actualizada" : "Encuesta creada");
    onSaved(saved.id);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{survey ? "Editar encuesta" : "Nueva encuesta SGSST"}</DialogTitle>
          <DialogDescription>
            Define el título, la audiencia y el estado. Las preguntas y destinatarios se configuran en el detalle.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="title">Título <span className="text-destructive">*</span></Label>
            <Input id="title" {...form.register("title")} />
            {form.formState.errors.title && (
              <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="description">Descripción</Label>
            <Textarea id="description" rows={3} {...form.register("description")} />
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label>Audiencia</Label>
              <Select
                value={form.watch("audience")}
                onValueChange={(v) => form.setValue("audience", v as SgsstAudience)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SGSST_AUDIENCE_LABELS) as SgsstAudience[]).map((a) => (
                    <SelectItem key={a} value={a}>
                      {SGSST_AUDIENCE_LABELS[a]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Estado</Label>
              <Select
                value={form.watch("status")}
                onValueChange={(v) => form.setValue("status", v as SgsstSurveyStatus)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {(Object.keys(SGSST_STATUS_LABELS) as SgsstSurveyStatus[]).map((s) => (
                    <SelectItem key={s} value={s}>
                      {SGSST_STATUS_LABELS[s]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {survey ? "Guardar cambios" : "Crear encuesta"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
