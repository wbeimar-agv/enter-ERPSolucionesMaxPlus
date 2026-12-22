import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { Label } from "@/components/ui/label";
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
import { CAN_DELETE_RECORDS, CAN_MANAGE_MASTER_DATA, type AppRole, type ModuleKey } from "@/lib/types";
import { can, roleAllows } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload, Search } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

export type CatalogTable =
  | "eps_providers"
  | "pension_funds"
  | "arl_providers"
  | "severance_funds"
  | "wellness_funds"
  | "departments"
  | "cities"
  | "neighborhoods"
  | "contract_addon_options"
  | "inventory_categories"
  | "inventory_item_types"
  | "inventory_responsibles"
  | "garment_sizes"
  | "client_business_types"
  | "job_positions"
  | "service_types"
  | "addon_durations"
  | "areas"
  | "personnel_request_types"
  | "uniform_issue_types"
  | "bank_entities"
  | "employee_document_types";

interface CatalogRow {
  id: string;
  name: string;
  code?: string | null;
  status: "activo" | "inactivo";
  [key: string]: unknown;
}

interface ParentConfig {
  table: "departments" | "cities";
  fkField: string;
  label: string;
}

export interface CatalogExtraField {
  key: string;
  label: string;
  type: "number" | "text";
  default: string;
  placeholder?: string;
}

/**
 * Example values for the template's row 2, keyed by catalog table. `name` is the
 * example record name; `parent` is the example value for the parent column when
 * the catalog has one. Tables not listed here fall back to a generic "Ejemplo 1".
 */
const EXAMPLE_BY_TABLE: Record<string, { name: string; parent?: string }> = {
  departments: { name: "Antioquia" },
  cities: { name: "Medellín", parent: "Antioquia" },
  neighborhoods: { name: "El Poblado", parent: "Medellín" },
  client_business_types: { name: "Logística" },
  areas: { name: "Operaciones" },
  addon_durations: { name: "3 meses" },
  service_types: { name: "Aseo" },
  inventory_categories: { name: "Uniformes" },
  inventory_item_types: { name: "Camisa" },
  inventory_responsibles: { name: "Almacén Central" },
  garment_sizes: { name: "M" },
  personnel_request_types: { name: "Reemplazo" },
  uniform_issue_types: { name: "Daño" },
  bank_entities: { name: "Bancolombia" },
  employee_document_types: { name: "Cédula" },
};

interface MasterCatalogPanelProps {
  table: CatalogTable;
  title: string;
  description: string;
  hasCode?: boolean;
  parent?: ParentConfig;
  allowedRoles?: AppRole[];
  extraFields?: CatalogExtraField[];
  /** Módulo/submódulo para el chequeo de permisos CRUD del perfil (default: tablas maestras). */
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function MasterCatalogPanel({
  table,
  title,
  description,
  hasCode = true,
  parent,
  allowedRoles,
  extraFields,
  moduleKey = "tablas_maestras",
  submoduleKey = "tablas_maestras",
}: MasterCatalogPanelProps) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<CatalogRow[]>([]);
  const [parentOptions, setParentOptions] = useState<CatalogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<CatalogRow | null>(null);
  const [name, setName] = useState("");
  const [code, setCode] = useState("");
  const [parentId, setParentId] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [extraValues, setExtraValues] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CatalogRow | null>(null);
  const [importOpen, setImportOpen] = useState(false);
  const [search, setSearch] = useState("");

