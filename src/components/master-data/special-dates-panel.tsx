import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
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
import { CAN_DELETE_RECORDS, CAN_MANAGE_WAGE_RATES, type ModuleKey, type SpecialDate } from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

interface SpecialDatesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function SpecialDatesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "nomina",
}: SpecialDatesPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<SpecialDate[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<SpecialDate | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<SpecialDate | null>(null);

  const [date, setDate] = useState("");
  const [name, setName] = useState("");
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_WAGE_RATES,
    CAN_DELETE_RECORDS
  );

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("special_dates")
      .select("*")
      .order("date", { ascending: true });
    if (error) {
      toast.error("No se pudieron cargar los días especiales", { description: error.message });
    } else {
      setRows(data ?? []);
    }
    setLoading(false);
  };

  useEffect(() => {
    fetchRows();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setDate("");
    setName("");
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: SpecialDate) => {
    setEditing(row);
    setDate(row.date);
    setName(row.name);
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = { date, name, status };
    const { error } = editing
      ? await supabase.from("special_dates").update(payload).eq("id", editing.id)
      : await supabase.from("special_dates").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar", { description: error.message });
      return;
    }
    toast.success(editing ? "Día especial actualizado" : "Día especial creado");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("special_dates").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Día especial eliminado");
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
      const rowDate = row.fecha || row.date;
      const rowName = row.nombre || row.name;
      if (!rowDate || !rowName) {
        errors.push(`${rowLabel}: faltan "fecha" y/o "nombre"`);
        continue;
      }
      const { error } = await supabase.from("special_dates").insert({
        date: rowDate,
        name: rowName,
        status: "activo",
      });
      if (error) errors.push(`${rowLabel} (${rowName}): ${error.message}`);
      else success++;
    }
    await fetchRows();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Fechas especiales propias de la empresa (adicionales a los festivos oficiales colombianos).
          Se usan en turnos y liquidación para aplicar recargo festivo.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo día
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay días especiales registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell className="font-medium">{row.date}</TableCell>
                <TableCell>{row.name}</TableCell>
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
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar día especial" : "Nuevo día especial"}</DialogTitle>
            <DialogDescription>Fecha propia de la empresa con recargo festivo.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="sd-date">Fecha</Label>
              <Input id="sd-date" type="date" required value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sd-name">Nombre</Label>
              <Input id="sd-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="sd-status"
                checked={status === "activo"}
                onCheckedChange={(v) => setStatus(v === true ? "activo" : "inactivo")}
              />
              <Label htmlFor="sd-status">Activo</Label>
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
            <AlertDialogTitle>¿Eliminar día especial?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}".</AlertDialogDescription>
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
        title="Importar días especiales"
        description="Sube un archivo Excel (.xlsx) con las columnas: fecha, nombre."
        templateHeaders={["fecha", "nombre"]}
        templateFileName="plantilla-dias-especiales"
        templateExampleRow={["2026-06-10", "Aniversario de la empresa"]}
        onImport={handleImportRows}
        onImported={fetchRows}
      />
    </div>
  );
}
