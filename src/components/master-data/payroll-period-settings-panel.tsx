import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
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
  CAN_MANAGE_WAGE_RATES,
  type ModuleKey,
  type PayrollPeriodSettings,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2 } from "lucide-react";

const CURRENT_YEAR = new Date().getFullYear();

interface PayrollPeriodSettingsPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function PayrollPeriodSettingsPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "nomina",
}: PayrollPeriodSettingsPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<PayrollPeriodSettings[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<PayrollPeriodSettings | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<PayrollPeriodSettings | null>(null);

  const [vigenciaYear, setVigenciaYear] = useState(String(CURRENT_YEAR));
  const [dayStart, setDayStart] = useState("06:00");
  const [dayEnd, setDayEnd] = useState("21:00");
  const [nightStart, setNightStart] = useState("21:00");
  const [nightEnd, setNightEnd] = useState("06:00");
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_WAGE_RATES
  );

  const fetchRows = async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("payroll_period_settings")
      .select("*")
      .order("vigencia_year", { ascending: false });
    if (error) {
      toast.error("No se pudieron cargar las jornadas", { description: error.message });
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
    setVigenciaYear(String(CURRENT_YEAR));
    setDayStart("06:00");
    setDayEnd("21:00");
    setNightStart("21:00");
    setNightEnd("06:00");
    setFormOpen(true);
  };

  const openEdit = (row: PayrollPeriodSettings) => {
    setEditing(row);
    setVigenciaYear(String(row.vigencia_year));
    setDayStart(row.day_start_time.slice(0, 5));
    setDayEnd(row.day_end_time.slice(0, 5));
    setNightStart(row.night_start_time.slice(0, 5));
    setNightEnd(row.night_end_time.slice(0, 5));
    setFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const payload = {
      vigencia_year: Number(vigenciaYear),
      day_start_time: dayStart,
      day_end_time: dayEnd,
      night_start_time: nightStart,
      night_end_time: nightEnd,
    };
    const { error } = editing
      ? await supabase.from("payroll_period_settings").update(payload).eq("id", editing.id)
      : await supabase.from("payroll_period_settings").insert(payload);
    setSubmitting(false);
    if (error) {
      toast.error("No se pudo guardar la jornada", { description: error.message });
      return;
    }
    toast.success(editing ? "Jornada actualizada" : "Jornada creada");
    setFormOpen(false);
    fetchRows();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("payroll_period_settings").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Jornada eliminada");
      fetchRows();
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define la jornada diurna y nocturna por vigencia. Se usa en la liquidación para separar
          horas diurnas/nocturnas de cada turno.
        </p>
        {canCreate && (
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-4 w-4" />
            Nueva jornada
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay jornadas registradas.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Vigencia</TableHead>
              <TableHead>Jornada diurna</TableHead>
              <TableHead>Jornada nocturna</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={row.id}>
                <TableCell>
                  <Badge variant="secondary">{row.vigencia_year}</Badge>
                </TableCell>
                <TableCell className="text-sm">{`${row.day_start_time.slice(0, 5)} - ${row.day_end_time.slice(0, 5)}`}</TableCell>
                <TableCell className="text-sm">{`${row.night_start_time.slice(0, 5)} - ${row.night_end_time.slice(0, 5)}`}</TableCell>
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
            <DialogTitle>{editing ? "Editar jornada" : "Nueva jornada"}</DialogTitle>
            <DialogDescription>Horarios de referencia diurno y nocturno por vigencia.</DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="pps-year">Vigencia (año)</Label>
              <Input
                id="pps-year"
                type="number"
                required
                value={vigenciaYear}
                onChange={(e) => setVigenciaYear(e.target.value)}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="pps-day-start">Inicio diurna</Label>
                <Input id="pps-day-start" type="time" required value={dayStart} onChange={(e) => setDayStart(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pps-day-end">Fin diurna</Label>
                <Input id="pps-day-end" type="time" required value={dayEnd} onChange={(e) => setDayEnd(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pps-night-start">Inicio nocturna</Label>
                <Input id="pps-night-start" type="time" required value={nightStart} onChange={(e) => setNightStart(e.target.value)} />
              </div>
              <div className="space-y-2">
                <Label htmlFor="pps-night-end">Fin nocturna</Label>
                <Input id="pps-night-end" type="time" required value={nightEnd} onChange={(e) => setNightEnd(e.target.value)} />
              </div>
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
            <AlertDialogTitle>¿Eliminar jornada?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará la jornada de la vigencia {deleteTarget?.vigencia_year}.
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
