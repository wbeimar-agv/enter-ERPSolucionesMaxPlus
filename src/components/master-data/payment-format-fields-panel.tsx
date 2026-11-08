import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { usePaymentFormats } from "@/hooks/use-payment-formats";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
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
  PAYMENT_SOURCE_FIELDS,
  type PaymentDataFormat,
  type PaymentFieldOrigin,
  type PaymentFieldSection,
  type PaymentFormatField,
  type PaymentFormatRow,
} from "@/lib/payment-formats";
import { Loader2, Plus, Pencil, Trash2, FileSpreadsheet } from "lucide-react";

const NONE = "none";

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

  const { formats, reload: reloadFormats } = usePaymentFormats();
  const [formatCode, setFormatCode] = useState("");
  const [fields, setFields] = useState<PaymentFormatField[]>([]);
  const [loading, setLoading] = useState(true);

  // Estado del diálogo de campos.
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<PaymentFormatField | null>(null);
  const [form, setForm] = useState<FieldFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<PaymentFormatField | null>(null);

  // Estado del diálogo de formatos (crear/editar/eliminar formato).
  const [formatDialogOpen, setFormatDialogOpen] = useState(false);
  const [editingFormat, setEditingFormat] = useState<PaymentFormatRow | null>(null);
  const [fmtCode, setFmtCode] = useState("");
  const [fmtLabel, setFmtLabel] = useState("");
  const [fmtSheet, setFmtSheet] = useState("Hoja1");
  const [fmtPrefix, setFmtPrefix] = useState("pago");
  const [fmtHasPayer, setFmtHasPayer] = useState(false);
  const [savingFormat, setSavingFormat] = useState(false);
  const [deleteFormatTarget, setDeleteFormatTarget] = useState<PaymentFormatRow | null>(null);

  // Selecciona automáticamente el primer formato disponible.
  useEffect(() => {
    if (formats.length === 0) return;
    if (!formatCode || !formats.some((f) => f.code === formatCode)) {
      setFormatCode(formats[0].code);
    }
  }, [formats, formatCode]);

  const fetchFields = async (code: string) => {
    if (!code) {
      setFields([]);
      setLoading(false);
      return;
    }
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

  const selectedFormat = formats.find((f) => f.code === formatCode) ?? null;

  const openCreateFormat = () => {
    setEditingFormat(null);
    setFmtCode("");
    setFmtLabel("");
    setFmtSheet("Hoja1");
    setFmtPrefix("pago");
    setFmtHasPayer(false);
    setFormatDialogOpen(true);
  };

  const openEditFormat = (fmt: PaymentFormatRow) => {
    setEditingFormat(fmt);
    setFmtCode(fmt.code);
    setFmtLabel(fmt.label);
    setFmtSheet(fmt.sheet_name ?? "Hoja1");
    setFmtPrefix(fmt.file_prefix ?? "pago");
    setFmtHasPayer(!!fmt.has_payer_section);
    setFormatDialogOpen(true);
  };

  const handleSaveFormat = async (e: React.FormEvent) => {
    e.preventDefault();
    const label = fmtLabel.trim();
    if (!label) {
      toast.error("El nombre del formato es obligatorio");
      return;
    }
    if (!editingFormat && !/^[a-z0-9_]+$/.test(fmtCode.trim())) {
      toast.error("El código solo puede tener letras minúsculas, números y guion bajo");
      return;
    }
    setSavingFormat(true);
    const payload = {
      label,
      sheet_name: fmtSheet.trim() || "Hoja1",
      file_prefix: fmtPrefix.trim() || "pago",
      has_payer_section: fmtHasPayer,
    };
    const { error } = editingFormat
      ? await supabase.from("payment_formats").update(payload).eq("id", editingFormat.id)
      : await supabase.from("payment_formats").insert({ ...payload, code: fmtCode.trim() });
    setSavingFormat(false);
    if (error) {
      toast.error("No se pudo guardar el formato", { description: error.message });
      return;
    }
    toast.success(editingFormat ? "Formato actualizado" : "Formato creado");
    if (!editingFormat) setFormatCode(fmtCode.trim());
    setFormatDialogOpen(false);
    reloadFormats();
  };

  const handleDeleteFormat = async () => {
    if (!deleteFormatTarget) return;
    const code = deleteFormatTarget.code;
    // Elimina primero los campos del formato (no hay FK, se limpia manualmente).
    await supabase.from("payment_format_fields").delete().eq("format_code", code);
    const { error } = await supabase.from("payment_formats").delete().eq("id", deleteFormatTarget.id);
    if (error) {
      toast.error("No se pudo eliminar el formato", { description: error.message });
      return;
    }
    toast.success("Formato eliminado");
    setDeleteFormatTarget(null);
    if (formatCode === code) setFormatCode("");
    reloadFormats();
  };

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
            Crea y parametriza los formatos del archivo de pago. Cada formato creado aquí se muestra
            automáticamente en Reporte pago/banco.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[240px] flex-1 space-y-1.5">
              <Label className="text-xs text-muted-foreground">Formato</Label>
              <Select value={formatCode || NONE} onValueChange={(v) => setFormatCode(v === NONE ? "" : v)}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un formato" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE} disabled>
                    {formats.length === 0 ? "Sin formatos" : "Selecciona un formato"}
                  </SelectItem>
                  {formats.map((f) => (
                    <SelectItem key={f.id} value={f.code}>{f.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {canCreate && (
              <Button onClick={openCreateFormat}>
                <Plus className="h-4 w-4" />
                Nuevo formato
              </Button>
            )}
            {selectedFormat && canManage && (
              <Button variant="outline" onClick={() => openEditFormat(selectedFormat)}>
                <Pencil className="h-4 w-4" />
                Editar formato
              </Button>
            )}
            {selectedFormat && canDelete && (
              <Button
                variant="outline"
                className="text-destructive hover:text-destructive"
                onClick={() => setDeleteFormatTarget(selectedFormat)}
              >
                <Trash2 className="h-4 w-4" />
                Eliminar formato
              </Button>
            )}
          </div>

          {selectedFormat && (
            <p className="text-xs text-muted-foreground">
              Hoja: <span className="font-medium text-foreground">{selectedFormat.sheet_name}</span>
              {" · "}Prefijo archivo: <span className="font-medium text-foreground">{selectedFormat.file_prefix}-MM-AAAA.xlsx</span>
              {" · "}{selectedFormat.has_payer_section ? "Con sección pagador" : "Solo beneficiarios"}
            </p>
          )}

          {!formatCode ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Selecciona o crea un formato para parametrizar sus campos.
            </p>
          ) : loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-6">
              {selectedFormat?.has_payer_section && (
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
              )}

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

      {/* Diálogo de campo */}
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

      {/* Diálogo de formato (crear/editar) */}
      <Dialog open={formatDialogOpen} onOpenChange={setFormatDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editingFormat ? "Editar formato" : "Nuevo formato de pago"}</DialogTitle>
            <DialogDescription>
              {editingFormat
                ? "Ajusta el nombre y la estructura del formato."
                : "Define el formato. Una vez creado, agrégale campos y asócialo a una cuenta para pago."}
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveFormat} className="space-y-4">
            <div className="space-y-2">
              <Label>Código</Label>
              <Input
                required
                disabled={!!editingFormat}
                placeholder="ej. bogota_ach"
                value={fmtCode}
                onChange={(e) => setFmtCode(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Identificador único (letras minúsculas, números y guion bajo). No se puede cambiar luego.
              </p>
            </div>
            <div className="space-y-2">
              <Label>Nombre del formato</Label>
              <Input
                required
                placeholder="ej. Banco de Bogotá (ACH)"
                value={fmtLabel}
                onChange={(e) => setFmtLabel(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Nombre de la hoja</Label>
                <Input value={fmtSheet} onChange={(e) => setFmtSheet(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label>Prefijo del archivo</Label>
                <Input value={fmtPrefix} onChange={(e) => setFmtPrefix(e.target.value)} />
              </div>
            </div>
            <label className="flex items-start gap-2 text-sm">
              <Checkbox
                checked={fmtHasPayer}
                onCheckedChange={(chk) => setFmtHasPayer(!!chk)}
              />
              <span>
                Incluir sección pagador
                <span className="block text-xs text-muted-foreground">
                  Estructura tipo Bancolombia (fila de datos del pagador + beneficiarios). Si no se marca,
                  el archivo solo tiene beneficiarios (estructura tipo AV Villas).
                </span>
              </span>
            </label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setFormatDialogOpen(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={savingFormat}>
                {savingFormat && <Loader2 className="h-4 w-4 animate-spin" />}
                {editingFormat ? "Guardar formato" : "Crear formato"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Confirmar eliminación de campo */}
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

      {/* Confirmar eliminación de formato */}
      <AlertDialog open={!!deleteFormatTarget} onOpenChange={(open) => !open && setDeleteFormatTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar el formato "{deleteFormatTarget?.label}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán también todos los campos parametrizados de este formato. Las cuentas bancarias
              asociadas quedarán sin formato asignado.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteFormat}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
