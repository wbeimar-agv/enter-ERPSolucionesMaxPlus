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
import { Loader2, Upload, FileText, X } from "lucide-react";
import type { ResumeBankEntry } from "@/lib/types";

const NONE = "none";

const schema = z.object({
  full_name: z.string().min(2, "Ingresa el nombre completo"),
  document_id: z.string().optional(),
  job_position_id: z.string().optional(),
  department_id: z.string().optional(),
  city_id: z.string().optional(),
  neighborhood_id: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email("Correo inválido").optional().or(z.literal("")),
  notes: z.string().optional(),
});

type FormValues = z.infer<typeof schema>;

interface ResumeFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  entry?: ResumeBankEntry | null;
  onSaved: () => void;
}

export function ResumeFormDialog({ open, onOpenChange, entry, onSaved }: ResumeFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [jobPositions, setJobPositions] = useState<{ id: string; name: string }[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [cities, setCities] = useState<{ id: string; name: string; department_id: string }[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<{ id: string; name: string; city_id: string }[]>([]);
  const [resumeFile, setResumeFile] = useState<File | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      full_name: entry?.full_name ?? "",
      document_id: entry?.document_id ?? "",
      job_position_id: entry?.job_position_id ?? "",
      department_id: entry?.department_id ?? "",
      city_id: entry?.city_id ?? "",
      neighborhood_id: entry?.neighborhood_id ?? "",
      phone: entry?.phone ?? "",
      email: entry?.email ?? "",
      notes: entry?.notes ?? "",
    },
  });

  useEffect(() => {
    if (!open) return;
    setResumeFile(null);
    Promise.all([
      supabase.from("job_positions").select("id, name").eq("status", "activo").order("name"),
      supabase.from("departments").select("id, name").eq("status", "activo").order("name"),
      supabase.from("cities").select("id, name, department_id").eq("status", "activo").order("name"),
      supabase.from("neighborhoods").select("id, name, city_id").eq("status", "activo").order("name"),
    ]).then(([jpRes, depRes, cityRes, nbRes]) => {
      setJobPositions(jpRes.data ?? []);
      setDepartments(depRes.data ?? []);
      setCities(cityRes.data ?? []);
      setNeighborhoods(nbRes.data ?? []);
    });
  }, [open]);

  const watchedDept = form.watch("department_id");
  const watchedCity = form.watch("city_id");

  const filteredCities = watchedDept
    ? cities.filter((c) => c.department_id === watchedDept)
    : cities;
  const filteredNeighborhoods = watchedCity
    ? neighborhoods.filter((n) => n.city_id === watchedCity)
    : neighborhoods;

  // Reset dependents when parent changes.
  useEffect(() => {
    if (watchedDept && form.watch("city_id")) {
      const city = cities.find((c) => c.id === form.watch("city_id"));
      if (city && city.department_id !== watchedDept) {
        form.setValue("city_id", "");
        form.setValue("neighborhood_id", "");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedDept]);

  useEffect(() => {
    if (watchedCity && form.watch("neighborhood_id")) {
      const nb = neighborhoods.find((n) => n.id === form.watch("neighborhood_id"));
      if (nb && nb.city_id !== watchedCity) {
        form.setValue("neighborhood_id", "");
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [watchedCity]);

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);
    let resumeUrl = entry?.resume_url ?? null;
    let resumeName = entry?.resume_name ?? null;

    if (resumeFile) {
      const fileExt = (resumeFile.name.split(".").pop() || "pdf").toLowerCase().replace(/[^a-z0-9]/g, "");
      const path = `resume-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
      const { error: upErr } = await supabase.storage
        .from("resume-bank")
        .upload(path, resumeFile, { upsert: true });
      if (upErr) {
        setSubmitting(false);
        toast.error("No se pudo subir la hoja de vida", { description: upErr.message });
        return;
      }
      resumeUrl = supabase.storage.from("resume-bank").getPublicUrl(path).data.publicUrl;
      resumeName = resumeFile.name;
    }

    const payload = {
      full_name: values.full_name,
      document_id: values.document_id || null,
      job_position_id: values.job_position_id && values.job_position_id !== NONE ? values.job_position_id : null,
      department_id: values.department_id && values.department_id !== NONE ? values.department_id : null,
      city_id: values.city_id && values.city_id !== NONE ? values.city_id : null,
      neighborhood_id: values.neighborhood_id && values.neighborhood_id !== NONE ? values.neighborhood_id : null,
      phone: values.phone || null,
      email: values.email || null,
      notes: values.notes || null,
      resume_url: resumeUrl,
      resume_name: resumeName,
    };

    const { error } = entry
      ? await supabase.from("resume_bank").update(payload).eq("id", entry.id)
      : await supabase.from("resume_bank").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success(entry ? "Hoja de vida actualizada" : "Hoja de vida registrada");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{entry ? "Editar hoja de vida" : "Nueva hoja de vida"}</DialogTitle>
          <DialogDescription>
            Registra los datos del aspirante y adjunta su hoja de vida en PDF.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="full_name">Nombre completo <span className="text-destructive">*</span></Label>
              <Input id="full_name" {...form.register("full_name")} />
              {form.formState.errors.full_name && (
                <p className="text-xs text-destructive">{form.formState.errors.full_name.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="document_id">Documento</Label>
              <Input id="document_id" {...form.register("document_id")} />
            </div>
            <div className="space-y-2">
              <Label>Cargo aspirado</Label>
              <Select
                value={form.watch("job_position_id") || NONE}
                onValueChange={(v) => form.setValue("job_position_id", v === NONE ? "" : v)}
              >
                <SelectTrigger><SelectValue placeholder="Selecciona el cargo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {jobPositions.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Departamento</Label>
              <Select
                value={form.watch("department_id") || NONE}
                onValueChange={(v) => form.setValue("department_id", v === NONE ? "" : v)}
              >
                <SelectTrigger><SelectValue placeholder="Selecciona el departamento" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Ciudad</Label>
              <Select
                value={form.watch("city_id") || NONE}
                onValueChange={(v) => form.setValue("city_id", v === NONE ? "" : v)}
                disabled={!watchedDept}
              >
                <SelectTrigger><SelectValue placeholder={watchedDept ? "Selecciona la ciudad" : "Selecciona departamento primero"} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {filteredCities.map((c) => (
                    <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Barrio</Label>
              <Select
                value={form.watch("neighborhood_id") || NONE}
                onValueChange={(v) => form.setValue("neighborhood_id", v === NONE ? "" : v)}
                disabled={!watchedCity}
              >
                <SelectTrigger><SelectValue placeholder={watchedCity ? "Selecciona el barrio" : "Selecciona ciudad primero"} /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {filteredNeighborhoods.map((n) => (
                    <SelectItem key={n.id} value={n.id}>{n.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="phone">Teléfono</Label>
              <Input id="phone" {...form.register("phone")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">Correo</Label>
              <Input id="email" type="email" {...form.register("email")} />
              {form.formState.errors.email && (
                <p className="text-xs text-destructive">{form.formState.errors.email.message}</p>
              )}
            </div>
          </div>

          <div className="space-y-2">
            <Label>Hoja de vida (PDF)</Label>
            {entry?.resume_url && !resumeFile && (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
                <FileText className="h-4 w-4 text-primary" />
                <a href={entry.resume_url} target="_blank" rel="noreferrer" className="flex-1 truncate text-sm text-primary hover:underline">
                  {entry.resume_name || "Hoja de vida actual"}
                </a>
              </div>
            )}
            {resumeFile ? (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
                <FileText className="h-4 w-4 text-primary" />
                <span className="flex-1 truncate text-sm">{resumeFile.name}</span>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => setResumeFile(null)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input p-3 text-sm text-muted-foreground hover:bg-accent">
                <Upload className="h-4 w-4" />
                Subir hoja de vida (PDF)
                <input
                  type="file"
                  accept="application/pdf"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setResumeFile(f);
                  }}
                />
              </label>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="notes">Notas</Label>
            <Textarea id="notes" rows={2} {...form.register("notes")} />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancelar</Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {entry ? "Guardar cambios" : "Registrar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
