import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EmployeeContractFormDialog } from "@/components/employees/employee-contract-form-dialog";
import { exportToExcel } from "@/lib/excel";
import { generateAllContractsPdf, runPdfAction } from "@/lib/pdf";
import { Loader2, Plus, Search, Download, FileDown, CheckCircle2, PenLine, AlertTriangle, Eye } from "lucide-react";
import {
  CAN_MANAGE_EMPLOYEE_CONTRACTS,
  CONTRACT_STATUS_LABELS,
  type Employee,
  type EmployeeContract,
} from "@/lib/types";

const EmployeeContracts = () => {
  const navigate = useNavigate();
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [contracts, setContracts] = useState<EmployeeContract[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [formOpen, setFormOpen] = useState(false);
  const [selectedEmployeeId, setSelectedEmployeeId] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);

  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_EMPLOYEE_CONTRACTS.includes(profile.role) : false);

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);

  const load = async () => {
    setLoading(true);
    const [contractsRes, employeesRes] = await Promise.all([
      supabase.from("employee_contracts").select("*").order("start_date", { ascending: false }),
      supabase.from("employees").select("*").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
    ]);
    if (contractsRes.error) {
      toast.error("No se pudieron cargar los contratos", { description: contractsRes.error.message });
    }
    setContracts(contractsRes.data ?? []);
    setEmployees(employeesRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    load();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const in30Days = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const vigencyOf = (c: EmployeeContract) => {
    if (c.status === "terminado") return "terminado";
    if (c.end_date && c.end_date < today) return "vencido";
    if (c.end_date && c.end_date <= in30Days) return "por_vencer";
    return "vigente";
  };

  const probationPending = (c: EmployeeContract) =>
    c.has_probation_period && c.probation_end_date && !c.renewal_decision;

  // Solo contratos de empleados activos (los retirados se consultan en su hoja de vida / informe de inactivos).
  const activeContracts = contracts.filter((c) => employeesMap.has(c.employee_id));

  const vigentesCount = activeContracts.filter((c) => vigencyOf(c) === "vigente").length;
  const porVencerCount = activeContracts.filter((c) => vigencyOf(c) === "por_vencer").length;
  const vencidosCount = activeContracts.filter((c) => vigencyOf(c) === "vencido").length;
  const probationDueSoonCount = activeContracts.filter(
    (c) => probationPending(c) && c.probation_end_date! <= in15Days
  ).length;

  const filteredContracts = activeContracts.filter((c) => {
    const employee = employeesMap.get(c.employee_id);
    const matchesSearch =
      !search ||
      employee?.full_name.toLowerCase().includes(search.toLowerCase()) ||
      (c.contract_number ?? "").toLowerCase().includes(search.toLowerCase());
    const matchesStatus = statusFilter === "all" || c.status === statusFilter;
    return matchesSearch && matchesStatus;
  });

  const handleNewContract = () => {
    if (!selectedEmployeeId) {
      toast.error("Selecciona primero un empleado");
      return;
    }
    setFormOpen(true);
  };

  const handleExport = () => {
    const rows = filteredContracts.map((c) => ({
      empleado: employeesMap.get(c.employee_id)?.full_name ?? "—",
      numero_contrato: c.contract_number ?? "",
      cargo: c.position_title ?? "",
      vigencia_inicio: c.start_date,
      vigencia_fin: c.end_date ?? "",
      salario_mensual: c.monthly_rate ?? "",
      periodo_prueba: c.has_probation_period ? c.probation_end_date ?? "Pendiente de firma" : "No aplica",
      estado: CONTRACT_STATUS_LABELS[c.status],
    }));
    exportToExcel(
      "Contratos de empleados",
      [
        { header: "Empleado", key: "empleado", width: 26 },
        { header: "N.º contrato", key: "numero_contrato", width: 16 },
        { header: "Cargo", key: "cargo", width: 20 },
        { header: "Inicio", key: "vigencia_inicio", width: 12 },
        { header: "Fin", key: "vigencia_fin", width: 12 },
        { header: "Salario mensual", key: "salario_mensual", width: 16 },
        { header: "Vence periodo de prueba", key: "periodo_prueba", width: 22 },
        { header: "Estado", key: "estado", width: 14 },
      ],
      rows,
      "contratos-empleados",
      companyProfile
    );
  };

  const handleDownloadPdf = async (preview = false) => {
    setGeneratingPdf(true);
    try {
      await runPdfAction(() => generateAllContractsPdf([], filteredContracts, new Map(), employeesMap, companyProfile), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Contratos de empleados</h1>
          <p className="text-sm text-muted-foreground">
            Gestión, vigencia, periodo de prueba y firmas de los contratos laborales.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <InactiveEmployeesReportButton company={companyProfile} scopeLabel="contratos" />
          <Button size="sm" variant="outline" onClick={handleExport}>
            <FileDown className="h-4 w-4" />
            Exportar Excel
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf()} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Reporte PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(true)} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Vigentes</p>
            <p className="font-display text-2xl font-semibold text-success">{vigentesCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Por vencer (30 días)</p>
            <p className="font-display text-2xl font-semibold text-warning">{porVencerCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Vencidos</p>
            <p className="font-display text-2xl font-semibold text-destructive">{vencidosCount}</p>
          </CardContent>
        </Card>
        <Card className="border-warning/30 bg-warning/5">
          <CardContent className="flex items-center gap-2 p-4">
            <AlertTriangle className="h-5 w-5 text-warning" />
            <div>
              <p className="text-xs text-muted-foreground">Periodos de prueba por vencer</p>
              <p className="font-display text-2xl font-semibold text-warning">{probationDueSoonCount}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {canManage && (
        <Card>
          <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-end">
            <div className="flex-1 space-y-2">
              <p className="text-sm font-medium text-foreground">Nuevo contrato</p>
              <Select value={selectedEmployeeId} onValueChange={setSelectedEmployeeId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecciona un empleado" />
                </SelectTrigger>
                <SelectContent>
                  {employees.map((e) => (
                    <SelectItem key={e.id} value={e.id}>
                      {e.full_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button onClick={handleNewContract}>
              <Plus className="h-4 w-4" />
              Crear contrato
            </Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardContent className="space-y-4 p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por empleado o número de contrato..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-9"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="w-full sm:w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos los estados</SelectItem>
                <SelectItem value="vigente">Vigente</SelectItem>
                <SelectItem value="vencido">Vencido</SelectItem>
                <SelectItem value="terminado">Terminado</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filteredContracts.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">No hay contratos registrados.</p>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Empleado</TableHead>
                  <TableHead>N.º contrato</TableHead>
                  <TableHead>Cargo</TableHead>
                  <TableHead>Vigencia</TableHead>
                  <TableHead>Periodo de prueba</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead>Firmado</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredContracts.map((c) => {
                  const vigency = vigencyOf(c);
                  const probationDue = probationPending(c);
                  return (
                    <TableRow
                      key={c.id}
                      className="cursor-pointer"
                      onClick={() => navigate(`/empleados/contratos/${c.id}`)}
                    >
                      <TableCell
                        className="font-medium text-primary hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(`/empleados/${c.employee_id}`);
                        }}
                      >
                        {employeesMap.get(c.employee_id)?.full_name ?? "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">{c.contract_number || "Sin número"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">{c.position_title ?? "—"}</TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {c.start_date} {c.end_date ? `→ ${c.end_date}` : ""}
                      </TableCell>
                      <TableCell>
                        {c.has_probation_period ? (
                          <Badge variant={probationDue && c.probation_end_date! <= in15Days ? "warning" : "secondary"}>
                            {c.probation_end_date ?? "Pendiente de firma"}
                          </Badge>
                        ) : (
                          <span className="text-xs text-muted-foreground">No aplica</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            vigency === "vencido"
                              ? "destructive"
                              : vigency === "por_vencer"
                              ? "warning"
                              : vigency === "terminado"
                              ? "secondary"
                              : "success"
                          }
                        >
                          {vigency === "por_vencer" ? "Por vencer" : CONTRACT_STATUS_LABELS[c.status]}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {c.company_rep_signature_data || c.counterpart_signature_data ? (
                          <Badge variant="success">
                            <CheckCircle2 className="mr-1 h-3 w-3" />
                            Firmado
                          </Badge>
                        ) : (
                          <span className="flex items-center gap-1 text-xs text-muted-foreground">
                            <PenLine className="h-3 w-3" /> Pendiente
                          </span>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      <EmployeeContractFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        employee={employees.find((e) => e.id === selectedEmployeeId) ?? null}
        onSaved={load}
      />
    </div>
  );
};

export default EmployeeContracts;
