import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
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
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
  CAN_MANAGE_ASSIGNMENTS,
  type Area,
  type Employee,
  type JobPosition,
  type ServiceCosting,
  type ShiftScheduleTemplate,
  type ShiftType,
} from "@/lib/types";
import { getColombianHolidaySet } from "@/lib/colombian-holidays";
import { generateMonthlyShiftSchedulePdf, runPdfAction } from "@/lib/pdf";
import { classifyDay, computeDaySplit, computeHourlyRate } from "@/lib/payroll-engine";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  MoreVertical,
  Printer,
  Save,
  Trash2,
  Copy,
  LayoutTemplate,
  Eye,
} from "lucide-react";

const DAY_OF_WEEK_CODE = ["dom", "lun", "mar", "mie", "jue", "vie", "sab"];
const DAY_OF_WEEK_ABBR = ["DO", "LU", "MA", "MI", "JU", "VI", "SA"];
const NONE = "__none__";

function shiftHours(st: ShiftType | undefined | null): number {
  if (!st || !st.counts_as_work || !st.start_time || !st.end_time) return 0;
  const [sh, sm] = st.start_time.split(":").map(Number);
  const [eh, em] = st.end_time.split(":").map(Number);
  let mins = eh * 60 + em - (sh * 60 + sm);
  if (mins <= 0) mins += 24 * 60;
  return Math.round((mins / 60) * 100) / 100;
}

