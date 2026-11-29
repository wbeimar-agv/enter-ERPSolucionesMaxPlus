import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePhotoVisado } from "@/hooks/use-photo-visado";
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
import { CameraCaptureButton } from "@/components/shared/camera-capture-button";
import { Loader2, Plus, Camera, X, Upload } from "lucide-react";
import {
  type Employee,
  type UniformIssueType,
} from "@/lib/types";

interface ManualDeliveryDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: Employee[];
  issueTypes: UniformIssueType[];
  onSaved: () => void;
}

const NONE = "none";

export function ManualDeliveryDialog({
  open,
  onOpenChange,
  employees,
  issueTypes,
  onSaved,
}: ManualDeliveryDialogProps) {
  const { profile } = useAuth();
  const { visarPhoto } = usePhotoVisado();
  const [employeeId, setEmployeeId] = useState("");
  const [issueTypeId, setIssueTypeId] = useState("");
  const [itemsDescription, setItemsDescription] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoPreview, setPhotoPreview] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const activeEmployees = useMemo(
    () => employees.filter((e) => e.status === "activo"),
    [employees]
  );

  useEffect(() => {
    if (!open) return;
    setEmployeeId("");
    setIssueTypeId("");
    setItemsDescription("");
    setPhotoFile(null);
    setPhotoPreview(null);
  }, [open]);

  const selectedIssueType = issueTypes.find((t) => t.id === issueTypeId);

  const handlePhoto = async (file: File) => {
    const empName = employeeId ? activeEmployees.find((e) => e.id === employeeId)?.full_name : undefined;
    try {
      const blob = await visarPhoto(file, {
        contextLines: [empName, itemsDescription || undefined, "Dotación"].filter(Boolean),
      });
      const visadoFile = new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
      setPhotoFile(visadoFile);
      setPhotoPreview(URL.createObjectURL(visadoFile));
    } catch {
      setPhotoFile(file);
      setPhotoPreview(URL.createObjectURL(file));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employeeId) {
      toast.error("Selecciona el empleado");
      return;
    }
    if (!issueTypeId) {
      toast.error("Selecciona la novedad");
      return;
    }
    setSubmitting(true);
    const description =
      itemsDescription.trim() ||
      (selectedIssueType ? `Entrega manual por ${selectedIssueType.name}` : "Entrega manual");

    let photoUrl: string | null = null;
    if (photoFile) {
      const fileExt = (photoFile.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "");
      const filePath = `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("uniform-deliveries")
        .upload(filePath, photoFile, { upsert: true });
      if (uploadError) {
        setSubmitting(false);
        toast.error("No se pudo subir la foto", { description: uploadError.message });
        return;
      }
      photoUrl = supabase.storage.from("uniform-deliveries").getPublicUrl(filePath).data.publicUrl;
    }

    const { error } = await supabase.from("uniform_deliveries").insert({
      employee_id: employeeId,
      period_label: "Entrega manual",
      scheduled_date: new Date().toISOString().slice(0, 10),
      issue_type_id: issueTypeId,
      items_description: description,
      status: "pendiente",
      photo_url: photoUrl,
      created_by: profile?.id ?? null,
    });
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo registrar la entrega manual", { description: error.message });
      return;
    }
    toast.success("Entrega manual registrada", {
      description: "Quedó pendiente; fírmala desde la lista para confirmar el recibido.",
    });
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-md overflow-y-auto border-module-border">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Plus className="h-4 w-4 text-module" />
            Nueva entrega manual de dotación
          </DialogTitle>
          <DialogDescription>
            Registra una entrega adicional por novedad (daño, pérdida, cambio de talla). Quedará
            pendiente para firmar el recibido.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label>Empleado</Label>
            <SearchableSelect
              options={[
                { value: NONE, label: "Sin empleado" },
                ...activeEmployees.map((emp) => ({
                  value: emp.id,
                  label: `${emp.full_name}${emp.document_id ? ` — ${emp.document_id}` : ""}`,
                })),
              ]}
              value={employeeId || NONE}
              onValueChange={(v) => setEmployeeId(v === NONE ? "" : v)}
              placeholder="Selecciona el empleado"
              searchPlaceholder="Buscar por nombre o cédula..."
            />
          </div>
          <div className="space-y-2">
            <Label>Novedad</Label>
            <Select value={issueTypeId || NONE} onValueChange={(v) => setIssueTypeId(v === NONE ? "" : v)}>
              <SelectTrigger>
                <SelectValue placeholder="Selecciona la novedad" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>Sin novedad</SelectItem>
                {issueTypes.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {issueTypes.length === 0 && (
              <p className="text-xs text-muted-foreground">
                No hay novedades configuradas. Créalas en Tablas maestras › Inventario › Novedades de
                dotación.
              </p>
            )}
          </div>
          <div className="space-y-2">
            <Label htmlFor="manual-items">Descripción de los elementos (opcional)</Label>
            <Textarea
              id="manual-items"
              rows={3}
              placeholder={
                selectedIssueType
                  ? `Entrega manual por ${selectedIssueType.name}`
                  : "Describe los elementos entregados"
              }
              value={itemsDescription}
              onChange={(e) => setItemsDescription(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Foto de la entrega (opcional)</Label>
            {photoPreview ? (
              <div className="relative w-fit">
                <img src={photoPreview} alt="Foto de la entrega" className="h-32 rounded-lg border border-module-border object-cover" />
                <button
                  type="button"
                  onClick={() => { setPhotoFile(null); setPhotoPreview(null); }}
                  className="absolute -right-2 -top-2 rounded-full bg-destructive p-1 text-destructive-foreground"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-2">
                <CameraCaptureButton onCapture={handlePhoto} label="Tomar foto" />
                <label className="flex cursor-pointer items-center gap-2 rounded-md border border-dashed border-module-border p-3 text-sm text-muted-foreground hover:bg-module-soft">
                  <Upload className="h-4 w-4 text-module" />
                  Subir archivo
                  <input type="file" accept="image/*" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handlePhoto(f); }} />
                </label>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              Registrar entrega
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
