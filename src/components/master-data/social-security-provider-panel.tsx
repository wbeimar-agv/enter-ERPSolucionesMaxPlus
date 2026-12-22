import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { CAN_DELETE_RECORDS, CAN_MANAGE_MASTER_DATA, type ModuleKey } from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload, Eye, EyeOff, Search } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

/**
 * Tablas maestras de seguridad social que comparten el mismo conjunto ampliado
 * de columnas (contacto + credenciales de acceso + observaciones).
 */
export type SocialSecurityTable =
  | "eps_providers"
  | "arl_providers"
  | "pension_funds"
  | "severance_funds"
  | "wellness_funds";

interface ProviderRow {
  id: string;
  name: string;
  code: string | null;
  status: "activo" | "inactivo";
  phone: string | null;
  advisor_name: string | null;
  address: string | null;
  email: string | null;
  management_url: string | null;
  access_username: string | null;
  access_password: string | null;
  notes: string | null;
}

interface FormState {
  name: string;
  code: string;
  phone: string;
  advisor_name: string;
  address: string;
  email: string;
  management_url: string;
  access_username: string;
  access_password: string;
  notes: string;
  status: "activo" | "inactivo";
}

const EMPTY_FORM: FormState = {
  name: "",
  code: "",
  phone: "",
  advisor_name: "",
  address: "",
  email: "",
  management_url: "",
  access_username: "",
  access_password: "",
  notes: "",
  status: "activo",
};

/** Mapping between Excel template headers and the payload field they populate. */
const EXCEL_FIELD_MAP: { header: string; field: keyof Omit<FormState, "status"> }[] = [
  { header: "nombre", field: "name" },
  { header: "codigo", field: "code" },
  { header: "telefono", field: "phone" },
  { header: "asesor", field: "advisor_name" },
  { header: "direccion", field: "address" },
  { header: "correo", field: "email" },
  { header: "pagina_gestion", field: "management_url" },
  { header: "usuario_acceso", field: "access_username" },
  { header: "clave_acceso", field: "access_password" },
  { header: "observaciones", field: "notes" },
];

/** Example name shown in the template's row 2, varying by social-security tab. */
const EXAMPLE_NAME_BY_TABLE: Record<SocialSecurityTable, string> = {
  eps_providers: "EPS Sanitas",
  arl_providers: "ARL Colmena",
  pension_funds: "Protección",
  severance_funds: "Porvenir Cesantías",
  wellness_funds: "Comfama",
};

/** Generic example values for the non-name columns shared across all tabs. */
const EXAMPLE_VALUES: Record<Exclude<keyof FormState, "name" | "status">, string> = {
  code: "001",
  phone: "6041234567",
  advisor_name: "Ana Martínez",
  address: "Cra 50 # 25-30",
  email: "contacto@proveedor.com",
  management_url: "https://gestion.proveedor.com",
  access_username: "usuario_empresa",
  access_password: "clave123",
  notes: "Ejemplo de observaciones",
};

