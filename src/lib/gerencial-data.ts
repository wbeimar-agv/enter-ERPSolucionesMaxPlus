// Hook central de datos para Análisis Gerencial.
// Carga los registros crudos de los módulos en paralelo y los filtra por empresa (is_special).
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import type {
  Employee,
  Client,
  Assignment,
  ClientContract,
  EmployeeContract,
  Quote,
  Interview,
  Memo,
  PayrollEvent,
  PayrollRun,
  PayrollRunLine,
  InventoryItem,
  UniformDelivery,
  SgsstSurvey,
  AttendanceRecord,
  LogbookEntry,
  PersonnelRequest,
  Invoice,
  Payment,
  ResumeBankEntry,
  JobPosition,
  ServiceType,
  MemoType,
} from "@/lib/types";
import type { AnalyticsFilters } from "./gerencial-types";
import { rangeFor } from "./gerencial-period";

export interface GerencialRawData {
  employees: Employee[];
  clients: Client[];
  assignments: Assignment[];
  clientContracts: ClientContract[];
  employeeContracts: EmployeeContract[];
  quotes: Quote[];
  interviews: Interview[];
  memos: Memo[];
  memoTypes: MemoType[];
  payrollEvents: PayrollEvent[];
  payrollRuns: PayrollRun[];
  payrollRunLines: PayrollRunLine[];
  inventoryItems: InventoryItem[];
  uniformDeliveries: UniformDelivery[];
  sgsstSurveys: SgsstSurvey[];
  attendanceRecords: AttendanceRecord[];
  logbookEntries: LogbookEntry[];
  personnelRequests: PersonnelRequest[];
  invoices: Invoice[];
  payments: Payment[];
  resumeBank: ResumeBankEntry[];
  jobPositions: JobPosition[];
  serviceTypes: ServiceType[];
}

export interface UseGerencialDataReturn {
  data: GerencialRawData | null;
  loading: boolean;
  error: string | null;
}

export function useGerencialData(): UseGerencialDataReturn {
  const isSpecial = useSpecialMode();
  const [data, setData] = useState<GerencialRawData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setError(null);
      try {
        const [
          employeesRes,
          clientsRes,
          assignmentsRes,
          clientContractsRes,
          employeeContractsRes,
          quotesRes,
          interviewsRes,
          memosRes,
          memoTypesRes,
          payrollEventsRes,
          payrollRunsRes,
          payrollRunLinesRes,
          inventoryRes,
          uniformDeliveriesRes,
          sgsstSurveysRes,
          attendanceRecordsRes,
          logbookRes,
          personnelRequestsRes,
          invoicesRes,
          paymentsRes,
          resumeBankRes,
          jobPositionsRes,
          serviceTypesRes,
        ] = await Promise.all([
          supabase.from("employees").select("*").eq("is_special", isSpecial),
          supabase.from("clients").select("*").eq("is_special", isSpecial),
          supabase.from("assignments").select("*"),
          supabase.from("client_contracts").select("*"),
          supabase.from("employee_contracts").select("*"),
          supabase.from("quotes").select("*"),
          supabase.from("interviews").select("*"),
          supabase.from("memos").select("*"),
          supabase.from("memo_types").select("*"),
          supabase.from("payroll_events").select("*"),
          supabase.from("payroll_runs").select("*"),
          supabase.from("payroll_run_lines").select("*"),
          supabase.from("inventory_items").select("*"),
          supabase.from("uniform_deliveries").select("*"),
          supabase.from("sgsst_surveys").select("*"),
          supabase.from("attendance_records").select("*"),
          supabase.from("logbook_entries").select("*"),
          supabase.from("personnel_requests").select("*"),
          supabase.from("invoices").select("*"),
          supabase.from("payments").select("*"),
          supabase.from("resume_bank").select("*"),
          supabase.from("job_positions").select("*"),
          supabase.from("service_types").select("*"),
        ]);
        if (cancelled) return;
        const errs = [
          employeesRes.error,
          clientsRes.error,
          assignmentsRes.error,
          clientContractsRes.error,
          employeeContractsRes.error,
          quotesRes.error,
          interviewsRes.error,
          memosRes.error,
          memoTypesRes.error,
          payrollEventsRes.error,
          payrollRunsRes.error,
          payrollRunLinesRes.error,
          inventoryRes.error,
          uniformDeliveriesRes.error,
          sgsstSurveysRes.error,
          attendanceRecordsRes.error,
          logbookRes.error,
          personnelRequestsRes.error,
          invoicesRes.error,
          paymentsRes.error,
          resumeBankRes.error,
          jobPositionsRes.error,
          serviceTypesRes.error,
        ].filter(Boolean);
        if (errs.length) {
          setError(`Error cargando datos: ${(errs[0] as { message: string }).message}`);
          setData(null);
        } else {
          setData({
            employees: (employeesRes.data as Employee[]) ?? [],
            clients: (clientsRes.data as Client[]) ?? [],
            assignments: (assignmentsRes.data as Assignment[]) ?? [],
            clientContracts: (clientContractsRes.data as ClientContract[]) ?? [],
            employeeContracts: (employeeContractsRes.data as EmployeeContract[]) ?? [],
            quotes: (quotesRes.data as Quote[]) ?? [],
            interviews: (interviewsRes.data as Interview[]) ?? [],
            memos: (memosRes.data as Memo[]) ?? [],
            memoTypes: (memoTypesRes.data as MemoType[]) ?? [],
            payrollEvents: (payrollEventsRes.data as PayrollEvent[]) ?? [],
            payrollRuns: (payrollRunsRes.data as PayrollRun[]) ?? [],
            payrollRunLines: (payrollRunLinesRes.data as PayrollRunLine[]) ?? [],
            inventoryItems: (inventoryRes.data as InventoryItem[]) ?? [],
            uniformDeliveries: (uniformDeliveriesRes.data as UniformDelivery[]) ?? [],
            sgsstSurveys: (sgsstSurveysRes.data as SgsstSurvey[]) ?? [],
            attendanceRecords: (attendanceRecordsRes.data as AttendanceRecord[]) ?? [],
            logbookEntries: (logbookRes.data as LogbookEntry[]) ?? [],
            personnelRequests: (personnelRequestsRes.data as PersonnelRequest[]) ?? [],
            invoices: (invoicesRes.data as Invoice[]) ?? [],
            payments: (paymentsRes.data as Payment[]) ?? [],
            resumeBank: (resumeBankRes.data as ResumeBankEntry[]) ?? [],
            jobPositions: (jobPositionsRes.data as JobPosition[]) ?? [],
            serviceTypes: (serviceTypesRes.data as ServiceType[]) ?? [],
          });
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Error desconocido");
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    load();
    return () => {
      cancelled = true;
    };
  }, [isSpecial]);

  return { data, loading, error };
}