function isoDay(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

/**
 * Detecta el ciclo de repetición más corto en una secuencia de turnos.
 * Si no hay un ciclo más corto, devuelve la longitud total (la secuencia
 * completa se repite tal cual).
 */
function detectCycle(seq: (string | null)[]): number {
  const n = seq.length;
  if (n === 0) return 0;
  for (let len = 1; len <= n; len++) {
    let valid = true;
    for (let i = 0; i < n; i++) {
      if (seq[i] !== seq[i % len]) {
        valid = false;
        break;
      }
    }
    if (valid) return len;
  }
  return n;
}

/**
 * Construye las entradas del mes siguiente continuando la frecuencia/secuencia
 * del mes actual. Detecta el ciclo repetitivo (ej. 4 turnos + 3 descansos) y
 * lo prolonga sin cortes hacia el mes siguiente, respetando el punto donde
 * terminó el mes actual.
 *
 * Ejemplo: si septiembre tiene 30 días con ciclo de 7 (4×TU + 3×DE), el día 30
 * cae en posición 1 del ciclo. Octubre día 1 continúa en posición 2 (TU),
 * día 3 pasa a DE, etc.
 */
function buildContinuationRows(
  row: Record<string, string>,
  curYear: number,
  curMonth: number,
  daysInCurMonth: number,
  nextYear: number,
  nextMonth: number,
  daysInNextMonth: number,
  scheduleId: string
): { schedule_id: string; day: string; shift_type_id: string }[] {
  const seq: (string | null)[] = [];
  for (let d = 1; d <= daysInCurMonth; d++) {
    seq.push(row[isoDay(curYear, curMonth, d)] ?? null);
  }
  const cycleLen = detectCycle(seq);
  const cycle = seq.slice(0, cycleLen);
  const rows: { schedule_id: string; day: string; shift_type_id: string }[] = [];
  for (let d = 1; d <= daysInNextMonth; d++) {
    const idx = (daysInCurMonth + d - 1) % cycleLen;
    const stId = cycle[idx];
    if (stId) {
      rows.push({ schedule_id: scheduleId, day: isoDay(nextYear, nextMonth, d), shift_type_id: stId });
    }
  }
  return rows;
}

const ShiftSchedule = () => {
  const { profile } = useAuth();
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [copyWeekNum, setCopyWeekNum] = useState(1);

  const [employees, setEmployees] = useState<Employee[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [serviceCosting, setServiceCosting] = useState<ServiceCosting[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [shiftTypes, setShiftTypes] = useState<ShiftType[]>([]);
  const [templates, setTemplates] = useState<ShiftScheduleTemplate[]>([]);
  const [clientEmployeeIds, setClientEmployeeIds] = useState<Set<string> | null>(null);
  const [wageParams, setWageParams] = useState<Record<string, number>>({});
  const [periodSettings, setPeriodSettings] = useState({
    day_start_time: "06:00",
    day_end_time: "21:00",
    night_start_time: "21:00",
    night_end_time: "06:00",
  });

  // empId -> scheduleId ; empId -> dayIso -> shiftTypeId
  const [scheduleByEmp, setScheduleByEmp] = useState<Record<string, string>>({});
  const [entries, setEntries] = useState<Record<string, Record<string, string>>>({});

  const [areaId, setAreaId] = useState<string>("");
  const [positionId, setPositionId] = useState<string>("");
  const [clientId, setClientId] = useState<string>("");
  const [clients, setClients] = useState<{ id: string; name: string }[]>([]);
  const [employeeClientNames, setEmployeeClientNames] = useState<Record<string, string>>({});
  const [employeeAssignment, setEmployeeAssignment] = useState<Record<string, { id: string; clientId: string } | null>>({});
  const [employeeId, setEmployeeId] = useState<string>("");
  const [search, setSearch] = useState("");

  const [openCell, setOpenCell] = useState<{ empId: string; day: string } | null>(null);
  const [templateDialogOpen, setTemplateDialogOpen] = useState(false);
  const [applyTemplateId, setApplyTemplateId] = useState<string>("");
  const [deleteTarget, setDeleteTarget] = useState<Employee | null>(null);

  const canManage = (!!profile?.access_profile) || (profile ? CAN_MANAGE_ASSIGNMENTS.includes(profile.role) : false);
  const canDelete = profile ? CAN_DELETE_RECORDS.includes(profile.role) : false;

  const holidays = useMemo(() => getColombianHolidaySet(year), [year]);
  const daysInMonth = new Date(year, month, 0).getDate();
  const weeks = Math.ceil(daysInMonth / 7);
  const monthLabel = new Date(year, month - 1, 1).toLocaleDateString("es-CO", {
    month: "long",
    year: "numeric",
  });

  const fetchData = async () => {
    setLoading(true);
    const [empRes, posRes, areaRes, shiftRes, tplRes, schedRes, wageRes, periodRes, costingRes] = await Promise.all([
      supabase.from("employees").select("*").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
      supabase.from("job_positions").select("*").order("name"),
      supabase.from("areas").select("*").order("name"),
      supabase.from("shift_types").select("*").eq("status", "activo").order("name"),
      supabase.from("shift_schedule_templates").select("*").eq("status", "activo").order("name"),
      supabase
        .from("monthly_shift_schedules")
        .select("id, employee_id, status")
        .eq("year", year)
        .eq("month", month),
      supabase.from("wage_rate_parameters").select("code, value").eq("vigencia_year", year),
      supabase.from("payroll_period_settings").select("*").eq("vigencia_year", year).maybeSingle(),
      supabase.from("service_costing").select("*").eq("status", "activo").eq("applies_to_payroll", true),
    ]);
    setEmployees(empRes.data ?? []);
    setJobPositions(posRes.data ?? []);
    setServiceCosting(costingRes.data ?? []);
    setAreas(areaRes.data ?? []);
    setShiftTypes(shiftRes.data ?? []);
    setTemplates(tplRes.data ?? []);
    const params: Record<string, number> = {};
    for (const w of wageRes.data ?? []) params[w.code] = Number(w.value);
    setWageParams(params);
    if (periodRes.data) {
      setPeriodSettings({
        day_start_time: periodRes.data.day_start_time.slice(0, 5),
        day_end_time: periodRes.data.day_end_time.slice(0, 5),
        night_start_time: periodRes.data.night_start_time.slice(0, 5),
        night_end_time: periodRes.data.night_end_time.slice(0, 5),
      });
    }

    const schedMap: Record<string, string> = {};
    for (const s of schedRes.data ?? []) schedMap[s.employee_id] = s.id;
    setScheduleByEmp(schedMap);

    // Load entries for the loaded schedules.
    const schedIds = Object.values(schedMap);
    const entryMap: Record<string, Record<string, string>> = {};
    if (schedIds.length > 0) {
      const { data: entryRows } = await supabase
        .from("monthly_shift_entries")
        .select("schedule_id, day, shift_type_id")
        .in("schedule_id", schedIds);
      const empBySchedule = new Map<string, string>();
      for (const [empId, sid] of Object.entries(schedMap)) empBySchedule.set(sid, empId);
      for (const e of entryRows ?? []) {
        const empId = empBySchedule.get(e.schedule_id);
        if (!empId) continue;
        if (!entryMap[empId]) entryMap[empId] = {};
        if (e.shift_type_id) entryMap[empId][e.day] = e.shift_type_id;
      }
    }
    setEntries(entryMap);
    setLoading(false);
  };

  useEffect(() => {
    fetchData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, month]);

  // Carga los empleados asignados a un cliente (filtro por cliente).
  useEffect(() => {
    if (!clientId) {
      setClientEmployeeIds(null);
      return;
    }
    supabase
      .from("assignments")
      .select("employee_id")
      .eq("client_id", clientId)
      .eq("status", "activa")
      .then(({ data }) => {
        setClientEmployeeIds(new Set((data ?? []).map((a) => a.employee_id)));
      });
  }, [clientId]);

  // Lista de clientes activos para el filtro y para mostrar el nombre en el PDF.
  useEffect(() => {
    supabase.from("clients").select("id, name").eq("status", "activo").eq("is_special", isSpecial).order("name").then(({ data }) => {
      setClients(data ?? []);
    });
  }, []);

  // Cliente(s) donde está asignado cada empleado (para mostrarlo en la matriz y el PDF).
  useEffect(() => {
    supabase
      .from("assignments")
      .select("id, employee_id, client_id, clients(name)")
      .eq("status", "activa")
      .order("created_at", { ascending: false })
      .then(({ data }) => {
        const nameMap: Record<string, Set<string>> = {};
        const assignMap: Record<string, { id: string; clientId: string } | null> = {};
        for (const a of data ?? []) {
          const clientName = (a as unknown as { clients: { name: string } | null }).clients?.name;
          if (clientName) {
            if (!nameMap[a.employee_id]) nameMap[a.employee_id] = new Set();
            nameMap[a.employee_id].add(clientName);
          }
          // Toma la primera (más reciente) asignación como asignación principal.
          if (!assignMap[a.employee_id]) {
            assignMap[a.employee_id] = { id: a.id, clientId: a.client_id };
          }
        }
        const flat: Record<string, string> = {};
        for (const [empId, names] of Object.entries(nameMap)) flat[empId] = Array.from(names).join(", ");
        setEmployeeClientNames(flat);
        setEmployeeAssignment(assignMap);
      });
  }, []);

  const shiftById = useMemo(() => new Map(shiftTypes.map((s) => [s.id, s])), [shiftTypes]);

  // Cargos marcados como "empleado de ruta": rotan por varios clientes y no se
  // asignan a un cliente fijo. En la matriz se muestran con un indicador "Ruta"
  // en lugar del selector de cliente.
  const rutaPositionIds = useMemo(() => new Set(jobPositions.filter((p) => p.is_ruta).map((p) => p.id)), [jobPositions]);
  const isRouteEmployee = useCallback((emp: Employee) => !!emp.job_position_id && rutaPositionIds.has(emp.job_position_id), [rutaPositionIds]);

  // Salario para el cálculo del turno: se toma del costeo del tipo de servicio
  // elegido para el empleado (Tablas maestras › Nómina › Costeo › Salario del
  // empleado), con el salario cargado en el empleado (base_salary) como respaldo
  // si no tiene un tipo de servicio con costeo. Igual criterio que usa la liquidación.
  const salaryByEmployeeId = useMemo(() => {
    const costingByServiceType = new Map(serviceCosting.map((c) => [c.service_type_id, c]));
    const map = new Map<string, number>();
    for (const emp of employees) {
      const costing = emp.service_type_id ? costingByServiceType.get(emp.service_type_id) : undefined;
      map.set(emp.id, costing?.employee_salary ?? emp.base_salary ?? 0);
    }
    return map;
  }, [employees, serviceCosting]);

  /**
   * Calcula el valor del turno para un empleado en un día dado, replicando
   * exactamente la fórmula del motor de liquidación (`classifyDay`): separa
   * las horas en ordinaria, recargo nocturno, extra diurna/nocturna y
   * dominical/festivo (con su extra diurna/nocturna), cada una multiplicada
   * por el valor de la hora parametrizado en Tarifas y su recargo vigente.
   * Devuelve el desglose completo para mostrarlo como fórmula en la celda.
   */
  const computeShiftValueInfo = (emp: Employee, dayIso: string, shift: ShiftType | undefined) => {
    if (!shift || !shift.counts_as_work || !shift.start_time || !shift.end_time) return null;
    const baseSalary = salaryByEmployeeId.get(emp.id) ?? emp.base_salary ?? 0;
    const hourly = computeHourlyRate(baseSalary, wageParams["jornada_maxima_mensual"]);
    if (hourly <= 0) return null;
    const split = computeDaySplit(
      {
        id: shift.id,
        code: shift.code,
        name: shift.name,
        color: shift.color,
        start_time: shift.start_time,
        end_time: shift.end_time,
        counts_as_work: shift.counts_as_work,
        applies_night_surcharge: shift.applies_night_surcharge,
        applies_sunday_holiday_surcharge: shift.applies_sunday_holiday_surcharge,
        applies_overtime_surcharge: shift.applies_overtime_surcharge,
      },
      periodSettings
    );
    const isSunday = new Date(dayIso + "T00:00:00").getDay() === 0;
    const isHoliday = holidays.has(dayIso);
    const threshold = wageParams["jornada_maxima_diaria"] ?? 8;
    const pct = (code: string, fallback: number) => wageParams[code] ?? fallback;
    const rates = {
      recargo_nocturno: pct("recargo_nocturno", 35),
      extra_diurna: pct("hora_extra_diurna", 25),
      extra_nocturna: pct("hora_extra_nocturna", 75),
      dominical_festivo: pct("dominical_festivo", 75),
      extra_dominical_diurna: pct("extra_dominical_diurna", 100),
      extra_dominical_nocturna: pct("extra_dominical_nocturna", 150),
    };
    const surcharges = {
      night: shift.applies_night_surcharge,
      sundayHoliday: shift.applies_sunday_holiday_surcharge,
      overtime: shift.applies_overtime_surcharge,
    };
    const cls = classifyDay(
      split.day_hours,
      split.night_hours,
      isHoliday || isSunday,
      threshold,
      surcharges,
      rates
    );

    const concepts = [
      { label: "Ordinaria", cat: cls.ordinary_day },
      { label: "Recargo nocturno", cat: cls.recargo_nocturno },
      { label: "Extra diurna", cat: cls.extra_diurna },
      { label: "Extra nocturna", cat: cls.extra_nocturna },
      { label: "Dominical/festivo", cat: cls.dominical_festivo },
      { label: "Extra dominical diurna", cat: cls.extra_dominical_diurna },
      { label: "Extra dominical nocturna", cat: cls.extra_dominical_nocturna },
    ]
      .filter((c) => c.cat.hours > 0)
      .map((c) => ({
        label: c.label,
        hours: c.cat.hours,
        pct: c.cat.pct,
        rate: hourly * (1 + c.cat.pct / 100),
        value: c.cat.hours * hourly * (1 + c.cat.pct / 100),
      }));

    const totalValue = concepts.reduce((sum, c) => sum + c.value, 0);
    const totalHours = split.total_hours;

    return {
      baseSalary,
      hourly,
      concepts,
      totalValue,
      totalHours,
      isHoliday,
      isSunday,
      appliesSundayHoliday: shift.applies_sunday_holiday_surcharge,
    };
  };

  const filteredEmployees = useMemo(() => {
    return employees
      .filter((e) => {
        if (areaId && e.area_id !== areaId) return false;
        if (positionId && e.job_position_id !== positionId) return false;
        if (employeeId && e.id !== employeeId) return false;
        if (clientEmployeeIds && !clientEmployeeIds.has(e.id)) return false;
        if (search) {
          const q = search.toLowerCase();
          if (!e.full_name.toLowerCase().includes(q) && !e.document_id.toLowerCase().includes(q))
            return false;
        }
        return true;
      })
      .sort((a, b) => {
        const clientA = (employeeClientNames[a.id] ?? "zzz").toLowerCase();
        const clientB = (employeeClientNames[b.id] ?? "zzz").toLowerCase();
        if (clientA !== clientB) return clientA.localeCompare(clientB, "es");
        return a.full_name.localeCompare(b.full_name, "es");
      });
  }, [employees, areaId, positionId, employeeId, clientEmployeeIds, search, employeeClientNames]);

  const handleClientChange = async (empId: string, newClientId: string) => {
    const current = employeeAssignment[empId];
    const clientName = newClientId
      ? clients.find((c) => c.id === newClientId)?.name ?? ""
      : "";
    setSaving(`client|${empId}`);
    if (current) {
      // Actualizar la asignación existente con el nuevo cliente.
      const { error } = await supabase
        .from("assignments")
        .update({ client_id: newClientId || null })
        .eq("id", current.id);
      if (error) {
        toast.error("No se pudo actualizar el cliente", { description: error.message });
        setSaving(null);
        return;
      }
    } else if (newClientId) {
      // Crear una nueva asignación.
      const { error } = await supabase.from("assignments").insert({
        employee_id: empId,
        client_id: newClientId,
        start_date: isoDay(year, month, 1),
        status: "activa",
        service_type: "aseo",
        created_by: profile?.id ?? null,
      });
      if (error) {
        toast.error("No se pudo asignar el cliente", { description: error.message });
        setSaving(null);
        return;
      }
    }
    // Actualizar estado local.
    setEmployeeAssignment((prev) => ({
      ...prev,
      [empId]: newClientId ? { id: current?.id ?? "", clientId: newClientId } : null,
    }));
    setEmployeeClientNames((prev) => ({
      ...prev,
      [empId]: clientName || "",
    }));
    // Sincronizar el client_id del plan de trabajo del empleado.
    // Si no existe un plan, no se crea aquí (se gestiona desde Plan de trabajo).
    await supabase
      .from("work_plans")
      .update({ client_id: newClientId || null })
      .eq("employee_id", empId);
    setSaving(null);
    toast.success("Cliente actualizado");
  };

  const ensureSchedule = async (empId: string): Promise<string | null> => {
    if (scheduleByEmp[empId]) return scheduleByEmp[empId];
    const { data, error } = await supabase
      .from("monthly_shift_schedules")
      .insert({ employee_id: empId, year, month, status: "borrador", created_by: profile?.id ?? null })
      .select("id")
      .single();
    if (error || !data) {
      toast.error("No se pudo crear la programación del mes", { description: error?.message });
      return null;
    }
    setScheduleByEmp((prev) => ({ ...prev, [empId]: data.id }));
    return data.id;
  };

  const setCellLocal = (empId: string, day: string, shiftTypeId: string | null) => {
    setEntries((prev) => {
      const next = { ...prev };
      const row = { ...(next[empId] ?? {}) };
      if (shiftTypeId) row[day] = shiftTypeId;
      else delete row[day];
      next[empId] = row;
      return next;
    });
  };

  const pickShift = async (empId: string, day: string, shiftTypeId: string | null) => {
    setOpenCell(null);
    if (!canManage) return;
    setSaving(`${empId}|${day}`);
    const scheduleId = await ensureSchedule(empId);
    if (!scheduleId) {
      setSaving(null);
      return;
    }
    setCellLocal(empId, day, shiftTypeId);
    if (shiftTypeId) {
      const { error } = await supabase
        .from("monthly_shift_entries")
        .upsert(
          { schedule_id: scheduleId, day, shift_type_id: shiftTypeId },
          { onConflict: "schedule_id,day" }
        );
      if (error) toast.error("No se pudo guardar el turno", { description: error.message });
    } else {
      await supabase.from("monthly_shift_entries").delete().eq("schedule_id", scheduleId).eq("day", day);
    }
    setSaving(null);
  };

  const hourTotalsByEmployee = useMemo(() => {
    const totals: Record<string, number> = {};
    for (const emp of filteredEmployees) {
      let total = 0;
      const row = entries[emp.id] ?? {};
      for (let d = 1; d <= daysInMonth; d++) {
        total += shiftHours(shiftById.get(row[isoDay(year, month, d)] ?? ""));
      }
      totals[emp.id] = Math.round(total * 100) / 100;
    }
    return totals;
  }, [filteredEmployees, entries, shiftById, daysInMonth, year, month]);

  const hourTotalsByDay = useMemo(() => {
    const totals: Record<string, number> = {};
    for (let d = 1; d <= daysInMonth; d++) {
      const dayIso = isoDay(year, month, d);
      let total = 0;
      for (const emp of filteredEmployees) {
        total += shiftHours(shiftById.get(entries[emp.id]?.[dayIso] ?? ""));
      }
      totals[dayIso] = Math.round(total * 100) / 100;
    }
    return totals;
  }, [filteredEmployees, entries, shiftById, daysInMonth, year, month]);

  const applyTemplateToAll = async () => {
    if (!canManage || !applyTemplateId) return;
    const selectedTemplate = templates.find((t) => t.id === applyTemplateId);
    const templatePositionId = selectedTemplate?.job_position_id ?? null;
    // Si la plantilla tiene un cargo, solo se aplica a los empleados visibles con ese cargo.
    const targetEmployees = templatePositionId
      ? filteredEmployees.filter((e) => e.job_position_id === templatePositionId)
      : filteredEmployees;
    if (targetEmployees.length === 0) {
      toast.error("No hay empleados visibles que coincidan con el cargo de la plantilla");
      return;
    }
    setSaving("template");
    // Carga las entradas de la plantilla seleccionada.
    const { data: tEntries } = await supabase
      .from("shift_schedule_template_entries")
      .select("day_of_week, shift_type_id")
      .eq("template_id", applyTemplateId);
    const byDow: Record<string, string> = {};
    for (const e of tEntries ?? []) if (e.shift_type_id) byDow[e.day_of_week] = e.shift_type_id;

    for (const emp of targetEmployees) {
      const scheduleId = await ensureSchedule(emp.id);
      if (!scheduleId) continue;
      const rows: { schedule_id: string; day: string; shift_type_id: string }[] = [];
      const localRow: Record<string, string> = {};
      for (let d = 1; d <= daysInMonth; d++) {
        const dayIso = isoDay(year, month, d);
        const dow = DAY_OF_WEEK_CODE[new Date(year, month - 1, d).getDay()];
        const stId = byDow[dow];
        if (stId) {
          rows.push({ schedule_id: scheduleId, day: dayIso, shift_type_id: stId });
          localRow[dayIso] = stId;
        }
      }
      await supabase.from("monthly_shift_entries").delete().eq("schedule_id", scheduleId);
      if (rows.length > 0) await supabase.from("monthly_shift_entries").insert(rows);
      setEntries((prev) => ({ ...prev, [emp.id]: localRow }));
    }
    setSaving(null);
    setTemplateDialogOpen(false);
    setApplyTemplateId("");
    toast.success(`Plantilla aplicada a ${targetEmployees.length} empleado(s)`);
  };

  const copyMonthToNext = async () => {
    if (!canManage) return;
    setSaving("copy-month");
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const nextDaysInMonth = new Date(nextYear, nextMonth, 0).getDate();
    let copied = 0;
    for (const emp of filteredEmployees) {
      const row = entries[emp.id] ?? {};
      if (Object.keys(row).length === 0) continue;
      copied++;
      // Asegura schedule del mes siguiente.
      const { data: existing } = await supabase
        .from("monthly_shift_schedules")
        .select("id")
        .eq("employee_id", emp.id)
        .eq("year", nextYear)
        .eq("month", nextMonth)
        .maybeSingle();
      let nextScheduleId = existing?.id;
      if (!nextScheduleId) {
        const { data: created } = await supabase
          .from("monthly_shift_schedules")
          .insert({ employee_id: emp.id, year: nextYear, month: nextMonth, status: "borrador", created_by: profile?.id ?? null })
          .select("id")
          .single();
        nextScheduleId = created?.id;
      }
      if (!nextScheduleId) continue;
      await supabase.from("monthly_shift_entries").delete().eq("schedule_id", nextScheduleId);
      const rows = buildContinuationRows(
        row, year, month, daysInMonth, nextYear, nextMonth, nextDaysInMonth, nextScheduleId
      );
      if (rows.length > 0) await supabase.from("monthly_shift_entries").insert(rows);
    }
    setSaving(null);
    if (copied === 0) {
      toast.error("No hay empleados con turnos asignados para copiar");
    } else {
      toast.success(`Programación copiada al mes siguiente (${copied} empleado(s))`);
    }
  };

  const copyWeekToNext = async () => {
    if (!canManage) return;
    setSaving("copy-week");
    const weekStart = (copyWeekNum - 1) * 7 + 1;
    const pairs: { src: string; tgt: string }[] = [];
    for (let i = 0; i < 7; i++) {
      const s = weekStart + i;
      const t = s + 7;
      if (s <= daysInMonth && t <= daysInMonth) {
        pairs.push({ src: isoDay(year, month, s), tgt: isoDay(year, month, t) });
      }
    }
    for (const emp of filteredEmployees) {
      const scheduleId = await ensureSchedule(emp.id);
      if (!scheduleId) continue;
      const row = entries[emp.id] ?? {};
      const rows: { schedule_id: string; day: string; shift_type_id: string }[] = [];
      const localRow = { ...row };
      for (const p of pairs) {
        const stId = row[p.src];
        if (stId) {
          rows.push({ schedule_id: scheduleId, day: p.tgt, shift_type_id: stId });
          localRow[p.tgt] = stId;
        }
      }
      if (rows.length > 0) {
        await supabase
          .from("monthly_shift_entries")
          .upsert(rows, { onConflict: "schedule_id,day" });
      }
      setEntries((prev) => ({ ...prev, [emp.id]: localRow }));
    }
    setSaving(null);
    toast.success(`Semana ${copyWeekNum} copiada a la semana ${copyWeekNum + 1}`);
  };

  const reuseEmployeeNextMonth = async (emp: Employee) => {
    const row = entries[emp.id] ?? {};
    if (Object.keys(row).length === 0) {
      toast.error("El empleado no tiene turnos en este mes");
      return;
    }
    setSaving(`reuse|${emp.id}`);
    const nextMonth = month === 12 ? 1 : month + 1;
    const nextYear = month === 12 ? year + 1 : year;
    const nextDaysInMonth = new Date(nextYear, nextMonth, 0).getDate();
    const { data: existing } = await supabase
      .from("monthly_shift_schedules")
      .select("id")
      .eq("employee_id", emp.id)
      .eq("year", nextYear)
      .eq("month", nextMonth)
      .maybeSingle();
    let nextScheduleId = existing?.id;
    if (!nextScheduleId) {
      const { data: created } = await supabase
        .from("monthly_shift_schedules")
        .insert({ employee_id: emp.id, year: nextYear, month: nextMonth, status: "borrador", created_by: profile?.id ?? null })
        .select("id")
        .single();
      nextScheduleId = created?.id;
    }
    if (nextScheduleId) {
      await supabase.from("monthly_shift_entries").delete().eq("schedule_id", nextScheduleId);
      const rows = buildContinuationRows(
        row, year, month, daysInMonth, nextYear, nextMonth, nextDaysInMonth, nextScheduleId
      );
      if (rows.length > 0) await supabase.from("monthly_shift_entries").insert(rows);
    }
    setSaving(null);
    toast.success(`Turnos de ${emp.full_name} copiados a ${nextMonth}/${nextYear}`);
  };

  const saveEmployeeAsTemplate = async (emp: Employee) => {
    const row = entries[emp.id] ?? {};
    const name = `Plantilla de ${emp.full_name} — ${monthLabel}`;
    setSaving(`tpl|${emp.id}`);
    const { data: tpl, error } = await supabase
      .from("shift_schedule_templates")
      .insert({ name, description: `Generada desde la programación de ${emp.full_name}.` })
      .select("id")
      .single();
    if (error || !tpl) {
      setSaving(null);
      toast.error("No se pudo guardar la plantilla", { description: error?.message });
      return;
    }
    const byDow: Record<string, string> = {};
    for (const [day, stId] of Object.entries(row)) {
      const d = new Date(day + "T00:00:00");
      byDow[DAY_OF_WEEK_CODE[d.getDay()]] = stId;
    }
    const rows = Object.entries(byDow).map(([dow, stId]) => ({
      template_id: tpl.id,
      day_of_week: dow,
      shift_type_id: stId,
    }));
    if (rows.length > 0) await supabase.from("shift_schedule_template_entries").insert(rows);
    setSaving(null);
    toast.success("Plantilla guardada en Tablas maestras › Nómina › Plantillas de turno");
  };

  const deleteEmployeeMonth = async () => {
    if (!deleteTarget) return;
    const sid = scheduleByEmp[deleteTarget.id];
    setSaving(`del|${deleteTarget.id}`);
    if (sid) {
      await supabase.from("monthly_shift_entries").delete().eq("schedule_id", sid);
      await supabase.from("monthly_shift_schedules").delete().eq("id", sid);
    }
    setEntries((prev) => {
      const next = { ...prev };
      delete next[deleteTarget.id];
      return next;
    });
    setScheduleByEmp((prev) => {
      const next = { ...prev };
      delete next[deleteTarget.id];
      return next;
    });
    setSaving(null);
    setDeleteTarget(null);
    toast.success("Programación del mes eliminada");
  };

  const handlePrint = async (preview = false) => {
    setPrinting(true);
    try {
      await runPdfAction(() => generateMonthlyShiftSchedulePdf({
        employees: filteredEmployees,
        entries,
        shiftTypes,
        year,
        month,
        company: companyProfile,
        holidayDates: Array.from(holidays),
        clientName: clientId ? clients.find((c) => c.id === clientId)?.name ?? null : null,
        employeeClientNames,
      }), preview);
    } finally {
      setPrinting(false);
    }
  };

  const navigate = (delta: number) => {
    let m = month + delta;
    let y = year;
    if (m < 1) {
      m = 12;
      y -= 1;
    } else if (m > 12) {
      m = 1;
      y += 1;
    }
    setMonth(m);
    setYear(y);
  };

  const cellStyle = (dayIso: string, st: ShiftType | undefined) => {
    const isSun = new Date(dayIso + "T00:00:00").getDay() === 0;
    const isHol = holidays.has(dayIso);
    if (st) return { backgroundColor: st.color + "33", borderColor: st.color };
    if (isHol) return { backgroundColor: "rgba(245,158,11,0.12)" };
    if (isSun) return { backgroundColor: "rgba(239,68,68,0.08)" };
    return undefined;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="font-display text-2xl font-semibold text-foreground">Turnos</h1>
          <p className="text-sm text-muted-foreground">
            Matriz mensual de turnos por empleado. Es la fuente de horas para la liquidación de nómina.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1">
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => navigate(-1)}>
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="min-w-[140px] text-center text-sm font-medium capitalize text-foreground">
              {monthLabel}
            </span>
            <Button size="icon" variant="outline" className="h-8 w-8" onClick={() => navigate(1)}>
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
          <Button variant="outline" size="sm" onClick={() => handlePrint()} disabled={printing || filteredEmployees.length === 0}>
            {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Printer className="h-4 w-4" />}
            Imprimir
          </Button>
          <Button variant="outline" size="sm" onClick={() => handlePrint(true)} disabled={printing || filteredEmployees.length === 0}>
            {printing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Eye className="h-4 w-4" />}
            Ver
          </Button>
          <InactiveEmployeesReportButton company={companyProfile} scopeLabel="turnos" />
        </div>
      </div>

      <Card>
        <CardHeader className="gap-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
            <div>
              <CardTitle className="text-base">Programación de turnos</CardTitle>
              <CardDescription>
                {filteredEmployees.length} empleado(s). Click en una celda para asignar turno.
                Domingos en rojo y festivos en naranja.
              </CardDescription>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
              <Input placeholder="Buscar" value={search} onChange={(e) => setSearch(e.target.value)} className="h-9" />
              <Select value={areaId || NONE} onValueChange={(v) => setAreaId(v === NONE ? "" : v)}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Área" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Todas las áreas</SelectItem>
                  {areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={positionId || NONE} onValueChange={(v) => setPositionId(v === NONE ? "" : v)}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Cargo" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Todos los cargos</SelectItem>
                  {jobPositions.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={clientId || NONE} onValueChange={(v) => setClientId(v === NONE ? "" : v)}>
                <SelectTrigger className="h-9"><SelectValue placeholder="Cliente" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value={NONE}>Todos los clientes</SelectItem>
                  {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}
                </SelectContent>
              </Select>
              <SearchableSelect
                options={[
                  { value: NONE, label: "Todos" },
                  ...employees.map((e) => ({ value: e.id, label: e.full_name })),
                ]}
                value={employeeId || NONE}
                onValueChange={(v) => setEmployeeId(v === NONE ? "" : v)}
                placeholder="Empleado"
                searchPlaceholder="Buscar empleado..."
                className="h-9"
              />
            </div>
          </div>
          {canManage && (
            <div className="flex flex-wrap items-end gap-2">
              <Button size="sm" variant="outline" onClick={() => setTemplateDialogOpen(true)} disabled={templates.length === 0}>
                <LayoutTemplate className="h-4 w-4" />
                Aplicar plantilla
              </Button>
              <Button size="sm" variant="outline" onClick={copyMonthToNext} disabled={saving === "copy-month"}>
                {saving === "copy-month" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                Copiar mes a mes siguiente
              </Button>
              <div className="flex items-end gap-1">
                <div className="space-y-1">
                  <Label className="text-xs text-muted-foreground">Copiar semana</Label>
                  <Select value={String(copyWeekNum)} onValueChange={(v) => setCopyWeekNum(Number(v))}>
                    <SelectTrigger className="h-9 w-28"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      {Array.from({ length: weeks }, (_, i) => i + 1).map((w) => (
                        <SelectItem key={w} value={String(w)}>Semana {w}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <Button size="sm" variant="outline" onClick={copyWeekToNext} disabled={saving === "copy-week" || copyWeekNum >= weeks}>
                  {saving === "copy-week" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Copy className="h-4 w-4" />}
                  A siguiente
                </Button>
              </div>
            </div>
          )}
        </CardHeader>
        <CardContent>
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </div>
          ) : filteredEmployees.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No hay empleados para los filtros seleccionados.
            </p>
          ) : (
            <div className="[&>div]:max-h-[70vh]">
              <Table className="border-separate" style={{ borderSpacing: 0 }}>
                <TableHeader>
                  <TableRow>
                    {(canManage || canDelete) && <TableHead className="sticky left-0 top-0 z-20 w-10 bg-card" />}
                    <TableHead className="sticky left-10 top-0 z-20 min-w-[180px] bg-card">Empleado</TableHead>
                    <TableHead className="sticky top-0 z-10 min-w-[140px] bg-card">Cliente</TableHead>
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                      const dayIso = isoDay(year, month, d);
                      const dow = new Date(dayIso + "T00:00:00").getDay();
                      const isSun = dow === 0;
                      const isHol = holidays.has(dayIso);
                      return (
                        <TableHead
                          key={d}
                          className={`sticky top-0 z-10 h-10 w-10 bg-card text-center text-xs ${
                            isHol ? "text-warning" : isSun ? "text-destructive" : ""
                          }`}
                        >
                          <div className="flex flex-col items-center leading-tight">
                            <span className="text-[10px] font-semibold opacity-70">{DAY_OF_WEEK_ABBR[dow]}</span>
                            <span>{d}</span>
                          </div>
                        </TableHead>
                      );
                    })}
                    <TableHead className="sticky top-0 z-10 bg-card text-center">Total h</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredEmployees.map((emp) => {
                    const row = entries[emp.id] ?? {};
                    return (
                      <TableRow key={emp.id}>
                        {(canManage || canDelete) && (
                          <TableCell className="sticky left-0 z-20 bg-card">
                            <DropdownMenu>
                              <DropdownMenuTrigger asChild>
                                <Button variant="ghost" size="icon" className="h-8 w-8">
                                  <MoreVertical className="h-4 w-4" />
                                </Button>
                              </DropdownMenuTrigger>
                              <DropdownMenuContent align="start">
                                {canManage && (
                                  <>
                                    <DropdownMenuItem
                                      disabled={saving === `reuse|${emp.id}`}
                                      onClick={() => reuseEmployeeNextMonth(emp)}
                                    >
                                      <Copy className="h-4 w-4" />
                                      Reutilizar en mes siguiente
                                    </DropdownMenuItem>
                                    <DropdownMenuItem
                                      disabled={saving === `tpl|${emp.id}`}
                                      onClick={() => saveEmployeeAsTemplate(emp)}
                                    >
                                      <Save className="h-4 w-4" />
                                      Guardar como plantilla
                                    </DropdownMenuItem>
                                  </>
                                )}
                                {canDelete && (
                                  <DropdownMenuItem
                                    className="text-destructive focus:text-destructive"
                                    disabled={saving === `del|${emp.id}`}
                                    onClick={() => setDeleteTarget(emp)}
                                  >
                                    <Trash2 className="h-4 w-4" />
                                    Eliminar programación del mes
                                  </DropdownMenuItem>
                                )}
                              </DropdownMenuContent>
                            </DropdownMenu>
                          </TableCell>
                        )}
                        <TableCell className="sticky left-10 z-10 bg-card font-medium">
                          <div className="flex flex-col leading-tight">
                            <span>{emp.full_name}</span>
                            {isRouteEmployee(emp) ? (
                              <span className="text-[10px] font-normal text-warning">Empleado de ruta</span>
                            ) : employeeClientNames[emp.id] ? (
                              <span className="text-[10px] font-normal text-muted-foreground">
                                {employeeClientNames[emp.id]}
                              </span>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell className="p-1">
                          {isRouteEmployee(emp) ? (
                            <Badge variant="warning" className="text-[10px]">Sin cliente fijo</Badge>
                          ) : canManage ? (
                            <Select
                              value={employeeAssignment[emp.id]?.clientId ?? NONE}
                              onValueChange={(v) => handleClientChange(emp.id, v === NONE ? "" : v)}
                            >
                              <SelectTrigger className="h-8 min-w-[120px] text-xs">
                                {saving === `client|${emp.id}` ? (
                                  <Loader2 className="h-3 w-3 animate-spin" />
                                ) : (
                                  <SelectValue placeholder="Sin cliente" />
                                )}
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value={NONE}>Sin cliente</SelectItem>
                                {clients.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          ) : (
                            <span className="text-sm text-muted-foreground">
                              {employeeClientNames[emp.id] ?? "—"}
                            </span>
                          )}
                        </TableCell>
                        {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                          const dayIso = isoDay(year, month, d);
                          const stId = row[dayIso];
                          const st = stId ? shiftById.get(stId) : undefined;
                          const key = `${emp.id}|${dayIso}`;
                          const valueInfo = st ? computeShiftValueInfo(emp, dayIso, st) : null;
                          const money = (n: number) => `$ ${Math.round(n).toLocaleString("es-CO")}`;
                          const tooltip = st
                            ? valueInfo
                              ? [
                                  `${st.name} · Valor hora (tarifas): ${money(valueInfo.hourly)}`,
                                  ...valueInfo.concepts.map(
                                    (c) =>
                                      `${c.label}: ${c.hours}h x ${money(valueInfo.hourly)}${c.pct > 0 ? ` +${c.pct}%` : ""} = ${money(c.value)}`
                                  ),
                                  `Total turno (${valueInfo.totalHours}h): ${money(valueInfo.totalValue)}`,
                                ].join(" · ")
                              : st.name
                            : "";
                          return (
                            <TableCell key={d} className="p-0 text-center">
                              <Popover
                                open={openCell?.empId === emp.id && openCell?.day === dayIso}
                                onOpenChange={(o) => setOpenCell(o ? { empId: emp.id, day: dayIso } : null)}
                              >
                                <PopoverTrigger asChild>
                                  <button
                                    className="flex h-9 w-10 items-center justify-center border border-border/40 text-[10px] font-medium transition-colors hover:bg-primary/10"
                                    style={cellStyle(dayIso, st)}
                                    title={tooltip}
                                  >
                                    {saving === key ? (
                                      <Loader2 className="h-3 w-3 animate-spin" />
                                    ) : st ? (
                                      st.name.slice(0, 2).toUpperCase()
                                    ) : (
                                      ""
                                    )}
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-80 p-2">
                                  <p className="mb-1 text-xs font-medium text-muted-foreground">
                                    {emp.full_name} — {dayIso}
                                  </p>
                                  {valueInfo && (
                                    <div className="mb-2 space-y-1 rounded-md bg-primary/10 px-2 py-1.5 text-[11px] text-primary">
                                      <div className="flex justify-between">
                                        <span>Valor hora (Tarifas)</span>
                                        <span className="font-medium">{money(valueInfo.hourly)}</span>
                                      </div>
                                      {valueInfo.concepts.length === 0 ? (
                                        <p className="text-[10px] text-primary/80">Sin horas trabajadas.</p>
                                      ) : (
                                        valueInfo.concepts.map((c) => (
                                          <div key={c.label} className="flex justify-between gap-2">
                                            <span className="flex-1">
                                              {c.label}: {c.hours}h × {money(valueInfo.hourly)}
                                              {c.pct > 0 ? ` × (1+${c.pct}%)` : ""}
                                            </span>
                                            <span className="whitespace-nowrap font-medium">{money(c.value)}</span>
                                          </div>
                                        ))
                                      )}
                                      <div className="flex justify-between border-t border-primary/20 pt-1 font-semibold">
                                        <span>Total turno ({valueInfo.totalHours}h)</span>
                                        <span>{money(valueInfo.totalValue)}</span>
                                      </div>
                                      {(valueInfo.isHoliday || valueInfo.isSunday) && valueInfo.appliesSundayHoliday && (
                                        <p className="text-[10px] text-primary/80">
                                          Recargo {valueInfo.isHoliday ? "festivo" : "dominical"} aplicado.
                                        </p>
                                      )}
                                    </div>
                                  )}
                                  <div className="grid grid-cols-1 gap-1">
                                    {shiftTypes.map((s) => (
                                      <button
                                        key={s.id}
                                        className="flex items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-accent"
                                        onClick={() => pickShift(emp.id, dayIso, s.id)}
                                      >
                                        <span className="h-3 w-3 rounded" style={{ backgroundColor: s.color }} />
                                        {s.name}
                                      </button>
                                    ))}
                                    {stId && (
                                      <button
                                        className="mt-1 flex items-center gap-2 rounded px-2 py-1 text-left text-xs text-destructive hover:bg-destructive/10"
                                        onClick={() => pickShift(emp.id, dayIso, null)}
                                      >
                                        <Trash2 className="h-3 w-3" />

                                        Quitar turno
                                      </button>
                                    )}
                                  </div>
                                </PopoverContent>
                              </Popover>
                            </TableCell>
                          );
                        })}
                        <TableCell className="text-center text-sm font-medium">
                          {hourTotalsByEmployee[emp.id] || ""}
                        </TableCell>
                      </TableRow>
                    );
                  })}
                  <TableRow className="bg-muted/40 font-medium">
                    {(canManage || canDelete) && <TableCell className="sticky left-0 z-20 bg-muted/40" />}
                    <TableCell className="sticky left-10 z-10 bg-muted/40 text-xs">
                      Total horas/día
                    </TableCell>
                    <TableCell />
                    {Array.from({ length: daysInMonth }, (_, i) => i + 1).map((d) => {
                      const dayIso = isoDay(year, month, d);
                      return (
                        <TableCell key={d} className="text-center text-xs">
                          {hourTotalsByDay[dayIso] || ""}
                        </TableCell>
                      );
                    })}
                    <TableCell />
                  </TableRow>
                </TableBody>
              </Table>
            </div>
          )}

          {/* Leyenda */}
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-xs text-muted-foreground">Leyenda:</span>
            {shiftTypes.map((s) => (
              <span key={s.id} className="flex items-center gap-1 text-xs">
                <span className="h-3 w-3 rounded" style={{ backgroundColor: s.color }} />
                {s.name}
              </span>
            ))}
          </div>
        </CardContent>
      </Card>

      <Dialog open={templateDialogOpen} onOpenChange={setTemplateDialogOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Aplicar plantilla de turnos</DialogTitle>
          <DialogDescription>
            Reemplaza la programación de los empleados visibles con la plantilla seleccionada,
            respetando los días de la semana del mes. Si la plantilla tiene un cargo asignado,
            solo se aplica a los empleados con ese cargo.
          </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label>Plantilla</Label>
            <Select value={applyTemplateId} onValueChange={setApplyTemplateId}>
              <SelectTrigger><SelectValue placeholder="Selecciona una plantilla" /></SelectTrigger>
              <SelectContent>
                {templates.map((t) => {
                  const posName = t.job_position_id
                    ? jobPositions.find((p) => p.id === t.job_position_id)?.name
                    : null;
                  return (
                    <SelectItem key={t.id} value={t.id}>
                      {t.name}{posName ? ` — ${posName}` : ""}
                    </SelectItem>
                  );
                })}
              </SelectContent>
            </Select>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setTemplateDialogOpen(false)}>Cancelar</Button>
            <Button onClick={applyTemplateToAll} disabled={!applyTemplateId || saving === "template"}>
              {saving === "template" && <Loader2 className="h-4 w-4 animate-spin" />}
              Aplicar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar programación del mes?</AlertDialogTitle>
            <AlertDialogDescription>
              Se eliminarán todos los turnos de {deleteTarget?.full_name} para {monthLabel}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={deleteEmployeeMonth}>Eliminar</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ShiftSchedule;
