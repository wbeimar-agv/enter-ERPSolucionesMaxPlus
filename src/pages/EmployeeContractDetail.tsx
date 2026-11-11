import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import { EmployeeContractFormDialog } from "@/components/employees/employee-contract-form-dialog";
import { ContractRenewalDialog } from "@/components/employees/contract-renewal-dialog";
import { generateEmployeeContractPdf, generateContractTerminationActPdf, runPdfAction } from "@/lib/pdf";
import {
  ArrowLeft,
  Loader2,
  Download,
  Pencil,
  Trash2,
  CheckCircle2,
  PenLine,
  ShieldAlert,
  FileWarning,
  Eye,
} from "lucide-react";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_EMPLOYEE_CONTRACTS,
  CONTRACT_STATUS_LABELS,
  RENEWAL_DECISION_LABELS,
  type Employee,
  type EmployeeContract,
} from "@/lib/types";

const EmployeeContractDetail = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [contract, setContract] = useState<EmployeeContract | null>(null);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [editFormOpen, setEditFormOpen] = useState(false);
  const [renewalDialogOpen, setRenewalDialogOpen] = useState(false);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [generatingAct, setGeneratingAct] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const canManage = profile ? CAN_MANAGE_EMPLOYEE_CONTRACTS.includes(profile.role) : false;
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const { data: contractData, error } = await supabase
      .from("employee_contracts")
      .select("*")
      .eq("id", id)
      .maybeSingle();
    if (error || !contractData) {
      toast.error("No se pudo cargar el contrato", { description: error?.message });
      setLoading(false);
      return;
    }
    setContract(contractData);
    const { data: employeeData } = await supabase
      .from("employees")
      .select("*")
      .eq("id", contractData.employee_id)
      .maybeSingle();
    setEmployee(employeeData ?? null);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleDownloadPdf = async (preview = false) => {
    if (!contract || !employee) return;
    setGeneratingPdf(true);
    try {
      await runPdfAction(() => generateEmployeeContractPdf(contract, employee, companyProfile), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadTerminationAct = async (preview = false) => {
    if (!contract || !employee) return;
    setGeneratingAct(true);
    try {
      await runPdfAction(() => generateContractTerminationActPdf(contract, employee, companyProfile), preview);
    } finally {
      setGeneratingAct(false);
    }
  };

  const handleDelete = async () => {
    if (!contract) return;
    setDeleting(true);
    const { error } = await supabase.from("employee_contracts").delete().eq("id", contract.id);
    setDeleting(false);
    setDeleteConfirmOpen(false);
    if (error) {
      toast.error("No se pudo eliminar el contrato", { description: error.message });
      return;
    }
    toast.success("Contrato eliminado");
    navigate("/empleados/contratos");
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!contract || !employee) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">No se encontró el contrato solicitado.</div>
    );
  }

  const isSigned = !!contract.company_rep_signature_data || !!contract.counterpart_signature_data;
  const today = new Date().toISOString().slice(0, 10);
  const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const probationPending = contract.has_probation_period && contract.probation_end_date && !contract.renewal_decision;
  const probationDueSoon = probationPending && contract.probation_end_date! <= in15Days;
  const probationOverdue = probationPending && contract.probation_end_date! < today;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/empleados/contratos")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a contratos
        </Button>
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf()} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
            Descargar PDF
          </Button>
          <Button size="sm" variant="outline" onClick={() => handleDownloadPdf(true)} disabled={generatingPdf}>
            {generatingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
          {canManage && (
            <Button size="sm" variant="outline" onClick={() => setEditFormOpen(true)}>
              <Pencil className="h-4 w-4" />
              Editar
            </Button>
          )}
          {canDelete && (
            <Button
              size="sm"
              variant="outline"
              className="text-destructive hover:text-destructive"
              onClick={() => setDeleteConfirmOpen(true)}
            >
              <Trash2 className="h-4 w-4" />
              Eliminar
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="font-display text-2xl">{employee.full_name}</CardTitle>
            <CardDescription>
              Contrato {contract.contract_number || "sin número"} — {contract.position_title ?? "Sin cargo"}
            </CardDescription>
          </div>
          <Badge variant={contract.status === "vigente" ? "success" : "secondary"} className="w-fit">
            {CONTRACT_STATUS_LABELS[contract.status]}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="text-sm text-muted-foreground">
            Vigencia: {contract.start_date} {contract.end_date ? `→ ${contract.end_date}` : "→ indefinido"}
          </div>
          <div className="text-sm text-muted-foreground">
            Salario mensual:{" "}
            {contract.monthly_rate != null ? `$ ${contract.monthly_rate.toLocaleString("es-CO")} COP` : "—"}
          </div>
          <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
            Firmas:{" "}
            {isSigned ? (
              <Badge variant="success">
                <CheckCircle2 className="mr-1 h-3 w-3" />
                Firmado
              </Badge>
            ) : (
              <span className="flex items-center gap-1 text-xs">
                <PenLine className="h-3 w-3" /> Pendiente
              </span>
            )}
          </div>
          <div className="text-sm text-muted-foreground">
            Periodo de prueba: {contract.has_probation_period ? "Sí (2 meses)" : "No aplica"}
          </div>
        </CardContent>
      </Card>

      {contract.has_probation_period && (
        <Card className={probationDueSoon ? "border-warning/40" : undefined}>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-base">
              <ShieldAlert className="h-4 w-4" />
              Periodo de prueba
            </CardTitle>
            <CardDescription>
              Se calcula automáticamente sumando 60 días a partir de la fecha en que el empleado firmó el contrato.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {!contract.probation_end_date ? (
              <p className="text-sm text-muted-foreground">
                Aún no se ha registrado la firma del empleado, por lo que la fecha de vencimiento no se ha calculado.
              </p>
            ) : contract.renewal_decision ? (
              <div className="flex items-center gap-2">
                <Badge variant={contract.renewal_decision === "renovado" ? "success" : "destructive"}>
                  {RENEWAL_DECISION_LABELS[contract.renewal_decision as "renovado" | "terminado"]}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  Decisión registrada el{" "}
                  {contract.renewal_decided_at ? new Date(contract.renewal_decided_at).toLocaleString("es-CO") : "—"}
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center gap-2">
                  <Badge variant={probationOverdue ? "destructive" : probationDueSoon ? "warning" : "success"}>
                    Vence el {contract.probation_end_date}
                  </Badge>
                  {probationDueSoon && (
                    <span className="text-sm text-warning">
                      {probationOverdue ? "Ya venció" : "Está próximo a vencer"} — registra una decisión.
                    </span>
                  )}
                </div>
                {canManage && (
                  <Button size="sm" onClick={() => setRenewalDialogOpen(true)}>
                    Registrar decisión: renovar o terminar
                  </Button>
                )}
              </>
            )}

            {contract.renewal_decision === "terminado" && contract.termination_reason && (
              <div className="space-y-2 rounded-lg border border-border p-3">
                <p className="text-sm font-medium text-foreground">Motivo de terminación</p>
                <p className="text-sm text-muted-foreground">{contract.termination_reason}</p>
                <div className="flex items-center justify-between">
                  <span className="flex items-center gap-1 text-xs text-muted-foreground">
                    {contract.employee_ack_signature_data ? (
                      <>
                        <CheckCircle2 className="h-3.5 w-3.5 text-success" /> Empleado notificado y firmó el acuse
                      </>
                    ) : (
                      <>
                        <FileWarning className="h-3.5 w-3.5 text-warning" /> Sin firma de acuse del empleado
                      </>
                    )}
                  </span>
                  <Button size="sm" variant="outline" onClick={() => handleDownloadTerminationAct()} disabled={generatingAct}>
                    {generatingAct ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Descargar acta
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => handleDownloadTerminationAct(true)} disabled={generatingAct}>
                    {generatingAct ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
                    Ver
                  </Button>
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <EmployeeContractFormDialog
        open={editFormOpen}
        onOpenChange={setEditFormOpen}
        employee={employee}
        contract={contract}
        onSaved={load}
      />

      <ContractRenewalDialog
        open={renewalDialogOpen}
        onOpenChange={setRenewalDialogOpen}
        contract={contract}
        employee={employee}
        onSaved={load}
      />

      <AlertDialog open={deleteConfirmOpen} onOpenChange={setDeleteConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar contrato?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminará el contrato de "{employee.full_name}". Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDelete} disabled={deleting}>
              {deleting && <Loader2 className="mr-1 h-4 w-4 animate-spin" />}
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default EmployeeContractDetail;