// Helper para aplicar filtros a los registros con campos relevantes.
// Devuelve sets de ids permitidos según cliente/tipo/supervisor/cargo.
export interface FilterContext {
  clientIds: Set<string> | null;
  employeeIds: Set<string> | null;
  serviceTypes: Set<string> | null;
  jobPositionIds: Set<string> | null;
}

export function useFilterContext(
  data: GerencialRawData | null,
  filters: AnalyticsFilters
): FilterContext {
  return useMemo(() => {
    if (!data) return { clientIds: null, employeeIds: null, serviceTypes: null, jobPositionIds: null };
    let clientIds: Set<string> | null = null;
    if (filters.clientId !== "all") {
      clientIds = new Set([filters.clientId]);
    }
    // supervisor filtra por cliente via logbook creados por ese usuario (proxy de supervisor)
    if (filters.supervisorId !== "all") {
      const supEmployees = new Set(
        data.assignments
          .filter((a) => a.created_by === filters.supervisorId)
          .map((a) => a.employee_id)
      );
      const supClients = new Set(
        data.logbookEntries
          .filter((l) => l.created_by === filters.supervisorId)
          .map((l) => l.client_id)
      );
      clientIds = clientIds
        ? new Set([...clientIds].filter((c) => supClients.has(c)))
        : supClients;
      void supEmployees;
    }
    let employeeIds: Set<string> | null = null;
    if (filters.serviceType !== "all" || filters.clientId !== "all" || filters.jobPositionId !== "all") {
      employeeIds = new Set(
        data.employees
          .filter((e) => {
            if (filters.jobPositionId !== "all" && e.job_position_id !== filters.jobPositionId) return false;
            return true;
          })
          .map((e) => e.id)
      );
      if (filters.clientId !== "all" || filters.serviceType !== "all") {
        const byAssign = new Set(
          data.assignments
            .filter((a) => {
              if (filters.clientId !== "all" && a.client_id !== filters.clientId) return false;
              if (filters.serviceType !== "all" && a.service_type !== filters.serviceType) return false;
              return true;
            })
            .map((a) => a.employee_id)
        );
        employeeIds = new Set([...employeeIds].filter((id) => byAssign.has(id)));
      }
    }
    const serviceTypes =
      filters.serviceType !== "all" ? new Set([filters.serviceType]) : null;
    const jobPositionIds =
      filters.jobPositionId !== "all" ? new Set([filters.jobPositionId]) : null;
    return { clientIds, employeeIds, serviceTypes, jobPositionIds };
  }, [data, filters]);
}

// Período actual y anterior derivados de los filtros
export function usePeriodRanges(filters: AnalyticsFilters) {
  return useMemo(() => {
    const current = rangeFor(filters.period, filters.refDate);
    return { current };
  }, [filters.period, filters.refDate]);
}
