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
import { Loader2 } from "lucide-react";
import { PhotoUploadField } from "@/components/shared/photo-upload-field";
import { sanitizeStorageKey } from "@/lib/storage";
import type { City, Client, ClientBusinessType, Department, Neighborhood } from "@/lib/types";

const schema = z.object({
  name: z.string().min(2, "Ingresa el nombre del cliente"),
  nit: z.string().optional(),
  business_type_id: z.string().optional(),
  address: z.string().optional(),
  location_url: z.string().optional(),
  department_id: z.string().optional(),
  city_id: z.string().optional(),
  neighborhood_id: z.string().optional(),
  contact_name: z.string().optional(),
  contact_phone: z.string().optional(),
  contact_mobile: z.string().optional(),
  contact_email: z.string().email("Correo inválido").optional().or(z.literal("")),
  legal_rep_name: z.string().optional(),
  legal_rep_document_id: z.string().optional(),
  legal_rep_phone: z.string().optional(),
  legal_rep_department_id: z.string().optional(),
  legal_rep_city_id: z.string().optional(),
  status: z.enum(["activo", "inactivo"]),
  is_special: z.boolean().optional(),
});

type FormValues = z.infer<typeof schema>;

interface ClientFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  client?: Client | null;
  prefillData?: Partial<{
    name: string;
    nit: string;
    address: string;
    contact_name: string;
    contact_phone: string;
    contact_email: string;
    legal_rep_name: string;
    legal_rep_phone: string;
  }> | null;
  onSaved: () => void;
}

const NONE = "none";

