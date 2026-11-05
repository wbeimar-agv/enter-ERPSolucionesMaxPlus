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
import { Badge } from "@/components/ui/badge";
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
import { Loader2, Upload, FileText, X, Plus, Briefcase, ImageIcon } from "lucide-react";
import type { ResumeBankEntry } from "@/lib/types";

const NONE = "none";

/** Detecta si un nombre de archivo/URL corresponde a una imagen. */
function isImageFile(name: string | null | undefined): boolean {
  if (!name) return false;
  return /\.(png|jpe?g|gif|webp|bmp|tiff?)$/i.test(name);
}

const schema = z.object({
  full_name: z.string().min(2, "Ingresa el nombre completo"),
  document_id: z.string().optional(),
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

interface CargoRow {
  /** id local para keys de React */
  key: string;
  /** job_position_id seleccionado, o "" si vacío */
  job_position_id: string;
}

export function ResumeFormDialog({ open, onOpenChange, entry, onSaved }: ResumeFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const [jobPositions, setJobPositions] = useState<{ id: string; name: string }[]>([]);
  const [departments, setDepartments] = useState<{ id: string; name: string }[]>([]);
  const [cities, setCities] = useState<{ id: string; name: string; department_id: string }[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<{ id: string; name: string; city_id: string }[]>([]);
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  // Matriz de cargos aspirados (varios por hoja de vida).
  const [cargoRows, setCargoRows] = useState<CargoRow[]>([{ key: cryptoId(), job_position_id: "" }]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      full_name: entry?.full_name ?? "",
      document_id: entry?.document_id ?? "",
      department_id: entry?.department_id ?? "",
      city_id: entry?.city_id ?? "",
      neighborhood_id: entry?.neighborhood_id ?? "",
      phone: entry?.phone ?? "",
      email: entry?.email ?? "",
      notes: entry?.notes ?? "",
    },
  });

  // Carga cargos, ubicaciones y — si se edita — los cargos ya guardados en la
  // tabla de relación resume_job_positions.
  useEffect(() => {
    if (!open) return;
    setResumeFile(null);
    setCargoRows([{ key: cryptoId(), job_position_id: "" }]);
    Promise.all([
      supabase.from("job_positions").select("id, name").eq("status", "activo").order("name"),
      supabase.from("departments").select("id, name").eq("status", "activo").order("name"),
      supabase.from("cities").select("id, name, department_id").eq("status", "activo").order("name"),
      supabase.from("neighborhoods").select("id, name, city_id").eq("status", "activo").order("name"),
      entry
        ? supabase.from("resume_job_positions").select("job_position_id").eq("resume_id", entry.id)
        : Promise.resolve({ data: [] as { job_position_id: string }[], error: null }),
    ]).then(([jpRes, depRes, cityRes, nbRes, rjpRes]) => {
      setJobPositions(jpRes.data ?? []);
      setDepartments(depRes.data ?? []);
      setCities(cityRes.data ?? []);
      setNeighborhoods(nbRes.data ?? []);
      const existing = (rjpRes.data ?? []).map((r) => r.job_position_id);
      // Si hay cargos existentes, mostrarlos; si no, una fila vacía inicial.
      if (existing.length > 0) {
        setCargoRows(existing.map((jp) => ({ key: cryptoId(), job_position_id: jp })));
      } else if (entry?.job_position_id) {
        // Compatibilidad: si el registro tiene job_position_id pero no filas en la
        // tabla de relación, migrar ese cargo como primera fila.
        setCargoRows([{ key: cryptoId(), job_position_id: entry.job_position_id }]);
      } else {
        setCargoRows([{ key: cryptoId(), job_position_id: "" }]);
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, entry?.id]);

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

  const addCargoRow = () => {
    setCargoRows((rows) => [...rows, { key: cryptoId(), job_position_id: "" }]);
  };
  const updateCargoRow = (key: string, job_position_id: string) => {
    setCargoRows((rows) => rows.map((r) => (r.key === key ? { ...r, job_position_id } : r)));
  };
  const removeCargoRow = (key: string) => {
    setCargoRows((rows) => (rows.length > 1 ? rows.filter((r) => r.key !== key) : rows));
  };

  const jobName = (id: string) => jobPositions.find((p) => p.id === id)?.name ?? "—";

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

    // Cargos únicos seleccionados (ignorando vacíos y duplicados).
    const selectedCargoIds = Array.from(
      new Set(cargoRows.map((r) => r.job_position_id).filter(Boolean))
    );

    const payload = {
      full_name: values.full_name,
      document_id: values.document_id || null,
      // Mantener job_position_id (cargo principal) = primer cargo, por
      // compatibilidad con filtros y vistas existentes que lo usan.
      job_position_id: selectedCargoIds[0] ?? null,
      department_id: values.department_id && values.department_id !== NONE ? values.department_id : null,
      city_id: values.city_id && values.city_id !== NONE ? values.city_id : null,
      neighborhood_id: values.neighborhood_id && values.neighborhood_id !== NONE ? values.neighborhood_id : null,
      phone: values.phone || null,
      email: values.email || null,
      notes: values.notes || null,
      resume_url: resumeUrl,
      resume_name: resumeName,
    };

    let resumeId = entry?.id ?? null;
    if (entry) {
      const { error } = await supabase.from("resume_bank").update(payload).eq("id", entry.id);
      if (error) {
        setSubmitting(false);
        toast.error("No se pudo guardar", { description: error.message });
        return;
      }
    } else {
      const { data, error } = await supabase.from("resume_bank").insert(payload).select("id").single();
      if (error || !data) {
        setSubmitting(false);
        toast.error("No se pudo guardar", { description: error?.message });
        return;
      }
      resumeId = data.id;
    }

    // Sincronizar la tabla de relación resume_job_positions:
    // borrar las filas existentes y reinsertar las seleccionadas.
    if (resumeId) {
      const { error: delErr } = await supabase
        .from("resume_job_positions")
        .delete()
        .eq("resume_id", resumeId);
      if (delErr) {
        toast.error("No se actualizaron los cargos", { description: delErr.message });
      } else if (selectedCargoIds.length > 0) {
        const rows = selectedCargoIds.map((job_position_id) => ({ resume_id: resumeId, job_position_id }));
        const { error: insErr } = await supabase.from("resume_job_positions").insert(rows);
        if (insErr) {
          toast.error("No se guardaron algunos cargos", { description: insErr.message });
        }
      }
    }

    setSubmitting(false);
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
          </div>

          {/* Cargos aspirados — matriz de varios cargos con botón "Agregar cargo" */}
          <div className="space-y-2 rounded-lg border border-border p-3">
            <div className="flex items-center justify-between">
              <Label className="flex items-center gap-1.5 text-sm font-medium">
                <Briefcase className="h-3.5 w-3.5 text-primary" />
                Cargos aspirados
              </Label>
              <Button type="button" variant="outline" size="sm" onClick={addCargoRow}>
                <Plus className="h-3.5 w-3.5" />
                Agregar cargo
              </Button>
            </div>
            <p className="text-xs text-muted-foreground">
              Puedes registrar varios cargos para el mismo aspirante. El primero se conserva como
              cargo principal para los filtros del listado.
            </p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {cargoRows.map((row) => {
                const isDuplicate =
                  row.job_position_id &&
                  cargoRows.filter((r) => r.job_position_id === row.job_position_id).length > 1;
                return (
                  <div key={row.key} className="flex items-center gap-2">
                    <Select
                      value={row.job_position_id || NONE}
                      onValueChange={(v) => updateCargoRow(row.key, v === NONE ? "" : v)}
                    >
                      <SelectTrigger className="flex-1">
                        <SelectValue placeholder="Selecciona el cargo" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>Sin definir</SelectItem>
                        {jobPositions.map((p) => (
                          <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 shrink-0 text-destructive hover:text-destructive"
                      onClick={() => removeCargoRow(row.key)}
                      disabled={cargoRows.length === 1}
                      title="Quitar cargo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                );
              })}
            </div>
            {cargoRows.some((r) => r.job_position_id) && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {Array.from(new Set(cargoRows.map((r) => r.job_position_id).filter(Boolean))).map((id) => (
                  <Badge key={id} variant="secondary" className="gap-1">
                    <Briefcase className="h-3 w-3" />
                    {jobName(id)}
                  </Badge>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
            <Label>Hoja de vida (PDF o imagen)</Label>
            {entry?.resume_url && !resumeFile && (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
                {isImageFile(entry.resume_name) || isImageFile(entry.resume_url) ? (
                  <img
                    src={entry.resume_url}
                    alt={entry.resume_name ?? "Hoja de vida"}
                    className="h-12 w-12 rounded object-cover"
                  />
                ) : (
                  <FileText className="h-4 w-4 text-primary" />
                )}
                <a href={entry.resume_url} target="_blank" rel="noreferrer" className="flex-1 truncate text-sm text-primary hover:underline">
                  {entry.resume_name || "Hoja de vida actual"}
                </a>
              </div>
            )}
            {resumeFile ? (
              <div className="flex items-center gap-2 rounded-md border border-border bg-muted/40 p-2">
                {isImageFile(resumeFile.name) ? (
                  <img
                    src={URL.createObjectURL(resumeFile)}
                    alt={resumeFile.name}
                    className="h-12 w-12 rounded object-cover"
                  />
                ) : (
                  <FileText className="h-4 w-4 text-primary" />
                )}
                <span className="flex-1 truncate text-sm">{resumeFile.name}</span>
                <Button type="button" variant="ghost" size="icon" className="h-7 w-7 text-destructive" onClick={() => setResumeFile(null)}>
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-input p-3 text-sm text-muted-foreground hover:bg-accent">
                <Upload className="h-4 w-4" />
                Subir hoja de vida (PDF o imagen)
                <input
                  type="file"
                  accept="application/pdf,image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) setResumeFile(f);
                  }}
                />
              </label>
            )}
            <p className="flex items-center gap-1 text-xs text-muted-foreground">
              <ImageIcon className="h-3 w-3" />
              Formatos admitidos: PDF, JPG, PNG, GIF y WEBP.
            </p>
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

function cryptoId(): string {
  // crypto.randomUUID puede no estar disponible en entornos antiguos; fallback simple.
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