interface SocialSecurityProviderPanelProps {
  table: SocialSecurityTable;
  title: string;
  description: string;
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function SocialSecurityProviderPanel({
  table,
  title,
  description,
  moduleKey = "tablas_maestras",
  submoduleKey = "seguridad_social",
}: SocialSecurityProviderPanelProps) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<ProviderRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<ProviderRow | null>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<ProviderRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [search, setSearch] = useState("");

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_MASTER_DATA,
    CAN_DELETE_RECORDS
  );

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase.from(table).select("*").order("name");
    if (error) {
      toast.error("No se pudo cargar el catálogo", { description: error.message });
    } else {
      setRows((data as ProviderRow[]) ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRows();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) =>
      [row.name, row.code, row.advisor_name, row.phone, row.email]
        .some((v) => (v ?? "").toLowerCase().includes(q))
    );
  }, [rows, search]);

  const updateField = <K extends keyof FormState>(key: K, value: FormState[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setShowPassword(false);
    setFormOpen(true);
  };

  const openEdit = (row: ProviderRow) => {
    setEditing(row);
    setForm({
      name: row.name,
      code: row.code ?? "",
      phone: row.phone ?? "",
      advisor_name: row.advisor_name ?? "",
      address: row.address ?? "",
      email: row.email ?? "",
      management_url: row.management_url ?? "",
      access_username: row.access_username ?? "",
      access_password: row.access_password ?? "",
      notes: row.notes ?? "",
      status: row.status,
    });
    setShowPassword(false);
    setFormOpen(true);
  };

  const buildPayload = (): Record<string, unknown> => ({
    name: form.name.trim(),
    status: form.status,
    code: form.code.trim() || null,
    phone: form.phone.trim() || null,
    advisor_name: form.advisor_name.trim() || null,
    address: form.address.trim() || null,
    email: form.email.trim() || null,
    management_url: form.management_url.trim() || null,
    access_username: form.access_username.trim() || null,
    access_password: form.access_password || null,
    notes: form.notes.trim() || null,
  });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      toast.error("El nombre es obligatorio");
      return;
    }
    setSubmitting(true);
    const payload = buildPayload();
    const { error } = editing
      ? await supabase.from(table).update(payload).eq("id", editing.id)
      : await supabase.from(table).insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success(editing ? "Registro actualizado" : "Registro creado");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from(table).delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Registro eliminado");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  const handleImportRows = async (importedRows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < importedRows.length; i++) {
      const row = importedRows[i];
      const rowLabel = `Fila ${i + 2}`;
      const rowName = row.nombre || row.name;
      if (!rowName) {
        errors.push(`${rowLabel}: falta la columna "nombre"`);
        continue;
      }
      const payload: Record<string, unknown> = { name: rowName, status: "activo" };
      for (const { header, field } of EXCEL_FIELD_MAP) {
        if (field === "name") continue;
        const value = (row[header] ?? "").trim();
        payload[field] = value || null;
      }
      const { error } = await supabase.from(table).insert(payload);
      if (error) {
        errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      } else {
        success++;
      }
    }
    await fetchRows();
    return { success, errors };
  };

  const templateHeaders = EXCEL_FIELD_MAP.map((f) => f.header);
  const templateExampleRow = EXCEL_FIELD_MAP.map(({ field }) =>
    field === "name" ? EXAMPLE_NAME_BY_TABLE[table] : EXAMPLE_VALUES[field]
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-base font-semibold text-foreground">{title}</h2>
          <p className="text-sm text-muted-foreground">{description}</p>
        </div>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo registro
            </Button>
          </div>
        )}
      </div>

      <div className="relative max-w-sm">
        <Search className="absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Buscar..."
          className="pl-8"
        />
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay registros en este catálogo.</p>
      ) : filteredRows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">
          No se encontraron registros para &ldquo;{search}&rdquo;.
        </p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>Asesor</TableHead>
              <TableHead>Teléfono</TableHead>
              <TableHead>Correo</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.advisor_name || "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.phone || "—"}</TableCell>
                <TableCell className="text-sm text-muted-foreground">{row.email || "—"}</TableCell>
                <TableCell>
                  <Badge variant={row.status === "activo" ? "success" : "secondary"}>
                    {row.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canManage || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canManage && (
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}>
                          <Pencil className="h-3.5 w-3.5" />
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(row)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                )}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar registro" : "Nuevo registro"}</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="provider-name">Nombre</Label>
                <Input
                  id="provider-name"
                  required
                  value={form.name}
                  onChange={(e) => updateField("name", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-code">Código (opcional)</Label>
                <Input id="provider-code" value={form.code} onChange={(e) => updateField("code", e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-phone">Teléfono</Label>
                <Input
                  id="provider-phone"
                  value={form.phone}
                  onChange={(e) => updateField("phone", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-advisor">Nombre del asesor</Label>
                <Input
                  id="provider-advisor"
                  value={form.advisor_name}
                  onChange={(e) => updateField("advisor_name", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-email">Correo electrónico</Label>
                <Input
                  id="provider-email"
                  type="email"
                  value={form.email}
                  onChange={(e) => updateField("email", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-address">Dirección</Label>
                <Input
                  id="provider-address"
                  value={form.address}
                  onChange={(e) => updateField("address", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-url">Página de gestión (URL)</Label>
                <Input
                  id="provider-url"
                  type="url"
                  placeholder="https://"
                  value={form.management_url}
                  onChange={(e) => updateField("management_url", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-username">Usuario de acceso</Label>
                <Input
                  id="provider-username"
                  value={form.access_username}
                  onChange={(e) => updateField("access_username", e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="provider-password">Clave de acceso</Label>
                <div className="relative">
                  <Input
                    id="provider-password"
                    type={showPassword ? "text" : "password"}
                    value={form.access_password}
                    onChange={(e) => updateField("access_password", e.target.value)}
                    className="pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                    tabIndex={-1}
                    aria-label={showPassword ? "Ocultar clave" : "Mostrar clave"}
                  >
                    {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </div>
              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="provider-notes">Observaciones</Label>
                <Textarea
                  id="provider-notes"
                  rows={3}
                  value={form.notes}
                  onChange={(e) => updateField("notes", e.target.value)}
                />
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="provider-status">Activo</Label>
              <input
                id="provider-status"
                type="checkbox"
                checked={form.status === "activo"}
                onChange={(e) => updateField("status", e.target.checked ? "activo" : "inactivo")}
                className="h-4 w-4 accent-primary"
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar registro?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará "{deleteTarget?.name}". Los registros relacionados quedarán sin este dato.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ImportExcelDialog
        open={importOpen}
        onOpenChange={setImportOpen}
        title={`Importar ${title}`}
        description={`Sube un archivo Excel (.xlsx) con las columnas: ${templateHeaders.join(", ")}. Solo "nombre" es obligatorio.`}
        templateHeaders={templateHeaders}
        templateFileName={`plantilla-${table}`}
        templateExampleRow={templateExampleRow}
        onImport={handleImportRows}
        onImported={fetchRows}
      />
    </div>
  );
}
