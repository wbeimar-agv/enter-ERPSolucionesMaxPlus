import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { CAN_MANAGE_MASTER_DATA } from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import {
  PAYMENT_DATA_FORMATS,
  PAYMENT_DATA_FORMAT_LABELS,
  PAYMENT_FIELD_ORIGIN_LABELS,
  PAYMENT_FIELD_SECTION_LABELS,
  PAYMENT_FORMATS,
  PAYMENT_SOURCE_FIELDS,
  type PaymentDataFormat,
  type PaymentFieldOrigin,
  type PaymentFieldSection,
  type PaymentFormatField,
} from "@/lib/payment-formats";
import { Loader2, Plus, Pencil, Trash2, FileSpreadsheet } from "lucide-react";

const NONE = "none";
const DEFAULT_FORMAT = PAYMENT_FORMATS[0]?.code ?? "";

interface FieldFormState {
  section: PaymentFieldSection;
  field_order: string;
  column_label: string;
  source_origin: PaymentFieldOrigin;
  source_field: string;
  fixed_value: string;
  data_format: PaymentDataFormat;
  column_width: string;
}

const EMPTY_FORM: FieldFormState = {
  section: "beneficiario",
  field_order: "1",
  column_label: "",
  source_origin: "fijo",
  source_field: "",
  fixed_value: "",
  data_format: "text",
  column_width: "22",
};

interface PaymentFormatFieldsPanelProps {
  moduleKey?: "tablas_maestras";
  submoduleKey?: string;
}