  const roleCanManage = roleAllows(profile, allowedRoles ?? CAN_MANAGE_MASTER_DATA);
  const roleCanDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;
  // Perfil: capa restrictiva (intersección con el rol).
  const canCreate = roleCanManage && can(profile, moduleKey, submoduleKey, "create");
  const canEdit = roleCanManage && can(profile, moduleKey, submoduleKey, "update");
  const canDelete = roleCanDelete && can(profile, moduleKey, submoduleKey, "delete");

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase.from(table).select("*").order("name");
    if (error) {
      toast.error("No se pudo cargar el catálogo", { description: error.message });
    } else {
      setRows((data as CatalogRow[]) ?? []);
    }
    setLoading(false);
  };

  const fetchParentOptions = async () => {
    if (!parent) return;
    const { data } = await supabase.from(parent.table).select("*").eq("status", "activo").order("name");
    setParentOptions((data as CatalogRow[]) ?? []);
  };

  useEffect(() => {
    fetchRows();
    fetchParentOptions();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [table]);

  const parentName = (row: CatalogRow) => {
    if (!parent) return null;
    const parentRow = parentOptions.find((p) => p.id === row[parent.fkField]);
    return parentRow?.name ?? "—";
  };

  // Filtrado por búsqueda: nombre, código, padre y campos extra.
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((row) => {
      if (row.name?.toLowerCase().includes(q)) return true;
      if (hasCode && row.code?.toLowerCase().includes(q)) return true;
      if (parent) {
        const pn = parentName(row);
        if (pn?.toLowerCase().includes(q)) return true;
      }
      for (const f of extraFields ?? []) {
        if (String(row[f.key] ?? "").toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [rows, search, hasCode, parent, parentOptions, extraFields]);

  const openCreate = () => {
    setEditing(null);
    setName("");
    setCode("");
    setParentId("");
    setStatus("activo");
    setExtraValues(
      Object.fromEntries((extraFields ?? []).map((f) => [f.key, f.default])),
    );
    setFormOpen(true);
  };

  const openEdit = (row: CatalogRow) => {
    setEditing(row);
    setName(row.name);
    setCode(row.code ?? "");
    setParentId(parent ? String(row[parent.fkField] ?? "") : "");
    setStatus(row.status);
    setExtraValues(
      Object.fromEntries(
        (extraFields ?? []).map((f) => [f.key, String(row[f.key] ?? f.default)]),
      ),
    );
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (parent && !parentId) {
      toast.error(`Selecciona ${parent.label.toLowerCase()}`);
      return;
    }
    setSubmitting(true);
    const payload: Record<string, unknown> = { name, status };
    if (hasCode) payload.code = code || null;
    if (parent) payload[parent.fkField] = parentId;
    for (const f of extraFields ?? []) {
      payload[f.key] = f.type === "number" ? Number(extraValues[f.key]) || 0 : extraValues[f.key] || null;
    }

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

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;
      const rowName = row.nombre || row.name;
      if (!rowName) {
        errors.push(`${rowLabel}: falta la columna "nombre"`);
        continue;
      }
      const payload: Record<string, unknown> = { name: rowName, status: "activo" };
      if (hasCode) {
        payload.code = row.codigo || row.code || null;
      }
      if (parent) {
        const parentName = row[parent.label.toLowerCase()] || row.padre;
        const parentRow = parentOptions.find((p) => p.name.toLowerCase() === (parentName ?? "").toLowerCase());
        if (!parentRow) {
          errors.push(`${rowLabel}: no se encontró "${parent.label}" = "${parentName ?? ""}"`);
          continue;
        }
        payload[parent.fkField] = parentRow.id;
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

  const templateHeaders = [
    "nombre",
    ...(hasCode ? ["codigo"] : []),
    ...(parent ? [parent.label.toLowerCase()] : []),
  ];

  const example = EXAMPLE_BY_TABLE[table] ?? { name: "Ejemplo 1" };
  const templateExampleRow = [
    example.name,
    ...(hasCode ? ["001"] : []),
    ...(parent ? [example.parent ?? ""] : []),
  ];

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
              {parent && <TableHead>{parent.label}</TableHead>}
              {hasCode && <TableHead>Código</TableHead>}
              {extraFields?.map((f) => (
                <TableHead key={f.key}>{f.label}</TableHead>
              ))}
              <TableHead>Estado</TableHead>
              {(canEdit || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredRows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.name}</TableCell>
                {parent && <TableCell className="text-sm text-muted-foreground">{parentName(row)}</TableCell>}
                {hasCode && <TableCell className="text-sm text-muted-foreground">{row.code || "—"}</TableCell>}
                {extraFields?.map((f) => (
                  <TableCell key={f.key} className="text-sm text-muted-foreground">
                    {String(row[f.key] ?? "—")}
                  </TableCell>
                ))}
                <TableCell>
                  <Badge variant={row.status === "activo" ? "success" : "secondary"}>
                    {row.status === "activo" ? "Activo" : "Inactivo"}
                  </Badge>
                </TableCell>
                {(canEdit || canDelete) && (
                  <TableCell>
                    <div className="flex gap-1">
                      {canEdit && (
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
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar registro" : "Nuevo registro"}</DialogTitle>
            <DialogDescription>{title}</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            {parent && (
              <div className="space-y-2">
                <Label>{parent.label}</Label>
                <Select value={parentId} onValueChange={setParentId}>
                  <SelectTrigger>
                    <SelectValue placeholder={`Selecciona ${parent.label.toLowerCase()}`} />
                  </SelectTrigger>
                  <SelectContent>
                    {parentOptions.map((p) => (
                      <SelectItem key={p.id} value={p.id}>
                        {p.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}
            <div className="space-y-2">
              <Label htmlFor="catalog-name">Nombre</Label>
              <Input id="catalog-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            {hasCode && (
              <div className="space-y-2">
                <Label htmlFor="catalog-code">Código (opcional)</Label>
                <Input id="catalog-code" value={code} onChange={(e) => setCode(e.target.value)} />
              </div>
            )}
            {extraFields?.map((f) => (
              <div key={f.key} className="space-y-2">
                <Label htmlFor={`catalog-${f.key}`}>{f.label}</Label>
                <Input
                  id={`catalog-${f.key}`}
                  type={f.type === "number" ? "number" : "text"}
                  value={extraValues[f.key] ?? ""}
                  placeholder={f.placeholder}
                  onChange={(e) =>
                    setExtraValues((prev) => ({ ...prev, [f.key]: e.target.value }))
                  }
                />
              </div>
            ))}
            <div className="flex items-center gap-2">
              <Label htmlFor="catalog-status">Activo</Label>
              <input
                id="catalog-status"
                type="checkbox"
                checked={status === "activo"}
                onChange={(e) => setStatus(e.target.checked ? "activo" : "inactivo")}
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
        description={`Sube un archivo Excel (.xlsx) con las columnas: ${templateHeaders.join(", ")}.`}
        templateHeaders={templateHeaders}
        templateFileName={`plantilla-${table}`}
        templateExampleRow={templateExampleRow}
        onImport={handleImportRows}
        onImported={fetchRows}
      />
    </div>
  );
}
