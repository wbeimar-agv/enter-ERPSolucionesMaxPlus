import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { can } from "@/lib/access";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { EmployeeAvatar } from "@/components/employees/employee-avatar";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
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
import { MemoTypesPanel } from "@/components/memos/memo-types-panel";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import { CreateMemoDialog } from "@/components/memos/create-memo-dialog";
import { SignMemoDialog } from "@/components/memos/sign-memo-dialog";
import { MemoCommitmentDialog } from "@/components/memos/memo-commitment-dialog";
import {
  CAN_DELETE_RECORDS,
  CAN_MANAGE_MEMOS,
  MEMO_STATUS_LABELS,
  type Employee,
  type JobPosition,
  type Memo,
  type MemoCommitment,
  type MemoType,
} from "@/lib/types";
import { FileSignature, Loader2, Mail, MessageCircle, PenLine, Plus, ScrollText, Trash2 } from "lucide-react";

const Memos = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const [memos, setMemos] = useState<Memo[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [memoTypes, setMemoTypes] = useState<MemoType[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [commitments, setCommitments] = useState<MemoCommitment[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [signTarget, setSignTarget] = useState<Memo | null>(null);
  const [commitmentTarget, setCommitmentTarget] = useState<Memo | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Memo | null>(null);
  const [deleting, setDeleting] = useState(false);

  const canManage = profile ? CAN_MANAGE_MEMOS.includes(profile.role) : false;
  const canCreate = canManage && can(profile, "personal", "memorandos", "create");
  const canEdit = canManage && can(profile, "personal", "memorandos", "update");
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) && can(profile, "personal", "memorandos", "delete") : false;
  const isEmployee = profile?.role === "empleado";

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  // Solo memorandos de empleados activos (histórico disponible en la hoja de vida del empleado).
  const visibleMemos = useMemo(
    () => memos.filter((m) => employeesMap.has(m.employee_id)),
    [memos, employeesMap]
  );
  const commitmentsByMemo = useMemo(() => new Map(commitments.map((c) => [c.memo_id, c])), [commitments]);

  const fetchData = async () => {
    setLoading(true);
    const [memosRes, employeesRes, typesRes, jobPositionsRes, commitmentsRes] = await Promise.all([
      supabase.from("memos").select("*").order("issued_at", { ascending: false }),
      supabase.from("employees").select("*").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
      supabase.from("memo_types").select("*").eq("status", "activo").order("name"),
      supabase.from("job_positions").select("*"),
      supabase.from("memo_commitments").select("*"),
    ]);
    if (memosRes.error) {
      toast.error("No se pudieron cargar los memorandos", { description: memosRes.error.message });
    } else {
      setMemos(memosRes.data ?? []);
    }
    setEmployees(employeesRes.data ?? []);
    setMemoTypes(typesRes.data ?? []);
    setJobPositions(jobPositionsRes.data ?? []);
    setCommitments(commitmentsRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
  }, []);

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    const { error } = await supabase.from("memos").delete().eq("id", deleteTarget.id);
    setDeleting(false);
    if (error) {
      toast.error("No se pudo eliminar el memorando", { description: error.message });
    } else {
      toast.success("Memorando eliminado");
      fetchData();
    }
    setDeleteTarget(null);
  };

  const memoList = (
    <Card className="border-module-border">
      <CardHeader>
        <CardTitle className="text-base">
          {isEmployee ? "Mis memorandos" : "Memorandos emitidos"}
        </CardTitle>
        <CardDescription>{visibleMemos.length} registrados</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-primary" />
          </div>
        ) : visibleMemos.length === 0 ? (
          <p className="py-12 text-center text-sm text-muted-foreground">No hay memorandos registrados.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                {!isEmployee && <TableHead>Empleado</TableHead>}
                <TableHead>Asunto</TableHead>
                <TableHead>Fecha</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead>Seguimiento</TableHead>
                <TableHead className="w-48" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {visibleMemos.map((m) => (
                <TableRow key={m.id}>
                  {!isEmployee && (
                    <TableCell>
                      {(() => {
                        const emp = employeesMap.get(m.employee_id);
                        return (
                          <EmployeeAvatar
                            name={emp?.full_name ?? "—"}
                            photoUrl={emp?.photo_url}
                            subtitle={emp?.document_id}
                          />
                        );
                      })()}
                    </TableCell>
                  )}
                  <TableCell>{m.subject}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(m.issued_at).toLocaleDateString("es-CO")}
                  </TableCell>
                  <TableCell>
                    <Badge variant={m.status === "firmado" || m.status === "cerrado" ? "success" : "warning"}>
                      {MEMO_STATUS_LABELS[m.status]}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1" title="Correo electrónico">
                        <Mail className={`h-3.5 w-3.5 ${m.email_sent_at ? "text-success" : ""}`} />
                        {m.email_sent_at ? "Enviado" : "Pendiente"}
                      </span>
                      <span className="flex items-center gap-1 opacity-50" title="WhatsApp (próximamente)">
                        <MessageCircle className="h-3.5 w-3.5" />
                        —
                      </span>
                    </div>
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-wrap gap-1">
                      {m.status === "enviado" && (isEmployee || canManage) && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-module-border text-module hover:bg-module-soft"
                          onClick={() => setSignTarget(m)}
                        >
                          <PenLine className="h-3.5 w-3.5" />
                          Firmar
                        </Button>
                      )}
                      {canEdit && (
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-module-border text-module hover:bg-module-soft"
                          onClick={() => setCommitmentTarget(m)}
                          title={commitmentsByMemo.get(m.id) ? "Ver / reimprimir acta de compromiso" : "Generar acta de compromiso"}
                        >
                          <FileSignature className="h-3.5 w-3.5" />
                          {commitmentsByMemo.get(m.id) ? "Ver compromiso" : "Generar compromiso"}
                        </Button>
                      )}
                      {canDelete && (
                        <Button
                          size="icon"
                          variant="ghost"
                          className="h-8 w-8 text-destructive hover:text-destructive"
                          onClick={() => setDeleteTarget(m)}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </Button>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-foreground">
            <ScrollText className="h-6 w-6 text-module" />
            Memorandos
          </h1>
          <p className="text-sm text-muted-foreground">
            Llamados de atención con base en la normatividad colombiana, firma digital y hoja de descargos.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <InactiveEmployeesReportButton scopeLabel="memorandos" />
          {canCreate && (
            <Button onClick={() => setCreateOpen(true)} className="bg-module text-module-foreground hover:bg-module/90">
              <Plus className="h-4 w-4" />
              Nuevo memorando
            </Button>
          )}
        </div>
      </div>

      {canManage ? (
        <Tabs defaultValue="memos">
          <TabsList>
            <TabsTrigger value="memos">Memorandos</TabsTrigger>
            <TabsTrigger value="types">Tipos de memorando</TabsTrigger>
          </TabsList>
          <TabsContent value="memos" className="pt-4">
            {memoList}
          </TabsContent>
          <TabsContent value="types" className="pt-4">
            <Card className="border-module-border">
              <CardContent className="p-6">
                <MemoTypesPanel />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      ) : (
        memoList
      )}

      <CreateMemoDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        employees={employees}
        memoTypes={memoTypes}
        jobPositions={jobPositions}
        onSaved={fetchData}
      />

      <SignMemoDialog
        open={!!signTarget}
        onOpenChange={(open) => !open && setSignTarget(null)}
        memo={signTarget}
        defaultName={
          isEmployee
            ? profile?.full_name ?? ""
            : employeesMap.get(signTarget?.employee_id ?? "")?.full_name ?? ""
        }
        onSigned={fetchData}
      />

      <MemoCommitmentDialog
        open={!!commitmentTarget}
        onOpenChange={(open) => !open && setCommitmentTarget(null)}
        memo={commitmentTarget}
        employee={commitmentTarget ? employeesMap.get(commitmentTarget.employee_id) ?? null : null}
        jobPositions={jobPositions}
        existing={commitmentTarget ? commitmentsByMemo.get(commitmentTarget.id) ?? null : null}
        onSaved={fetchData}
      />

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar memorando?</AlertDialogTitle>
            <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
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

export default Memos;