export function ClientFormDialog({ open, onOpenChange, client, prefillData, onSaved }: ClientFormDialogProps) {
  const [submitting, setSubmitting] = useState(false);
  const isEdit = !!client;

  const [departments, setDepartments] = useState<Department[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [neighborhoods, setNeighborhoods] = useState<Neighborhood[]>([]);
  const [businessTypes, setBusinessTypes] = useState<ClientBusinessType[]>([]);
  const [legalRepCities, setLegalRepCities] = useState<City[]>([]);

  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoRemoved, setPhotoRemoved] = useState(false);
  const [photoFieldKey, setPhotoFieldKey] = useState(0);

  useEffect(() => {
    if (!open) return;
    setPhotoFile(null);
    setPhotoRemoved(false);
    setPhotoFieldKey((k) => k + 1);
    supabase
      .from("departments")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setDepartments(data ?? []));
    supabase
      .from("client_business_types")
      .select("*")
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setBusinessTypes(data ?? []));
  }, [open, client?.id]);

  const form = useForm<FormValues>({
    resolver: zodResolver(schema),
    values: {
      name: client?.name ?? prefillData?.name ?? "",
      nit: client?.nit ?? prefillData?.nit ?? "",
      business_type_id: client?.business_type_id ?? "",
      address: client?.address ?? prefillData?.address ?? "",
      location_url: client?.location_url ?? "",
      department_id: client?.department_id ?? "",
      city_id: client?.city_id ?? "",
      neighborhood_id: client?.neighborhood_id ?? "",
      contact_name: client?.contact_name ?? prefillData?.contact_name ?? "",
      contact_phone: client?.contact_phone ?? prefillData?.contact_phone ?? "",
      contact_mobile: client?.contact_mobile ?? "",
      contact_email: client?.contact_email ?? prefillData?.contact_email ?? "",
      legal_rep_name: client?.legal_rep_name ?? prefillData?.legal_rep_name ?? "",
      legal_rep_document_id: client?.legal_rep_document_id ?? "",
      legal_rep_phone: client?.legal_rep_phone ?? prefillData?.legal_rep_phone ?? "",
      legal_rep_department_id: client?.legal_rep_department_id ?? "",
      legal_rep_city_id: client?.legal_rep_city_id ?? "",
      status: client?.status ?? "activo",
      is_special: client?.is_special ?? false,
    },
  });

  const departmentId = form.watch("department_id");
  const cityId = form.watch("city_id");
  const legalRepDepartmentId = form.watch("legal_rep_department_id");

  useEffect(() => {
    if (!departmentId) {
      setCities([]);
      return;
    }
    supabase
      .from("cities")
      .select("*")
      .eq("department_id", departmentId)
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setCities(data ?? []));
  }, [departmentId]);

  useEffect(() => {
    if (!cityId) {
      setNeighborhoods([]);
      return;
    }
    supabase
      .from("neighborhoods")
      .select("*")
      .eq("city_id", cityId)
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setNeighborhoods(data ?? []));
  }, [cityId]);

  useEffect(() => {
    if (!legalRepDepartmentId) {
      setLegalRepCities([]);
      return;
    }
    supabase
      .from("cities")
      .select("*")
      .eq("department_id", legalRepDepartmentId)
      .eq("status", "activo")
      .order("name")
      .then(({ data }) => setLegalRepCities(data ?? []));
  }, [legalRepDepartmentId]);

  const onSubmit = async (values: FormValues) => {
    setSubmitting(true);

    let photoUrl: string | null = client?.photo_url ?? null;
    if (photoFile) {
      const fileExt = photoFile.name.split(".").pop() || "jpg";
      const filePath = `clients/${sanitizeStorageKey(values.name)}-${Date.now()}.${fileExt}`;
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

    const payload = {
      name: values.name,
      nit: values.nit || null,
      business_type_id: values.business_type_id || null,
      address: values.address || null,
      location_url: values.location_url || null,
      department_id: values.department_id || null,
      city_id: values.city_id || null,
      neighborhood_id: values.neighborhood_id || null,
      contact_name: values.contact_name || null,
      contact_phone: values.contact_phone || null,
      contact_mobile: values.contact_mobile || null,
      contact_email: values.contact_email || null,
      legal_rep_name: values.legal_rep_name || null,
      legal_rep_document_id: values.legal_rep_document_id || null,
      legal_rep_phone: values.legal_rep_phone || null,
      legal_rep_department_id: values.legal_rep_department_id || null,
      legal_rep_city_id: values.legal_rep_city_id || null,
      status: values.status,
      photo_url: photoUrl,
      is_special: values.is_special ?? false,
    };

    const { error } = isEdit
      ? await supabase.from("clients").update(payload).eq("id", client!.id)
      : await supabase.from("clients").insert(payload);

    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el cliente", { description: error.message });
      return;
    }
    toast.success(isEdit ? "Cliente actualizado" : "Cliente creado");
    onOpenChange(false);
    onSaved();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{isEdit ? "Editar cliente" : "Nuevo cliente"}</DialogTitle>
          <DialogDescription>
            Información de la empresa cliente donde se presta el servicio, con sus datos de contacto y ubicación.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
          <PhotoUploadField
            key={photoFieldKey}
            label="Foto del cliente"
            value={client?.photo_url ?? null}
            onFileSelected={(file) => {
              setPhotoFile(file);
              setPhotoRemoved(file === null);
            }}
            visadoContext={[
              form.watch("name") || undefined,
              form.watch("nit") ? `NIT ${form.watch("nit")}` : undefined,
              "Cliente",
            ].filter(Boolean)}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="name">Nombre del cliente</Label>
              <Input id="name" {...form.register("name")} />
              {form.formState.errors.name && (
                <p className="text-xs text-destructive">{form.formState.errors.name.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="nit">NIT</Label>
              <Input id="nit" {...form.register("nit")} />
            </div>
            <div className="space-y-2">
              <Label>Categoría / tipo de empresa</Label>
              <Select
                value={form.watch("business_type_id") || NONE}
                onValueChange={(v) => form.setValue("business_type_id", v === NONE ? "" : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el tipo de empresa" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {businessTypes.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}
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
            <div className="flex items-center gap-2 pt-6">
              <input
                id="client-is-special"
                type="checkbox"
                checked={form.watch("is_special") ?? false}
                onChange={(e) => form.setValue("is_special", e.target.checked)}
                className="h-4 w-4 accent-primary"
              />
              <Label htmlFor="client-is-special" className="text-sm">Empresa especial</Label>
            </div>
            <p className="text-xs text-muted-foreground">
              Marca este cliente para gestionarlo en el módulo de Empresas especial (no aparece en informes del módulo normal).
            </p>

            <div className="space-y-2">
              <Label>Departamento</Label>
              <Select
                value={form.watch("department_id") || NONE}
                onValueChange={(v) => {
                  form.setValue("department_id", v === NONE ? "" : v);
                  form.setValue("city_id", "");
                  form.setValue("neighborhood_id", "");
                }}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el departamento" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {departments.map((d) => (
                    <SelectItem key={d.id} value={d.id}>
                      {d.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Ciudad</Label>
              <Select
                value={form.watch("city_id") || NONE}
                onValueChange={(v) => {
                  form.setValue("city_id", v === NONE ? "" : v);
                  form.setValue("neighborhood_id", "");
                }}
                disabled={!departmentId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona la ciudad" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {cities.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Barrio</Label>
              <Select
                value={form.watch("neighborhood_id") || NONE}
                onValueChange={(v) => form.setValue("neighborhood_id", v === NONE ? "" : v)}
                disabled={!cityId}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el barrio" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Sin definir</SelectItem>
                  {neighborhoods.map((n) => (
                    <SelectItem key={n.id} value={n.id}>
                      {n.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">Dirección de la sede principal</Label>
              <Input id="address" {...form.register("address")} />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="location_url">Ubicación (enlace de mapa)</Label>
              <Input
                id="location_url"
                placeholder="https://maps.google.com/..."
                {...form.register("location_url")}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="contact_name">Contacto directo</Label>
              <Input id="contact_name" {...form.register("contact_name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact_phone">Teléfono fijo</Label>
              <Input id="contact_phone" {...form.register("contact_phone")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact_mobile">Celular</Label>
              <Input id="contact_mobile" {...form.register("contact_mobile")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="contact_email">Correo electrónico</Label>
              <Input id="contact_email" type="email" {...form.register("contact_email")} />
              {form.formState.errors.contact_email && (
                <p className="text-xs text-destructive">{form.formState.errors.contact_email.message}</p>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="legal_rep_name">Representante legal</Label>
              <Input id="legal_rep_name" {...form.register("legal_rep_name")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="legal_rep_document_id">N.º identificación del representante legal</Label>
              <Input id="legal_rep_document_id" {...form.register("legal_rep_document_id")} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="legal_rep_phone">Teléfono del representante legal</Label>
              <Input id="legal_rep_phone" {...form.register("legal_rep_phone")} />
            </div>
            <div className="space-y-2 sm:col-span-2">
              <Label>Domicilio del representante legal</Label>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Select
                  value={form.watch("legal_rep_department_id") || NONE}
                  onValueChange={(v) => {
                    form.setValue("legal_rep_department_id", v === NONE ? "" : v);
                    form.setValue("legal_rep_city_id", "");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Departamento" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {departments.map((d) => (
                      <SelectItem key={d.id} value={d.id}>
                        {d.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={form.watch("legal_rep_city_id") || NONE}
                  onValueChange={(v) => form.setValue("legal_rep_city_id", v === NONE ? "" : v)}
                  disabled={!legalRepDepartmentId}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Ciudad" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={NONE}>Sin definir</SelectItem>
                    {legalRepCities.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {isEdit ? "Guardar cambios" : "Crear cliente"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
