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
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_WAGE_RATES,
  type ModuleKey,
  type PayrollEventTypeCatalog,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

interface PayrollEventTypesPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function PayrollEventTypesPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "nomina",
}: PayrollEventTypesPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<PayrollEventTypeCatalog[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PayrollEventTypeCatalog | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PayrollEventTypeCatalog | null>(null);

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [affectsSalary, setAffectsSalary] = useState(false);
  const [affectsPrestacional, setAffectsPrestacional] = useState(false);
  const [affectsSs, setAffectsSs] = useState(false);
  const [paysTransport, setPaysTransport] = useState(true);
  const [isManual, setIsManual] = useState(true);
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
    const { data, error } = await supabase.from("payroll_event_types").select("*").order("name");
    if (error) {
      toast.error("No se pudieron cargar los tipos de novedad", { description: error.message });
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
    setCode("");
    setName("");
    setAffectsSalary(false);
    setAffectsPrestacional(false);
    setAffectsSs(false);
    setPaysTransport(true);
    setIsManual(true);
    setStatus("activo");
    setFormOpen(true);
  };

  const openEdit = (row: PayrollEventTypeCatalog) => {
    setEditing(row);
    setCode(row.code);
    setName(row.name);
    setAffectsSalary(row.affects_salary);
    setAffectsPrestacional(row.affects_prestacional);
    setAffectsSs(row.affects_ss);
    setPaysTransport(row.pays_transport_allowance);
    setIsManual(row.is_manual);
    setStatus(row.status);
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      code,
      name,
      affects_salary: affectsSalary,
      affects_prestacional: affectsPrestacional,
      affects_ss: affectsSs,
      pays_transport_allowance: paysTransport,
      is_manual: isManual,
      status,
    };
    const { error } = editing
      ? await supabase.from("payroll_event_types").update(payload).eq("id", editing.id)
      : await supabase.from("payroll_event_types").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar el tipo de novedad", { description: error.message });
      return;
    }
    toast.success(editing ? "Tipo de novedad actualizado" : "Tipo de novedad creado");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("payroll_event_types").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Tipo de novedad eliminado");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Tipos de novedad de nómina con banderas legales (afecta salario, prestacional, seguridad
          social y auxilio de transporte). La liquidación usa estas banderas para calcular el
          impacto de cada novedad.
        </p>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nuevo tipo
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay tipos de novedad registrados.</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Código</TableHead>
                <TableHead className="text-center">Salario</TableHead>
                <TableHead className="text-center">Prestacional</TableHead>
                <TableHead className="text-center">Seg. social</TableHead>
                <TableHead className="text-center">Aux. transp.</TableHead>
                <TableHead className="text-center">Manual</TableHead>
                <TableHead>Estado</TableHead>
                {(canManage || canDelete) && <TableHead className="w-20" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">{row.name}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">{row.code}</TableCell>
                  <TableCell className="text-center">
                    <Checkbox checked={row.affects_salary} disabled />
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox checked={row.affects_prestacional} disabled />
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox checked={row.affects_ss} disabled />
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox checked={row.pays_transport_allowance} disabled />
                  </TableCell>
                  <TableCell className="text-center">
                    <Checkbox checked={row.is_manual} disabled />
                  </TableCell>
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
        </div>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar tipo de novedad" : "Nuevo tipo de novedad"}</DialogTitle>
            <DialogDescription>Configura el código, nombre y banderas legales.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pet-code">Código</Label>
              <Input
                id="pet-code"
                required
                value={code}
                onChange={(e) => setCode(e.target.value)}
                placeholder="ej. bonificacion"
                disabled={!!editing}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="pet-name">Nombre</Label>
              <Input id="pet-name" required value={name} onChange={(e) => setName(e.target.value)} />
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label className="text-xs uppercase tracking-wide text-muted-foreground">Banderas legales</Label>
              <div className="grid grid-cols-2 gap-3 pt-1">
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={affectsSalary} onCheckedChange={(v) => setAffectsSalary(v === true)} />
                  Afecta salario
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={affectsPrestacional} onCheckedChange={(v) => setAffectsPrestacional(v === true)} />
                  Prestacional
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={affectsSs} onCheckedChange={(v) => setAffectsSs(v === true)} />
                  Afecta seg. social
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={paysTransport} onCheckedChange={(v) => setPaysTransport(v === true)} />
                  Paga auxilio de transporte
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <Checkbox checked={isManual} onCheckedChange={(v) => setIsManual(v === true)} />
                  Registro manual
                </label>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Checkbox
                id="pet-status"
                checked={status === "activo"}
                onCheckedChange={(v) => setStatus(v === true ? "activo" : "inactivo")}
              />
              <Label htmlFor="pet-status">Activo</Label>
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
            <AlertDialogTitle>¿Eliminar tipo de novedad?</AlertDialogTitle>
            <AlertDialogDescription>Se eliminará "{deleteTarget?.name}".</AlertDialogDescription>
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
