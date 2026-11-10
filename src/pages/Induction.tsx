import { useEffect, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table";
import {
  CAN_MANAGE_INDUCTION, type Employee, type InductionSession, type InductionType,
} from "@/lib/types";
import { can, roleAllows } from "@/lib/access";
import { InductionChecklist } from "@/components/induction/induction-checklist";
import { Loader2, Search, ClipboardCheck, ArrowLeft, Plus } from "lucide-react";

const NONE = "__none__";

const Induction = () => {
  const { profile } = useAuth();
  const [loading, setLoading] = useState(true);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [types, setTypes] = useState<InductionType[]>([]);
  const [sessions, setSessions] = useState<InductionSession[]>([]);
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [activeSession, setActiveSession] = useState<InductionSession | null>(null);
  const [activeEmployee, setActiveEmployee] = useState<Employee | null>(null);
  const [activeType, setActiveType] = useState<InductionType | null>(null);
  const [createTypeId, setCreateTypeId] = useState("");
  const [createEmpId, setCreateEmpId] = useState("");
  const [creating, setCreating] = useState(false);

  const canManage = !!profile && roleAllows(profile, CAN_MANAGE_INDUCTION) && can(profile, "sgsst", "induccion", "create");

  const load = async () => {
    setLoading(true);
    const [empRes, typesRes, sessRes] = await Promise.all([
      supabase.from("employees").select("*").eq("status", "activo").order("full_name"),
      supabase.from("induction_types").select("*").eq("status", "activo").order("name"),
      supabase.from("induction_sessions").select("*").order("started_at", { ascending: false }),
    ]);
    setEmployees(empRes.data ?? []);
    setTypes(typesRes.data ?? []);
    setSessions(sessRes.data ?? []);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const employeesMap = new Map(employees.map((e) => [e.id, e]));
  const typesMap = new Map(types.map((t) => [t.id, t]));

  const filteredSessions = sessions.filter((s) => {
    const emp = employeesMap.get(s.employee_id);
    if (!emp) return false;
    if (search && !emp.full_name.toLowerCase().includes(search.toLowerCase())) return false;
    if (typeFilter && s.induction_type_id !== typeFilter) return false;
    return true;
  });

  const handleCreate = async () => {
    if (!createTypeId || !createEmpId) return;
    setCreating(true);
    const { data: existing } = await supabase.from("induction_sessions")
      .select("*").eq("employee_id", createEmpId).eq("induction_type_id", createTypeId)
      .eq("status", "en_progreso").maybeSingle();
    if (existing) {
      setActiveSession(existing);
      setActiveEmployee(employeesMap.get(existing.employee_id) ?? null);
      setActiveType(typesMap.get(existing.induction_type_id) ?? null);
      setCreating(false); setCreateTypeId(""); setCreateEmpId(""); return;
    }
    const { data: session, error } = await supabase.from("induction_sessions")
      .insert({ induction_type_id: createTypeId, employee_id: createEmpId }).select().single();
    setCreating(false);
    if (error || !session) { toast.error("No se pudo crear la sesión", { description: error?.message }); return; }
    setActiveSession(session);
    setActiveEmployee(employeesMap.get(createEmpId) ?? null);
    setActiveType(typesMap.get(createTypeId) ?? null);
    setCreateTypeId(""); setCreateEmpId("");
    toast.success("Sesión de inducción creada");
    load();
  };

  const handleOpenSession = (s: InductionSession) => {
    setActiveSession(s);
    setActiveEmployee(employeesMap.get(s.employee_id) ?? null);
    setActiveType(typesMap.get(s.induction_type_id) ?? null);
  };

  const handleComplete = () => {
    setActiveSession(null); setActiveEmployee(null); setActiveType(null);
    toast.success("Inducción completada"); load();
  };

  if (activeSession && activeEmployee && activeType) {
    return (
      <div className="space-y-6">
        <Button variant="outline" size="sm" onClick={() => { setActiveSession(null); setActiveEmployee(null); setActiveType(null); }}>
          <ArrowLeft className="h-4 w-4" />Volver
        </Button>
        <InductionChecklist session={activeSession} employee={activeEmployee} inductionType={activeType} onComplete={handleComplete} />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Inducción</h1>
        <p className="text-sm text-muted-foreground">Lista de chequeo de inducción para empleados.</p>
      </div>

      {canManage && (
        <Card><CardContent className="p-4">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="flex flex-1 flex-col gap-3 sm:flex-row">
              <div className="flex-1 space-y-1">
                <label className="text-xs text-muted-foreground">Tipo de inducción</label>
                <Select value={createTypeId || NONE} onValueChange={(v) => setCreateTypeId(v === NONE ? "" : v)}>
                  <SelectTrigger><SelectValue placeholder="Selecciona un tipo" /></SelectTrigger>
                  <SelectContent><SelectItem value={NONE}>Selecciona un tipo</SelectItem>
                    {types.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex-1 space-y-1">
                <label className="text-xs text-muted-foreground">Empleado</label>
                <SearchableSelect
                  options={[
                    { value: NONE, label: "Selecciona un empleado" },
                    ...employees.map((e) => ({ value: e.id, label: e.full_name })),
                  ]}
                  value={createEmpId || NONE}
                  onValueChange={(v) => setCreateEmpId(v === NONE ? "" : v)}
                  placeholder="Selecciona un empleado"
                  searchPlaceholder="Buscar por nombre..."
                />
              </div>
            </div>
            <Button onClick={handleCreate} disabled={creating || !createTypeId || !createEmpId}>
              {creating ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Iniciar inducción
            </Button>
          </div>
        </CardContent></Card>
      )}

      <Card><CardContent className="space-y-4 p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Buscar empleado..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={typeFilter || NONE} onValueChange={(v) => setTypeFilter(v === NONE ? "" : v)}>
            <SelectTrigger className="w-full sm:w-48"><SelectValue placeholder="Todos los tipos" /></SelectTrigger>
            <SelectContent><SelectItem value={NONE}>Todos los tipos</SelectItem>
              {types.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-12"><Loader2 className="h-5 w-5 animate-spin text-primary" /></div>
        ) : filteredSessions.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No hay sesiones de inducción registradas.</p>
        ) : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>Empleado</TableHead><TableHead>Tipo</TableHead><TableHead>Fecha inicio</TableHead>
              <TableHead>Estado</TableHead><TableHead className="w-20" />
            </TableRow></TableHeader>
            <TableBody>
              {filteredSessions.map((s) => {
                const emp = employeesMap.get(s.employee_id);
                const typ = typesMap.get(s.induction_type_id);
                return (
                  <TableRow key={s.id}>
                    <TableCell className="font-medium">{emp?.full_name ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{typ?.name ?? "—"}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">{new Date(s.started_at).toLocaleDateString("es-CO")}</TableCell>
                    <TableCell><Badge variant={s.status === "completada" ? "success" : "warning"}>{s.status === "completada" ? "Completada" : "En progreso"}</Badge></TableCell>
                    <TableCell><Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleOpenSession(s)}><ClipboardCheck className="h-4 w-4" /></Button></TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        )}
      </CardContent></Card>
    </div>
  );
};

export default Induction;