export function PaymentFormatFieldsPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "nomina",
}: PaymentFormatFieldsPanelProps = {}) {
  const { profile } = useAuth();
  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_MASTER_DATA,
    ["admin"]
  );

  const [formatCode, setFormatCode] = useState(DEFAULT_FORMAT);
  const [fields, setFields] = useState<PaymentFormatField[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentFormatField | null>(null);
  const [form, setForm] = useState<FieldFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PaymentFormatField | null>(null);

  const fetchFields = async (code: string) => {
    setLoading(true);
    const { data, error } = await supabase
      .from("payment_format_fields")
      .select("*")
      .eq("format_code", code)
      .order("section", { ascending: true })
      .order("field_order", { ascending: true });
    if (error) {
      toast.error("No se pudieron cargar los campos", { description: error.message });
      setFields([]);
    } else {
      setFields(data as PaymentFormatField[]);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchFields(formatCode);
  }, [formatCode]);

  const pagadorFields = useMemo(
    () => fields.filter((f) => f.section === "pagador"),
    [fields]
  );
  const beneficiarioFields = useMemo(
    () => fields.filter((f) => f.section === "beneficiario"),
    [fields]
  );

  const openCreate = (section: PaymentFieldSection) => {
    setEditing(null);
    const sameSection = fields.filter((f) => f.section === section);
    const nextOrder = sameSection.length > 0
      ? Math.max(...sameSection.map((f) => f.field_order)) + 1
      : 1;
    setForm({ ...EMPTY_FORM, section, field_order: String(nextOrder) });
    setDialogOpen(true);
  };

  const openEdit = (field: PaymentFormatField) => {
    setEditing(field);
    setForm({
      section: field.section,
      field_order: String(field.field_order),
      column_label: field.column_label,
      source_origin: field.source_origin,
      source_field: field.source_field ?? "",
      fixed_value: field.fixed_value ?? "",
      data_format: (field.data_format as PaymentDataFormat) ?? "text",
      column_width: String(field.column_width ?? 22),
    });
    setDialogOpen(true);
  };

  const handleOriginChange = (origin: PaymentFieldOrigin) => {
    const opts = PAYMENT_SOURCE_FIELDS[origin];
    setForm((f) => ({
      ...f,
      source_origin: origin,
      source_field: opts[0] ?? "",
    }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (form.source_origin !== "fijo" && !form.source_field) {
      toast.error("Selecciona el campo fuente para el origen elegido");
      return;
    }
    setSaving(true);
    const payload = {
      format_code: formatCode,
      section: form.section,
      field_order: Number(form.field_order) || 1,
      column_label: form.column_label.trim(),
      source_origin: form.source_origin,
      source_field: form.source_origin === "fijo" ? null : form.source_field,
      fixed_value: form.source_origin === "fijo" ? form.fixed_value : null,
      data_format: form.data_format,
      column_width: Number(form.column_width) || 22,
    };
    const { error } = editing
      ? await supabase.from("payment_format_fields").update(payload).eq("id", editing.id)
      : await supabase.from("payment_format_fields").insert(payload);
    setSaving(false);
    if (error) {
      toast.error("No se pudo guardar el campo", { description: error.message });
      return;
    }
    toast.success(editing ? "Campo actualizado" : "Campo agregado");
    setDialogOpen(false);
    fetchFields(formatCode);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase
      .from("payment_format_fields")
      .delete()
      .eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar el campo", { description: error.message });
    } else {
      toast.success("Campo eliminado");
      fetchFields(formatCode);
    }
    setDeleteTarget(null);
  };

  const sourceOptions = PAYMENT_SOURCE_FIELDS[form.source_origin];

  const renderRows = (rows: PaymentFormatField[]) => (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead className="w-16">Orden</TableHead>
          <TableHead>Columna</TableHead>
          <TableHead className="w-44">Origen</TableHead>
          <TableHead className="w-44">Campo fuente</TableHead>
          <TableHead className="w-32">Valor fijo</TableHead>
          <TableHead className="w-28">Formato</TableHead>
          <TableHead className="w-20 text-right">Ancho</TableHead>
          {(canManage || canDelete) && <TableHead className="w-20" />}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.length === 0 ? (
          <TableRow>
            <TableCell colSpan={8} className="py-6 text-center text-sm text-muted-foreground">
              No hay campos en esta sección.
            </TableCell>
          </TableRow>
        ) : (
          rows.map((f) => (
            <TableRow key={f.id}>
              <TableCell className="font-medium">{f.field_order}</TableCell>
              <TableCell>{f.column_label}</TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {PAYMENT_FIELD_ORIGIN_LABELS[f.source_origin]}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {f.source_origin === "fijo" ? "—" : f.source_field}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {f.source_origin === "fijo" ? (f.fixed_value || "—") : "—"}
              </TableCell>
              <TableCell className="text-sm text-muted-foreground">
                {PAYMENT_DATA_FORMAT_LABELS[f.data_format as PaymentDataFormat] ?? f.data_format}
              </TableCell>
              <TableCell className="text-right text-sm text-muted-foreground">{f.column_width}</TableCell>
              {(canManage || canDelete) && (
                <TableCell>
                  <div className="flex gap-1">
                    {canManage && (
                      <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(f)}>
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                    )}
                    {canDelete && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteTarget(f)}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </TableCell>
              )}
            </TableRow>
          ))
        )}
      </TableBody>
    </Table>
  );

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSpreadsheet className="h-4 w-4" />
            Formatos de pago bancario
          </CardTitle>
          <CardDescription>
            Parametriza los campos del archivo generado para cada formato (Bancolombia, AV Villas).
            Indica el origen de cada campo y el orden en que aparece.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="max-w-xs space-y-1.5">
            <Label className="text-xs text-muted-foreground">Formato</Label>
            <Select value={formatCode} onValueChange={setFormatCode}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAYMENT_FORMATS.map((f) => (
                  <SelectItem key={f.code} value={f.code}>{f.label}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-6">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">
                    {PAYMENT_FIELD_SECTION_LABELS.pagador}
                  </h3>
                  {canCreate && (
                    <Button size="sm" variant="outline" onClick={() => openCreate("pagador")}>
                      <Plus className="h-4 w-4" />
                      Agregar campo
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Datos del pagador (una sola fila con los valores de la empresa y la cuenta origen).
                </p>
                {renderRows(pagadorFields)}
              </div>

              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-foreground">
                    {PAYMENT_FIELD_SECTION_LABELS.beneficiario}
                  </h3>
                  {canCreate && (
                    <Button size="sm" variant="outline" onClick={() => openCreate("beneficiario")}>
                      <Plus className="h-4 w-4" />
                      Agregar campo
                    </Button>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Una fila por empleado con los datos bancarios y el valor a pagar.
                </p>
                {renderRows(beneficiarioFields)}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar campo" : "Nuevo campo"}</DialogTitle>
            <DialogDescription>
              Define la columna del archivo, su origen y el formato del dato.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSave} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Sección</Label>
                <Select
                  value={form.section}
                  onValueChange={(v) => setForm((f) => ({ ...f, section: v as PaymentFieldSection }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="beneficiario">{PAYMENT_FIELD_SECTION_LABELS.beneficiario}</SelectItem>
                    <SelectItem value="pagador">{PAYMENT_FIELD_SECTION_LABELS.pagador}</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Orden</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.field_order}
                  onChange={(e) => setForm((f) => ({ ...f, field_order: e.target.value }))}
                />
              </div>
            </div>
            <div className="space-y-2">
              <Label>Nombre de la columna</Label>
              <Input
                required
                value={form.column_label}
                onChange={(e) => setForm((f) => ({ ...f, column_label: e.target.value }))}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Origen del dato</Label>
                <Select
                  value={form.source_origin}
                  onValueChange={(v) => handleOriginChange(v as PaymentFieldOrigin)}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {(Object.keys(PAYMENT_FIELD_ORIGIN_LABELS) as PaymentFieldOrigin[]).map((o) => (
                      <SelectItem key={o} value={o}>{PAYMENT_FIELD_ORIGIN_LABELS[o]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Campo fuente</Label>
                {form.source_origin === "fijo" ? (
                  <Select value={NONE} disabled>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={NONE}>No aplica</SelectItem>
                    </SelectContent>
                  </Select>
                ) : (
                  <Select
                    value={form.source_field || NONE}
                    onValueChange={(v) => setForm((f) => ({ ...f, source_field: v === NONE ? "" : v }))}
                  >
                    <SelectTrigger><SelectValue placeholder="Selecciona un campo" /></SelectTrigger>
                    <SelectContent>
                      {sourceOptions.map((s) => (
                        <SelectItem key={s} value={s}>{s}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </div>
            </div>
            {form.source_origin === "fijo" && (
              <div className="space-y-2">
                <Label>Valor fijo</Label>
                <Input
                  value={form.fixed_value}
                  onChange={(e) => setForm((f) => ({ ...f, fixed_value: e.target.value }))}
                />
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Formato del dato</Label>
                <Select
                  value={form.data_format}
                  onValueChange={(v) => setForm((f) => ({ ...f, data_format: v as PaymentDataFormat }))}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {PAYMENT_DATA_FORMATS.map((d) => (
                      <SelectItem key={d} value={d}>{PAYMENT_DATA_FORMAT_LABELS[d]}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>Ancho de columna</Label>
                <Input
                  type="number"
                  min={1}
                  value={form.column_width}
                  onChange={(e) => setForm((f) => ({ ...f, column_width: e.target.value }))}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Guardar campo
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar campo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el campo "{deleteTarget?.column_label}" del formato.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
