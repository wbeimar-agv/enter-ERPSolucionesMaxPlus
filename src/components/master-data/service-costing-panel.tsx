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
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_SERVICE_COSTING,
  type JobPosition,
  type JobPositionServiceType,
  type ModuleKey,
  type ServiceCosting,
  type ServiceType,
} from "@/lib/types";
import { masterCrudFlags } from "@/lib/access";
import { Loader2, Plus, Pencil, Trash2, Upload } from "lucide-react";
import { ImportExcelDialog, type ImportResult } from "@/components/master-data/import-excel-dialog";

interface ServiceCostingPanelProps {
  moduleKey?: ModuleKey;
  submoduleKey?: string;
}

export function ServiceCostingPanel({
  moduleKey = "tablas_maestras",
  submoduleKey = "contratos",
}: ServiceCostingPanelProps = {}) {
  const { profile } = useAuth();
  const [rows, setRows] = useState<ServiceCosting[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [positionLinks, setPositionLinks] = useState<JobPositionServiceType[]>([]);
  const [loading, setLoading] = useState(true);
  const [formOpen, setFormOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceCosting | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ServiceCosting | null>(null);

  const [serviceTypeId, setServiceTypeId] = useState("");
  const [monthlyRate, setMonthlyRate] = useState("0");
  const [employeeSalary, setEmployeeSalary] = useState("0");
  const [appliesToPayroll, setAppliesToPayroll] = useState(true);
  const [status, setStatus] = useState<"activo" | "inactivo">("activo");
  const [selectedPositionIds, setSelectedPositionIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);

  const { canCreate, canEdit: canManage, canDelete } = masterCrudFlags(
    profile,
    moduleKey,
    submoduleKey,
    CAN_MANAGE_SERVICE_COSTING,
    CAN_DELETE_RECORDS
  );
  const serviceTypesMap = new Map(serviceTypes.map((s) => [s.id, s.name]));

  const fetchData = async () => {
    setLoading(true);
    const [costingRes, typesRes, positionsRes, linksRes] = await Promise.all([
      supabase.from("service_costing").select("*").order("created_at"),
      supabase.from("service_types").select("*").eq("status", "activo").order("name"),
      supabase.from("job_positions").select("*").eq("status", "activo").order("name"),
      supabase.from("job_position_service_types").select("*"),
    ]);
    if (costingRes.error) {
      toast.error("No se pudo cargar el costeo", { description: costingRes.error.message });
    } else {
      setRows(costingRes.data ?? []);
    }
    setServiceTypes(typesRes.data ?? []);
    setJobPositions(positionsRes.data ?? []);
    setPositionLinks(linksRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const positionsByServiceType = (id: string) => {
    const linkedIds = new Set(
      positionLinks.filter((l) => l.service_type_id === id).map((l) => l.job_position_id)
    );
    return jobPositions.filter((p) => linkedIds.has(p.id));
  };

  const openCreate = () => {
    setEditing(null);
    setServiceTypeId("");
    setMonthlyRate("0");
    setEmployeeSalary("0");
    setAppliesToPayroll(true);
    setStatus("activo");
    setSelectedPositionIds([]);
    setFormOpen(true);
  };

  const openEdit = (row: ServiceCosting) => {
    setEditing(row);
    setServiceTypeId(row.service_type_id);
    setMonthlyRate(String(row.monthly_rate));
    setEmployeeSalary(String(row.employee_salary ?? 0));
    setAppliesToPayroll(row.applies_to_payroll ?? true);
    setStatus(row.status);
    setSelectedPositionIds(positionsByServiceType(row.service_type_id).map((p) => p.id));
    setFormOpen(true);
  };

  const togglePosition = (id: string) => {
    setSelectedPositionIds((prev) => (prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id]));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!serviceTypeId) {
      toast.error("Selecciona el tipo de servicio");
      return;
    }
    setSubmitting(true);
    const payload = {
      service_type_id: serviceTypeId,
      monthly_rate: Number(monthlyRate) || 0,
      employee_salary: Number(employeeSalary) || 0,
      applies_to_payroll: appliesToPayroll,
      status,
    };
    const { error } = editing
      ? await supabase.from("service_costing").update(payload).eq("id", editing.id)
      : await supabase.from("service_costing").insert(payload);
    if (error) {
      setSubmitting(false);
      toast.error("No se pudo guardar el costeo", {
        description: error.message.includes("duplicate")
          ? "Ya existe un costeo para este tipo de servicio."
          : error.message,
      });
      return;
    }

    // Sincroniza los vínculos cargo ↔ tipo de servicio en la tabla puente: crea los
    // vínculos recién marcados y elimina los desmarcados, sin tocar los vínculos de
    // este cargo con otros tipos de servicio.
    const previouslyLinked = positionsByServiceType(serviceTypeId).map((p) => p.id);
    const toLink = selectedPositionIds.filter((id) => !previouslyLinked.includes(id));
    const toUnlink = previouslyLinked.filter((id) => !selectedPositionIds.includes(id));

    if (toLink.length > 0) {
      await supabase
        .from("job_position_service_types")
        .insert(toLink.map((job_position_id) => ({ job_position_id, service_type_id: serviceTypeId })));
    }
    if (toUnlink.length > 0) {
      await supabase
        .from("job_position_service_types")
        .delete()
        .eq("service_type_id", serviceTypeId)
        .in("job_position_id", toUnlink);
    }

    setSubmitting(false);
    toast.success(editing ? "Costeo actualizado" : "Costeo creado");
    setFormOpen(false);
    fetchData();
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const { error } = await supabase.from("service_costing").delete().eq("id", deleteTarget.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
    } else {
      toast.success("Costeo eliminado");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const handleImportRows = async (rows: Record<string, string>[]): Promise<ImportResult> => {
    const errors: string[] = [];
    let success = 0;
    for (let i = 0; i < rows.length; i++) {
      const row = rows[i];
      const rowLabel = `Fila ${i + 2}`;
      const serviceName = (row.tipo_servicio || "").trim();
      if (!serviceName) {
        errors.push(`${rowLabel}: falta la columna "tipo_servicio"`);
        continue;
      }
      const serviceType = serviceTypes.find(
        (s) => s.name.toLowerCase() === serviceName.toLowerCase()
      );
      if (!serviceType) {
        errors.push(`${rowLabel}: no se encontró el tipo de servicio "${serviceName}"`);
        continue;
      }
      // The many-to-many link to job positions is intentionally not imported (it requires a
      // multi-select); users can associate cargos afterwards by editing the costing record.
      const { error } = await supabase.from("service_costing").insert({
        service_type_id: serviceType.id,
        monthly_rate: Number(row.tarifa_mensual) || 0,
        employee_salary: Number(row.salario_empleado) || 0,
        status: "activo",
      });
      if (error) {
        const message = error.message.includes("duplicate")
          ? "Ya existe un costeo para este tipo de servicio."
          : error.message;
        errors.push(`${rowLabel} (${serviceName}): ${message}`);
      } else {
        success++;
      }
    }
    await fetchData();
    return { success, errors };
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Define la tarifa mensual por persona (lo que se cobra al cliente) y el salario del empleado
          (lo que se le paga) de cada tipo de servicio, junto con los cargos que pertenecen a él. Al
          elegir uno de esos cargos en un empleado, su salario estimado se autocompleta con el salario
          del empleado definido aquí.
        </p>
        {canCreate && (
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => setImportOpen(true)}>
              <Upload className="h-4 w-4" />
              Importar Excel
            </Button>
            <Button size="sm" onClick={openCreate}>
              <Plus className="h-4 w-4" />
              Nuevo costeo
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
        </div>
      ) : rows.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">No hay costeos registrados.</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Tipo de servicio</TableHead>
              <TableHead>Cargos asociados</TableHead>
              <TableHead>Tarifa mensual por persona</TableHead>
              <TableHead>Salario del empleado</TableHead>
              <TableHead>Aplica para</TableHead>
              <TableHead>Estado</TableHead>
              {(canManage || canDelete) && <TableHead className="w-20" />}
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((row) => {
              const linkedPositions = positionsByServiceType(row.service_type_id);
              return (
                <TableRow key={row.id}>
                  <TableCell className="font-medium">
                    {serviceTypesMap.get(row.service_type_id) ?? "—"}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {linkedPositions.length > 0 ? linkedPositions.map((p) => p.name).join(", ") : "—"}
                  </TableCell>
                  <TableCell>$ {row.monthly_rate.toLocaleString("es-CO")}</TableCell>
                  <TableCell>$ {(row.employee_salary ?? 0).toLocaleString("es-CO")}</TableCell>
                  <TableCell>
                    <Badge variant={row.applies_to_payroll ? "success" : "secondary"} className="text-xs">
                      {row.applies_to_payroll ? "Nómina / Turnos" : "Operación"}
                    </Badge>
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
              );
            })}
          </TableBody>
        </Table>
      )}

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? "Editar costeo" : "Nuevo costeo"}</DialogTitle>
            <DialogDescription>
              Define la tarifa mensual por persona para un tipo de servicio y los cargos que le pertenecen.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label>Tipo de servicio</Label>
              <Select value={serviceTypeId} onValueChange={setServiceTypeId} disabled={!!editing}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona el tipo de servicio" />
                </SelectTrigger>
                <SelectContent>
                  {serviceTypes.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="monthly-rate">Tarifa mensual por persona (COP)</Label>
              <Input
                id="monthly-rate"
                type="number"
                min="0"
                step="1000"
                required
                value={monthlyRate}
                onChange={(e) => setMonthlyRate(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Valor que se cobra al cliente por cada persona de este servicio (se usa en cotizaciones y contratos).
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="employee-salary">Salario del empleado (COP)</Label>
              <Input
                id="employee-salary"
                type="number"
                min="0.01"
                step="any"
                required
                value={employeeSalary}
                onChange={(e) => setEmployeeSalary(e.target.value)}
              />
              <p className="text-xs text-muted-foreground">
                Salario que se paga al empleado en este cargo. Se usa para la liquidación de nómina y se
                autocompleta en "Salario estimado" al crear/editar el empleado.
              </p>
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Aplicación de la tarifa</Label>
              <p className="text-xs text-muted-foreground">
                Selecciona dónde se usa esta tarifa. Si está marcada, se usa en el módulo de Nómina y Turnos
                (salario del empleado, liquidación). Si no está marcada, se usa en el módulo de Operación
                (cotizaciones y contratos con el cliente).
              </p>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox
                  checked={appliesToPayroll}
                  onCheckedChange={(v) => setAppliesToPayroll(!!v)}
                />
                Aplica para turnos y nómina
              </label>
            </div>
            <div className="space-y-2 rounded-lg border border-border p-3">
              <Label>Cargos asociados a este tipo de servicio</Label>
              <p className="text-xs text-muted-foreground">
                Un cargo puede asociarse a varios tipos de servicio.
              </p>
              {jobPositions.length === 0 ? (
                <p className="text-xs text-muted-foreground">No hay cargos registrados.</p>
              ) : (
                <div className="max-h-40 space-y-1.5 overflow-y-auto pt-1">
                  {jobPositions.map((p) => (
                    <label key={p.id} className="flex items-center gap-2 text-sm">
                      <Checkbox
                        checked={selectedPositionIds.includes(p.id)}
                        onCheckedChange={() => togglePosition(p.id)}
                      />
                      {p.name}
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="flex items-center gap-2">
              <Label htmlFor="costing-status">Activo</Label>
              <input
                id="costing-status"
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
            <AlertDialogTitle>¿Eliminar costeo?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el costeo de "{deleteTarget ? serviceTypesMap.get(deleteTarget.service_type_id) : ""}".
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
        title="Importar costeos"
        description="Sube un archivo Excel (.xlsx) con las columnas: tipo_servicio, tarifa_mensual, salario_empleado. El tipo de servicio debe coincidir exactamente con uno activo existente. La vinculación de cargos no se importa; asígnela luego editando cada costeo."
        templateHeaders={["tipo_servicio", "tarifa_mensual", "salario_empleado"]}
        templateFileName="plantilla-costeos"
        templateExampleRow={["Aseo y cafetería", "1800000", "1300000"]}
        onImport={handleImportRows}
        onImported={fetchData}
      />
    </div>
  );
}
