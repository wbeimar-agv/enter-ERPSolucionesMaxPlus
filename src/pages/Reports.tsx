import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts";
import { ChartContainer, ChartTooltipContent } from "@/components/ui/chart";
import { IncidenceAnalytics } from "@/components/incidence-analytics";
import { exportToExcel } from "@/lib/excel";
import { computeTenure } from "@/lib/date-utils";
import {
  generateAllContractsPdf,
  generateAllPayrollPdf,
  generateAllDeliveriesPdf,
  generatePayrollRunSummaryPdf,
  generateAllPayslipsPdf,
  generateWorkPlansByClientPdf,
  generateEmployeeQrCardsPdf,
  runPdfAction,
} from "@/lib/pdf";
import { PdfVerButton } from "@/components/pdf-ver-button";
import { InactiveEmployeesReportButton } from "@/components/employees/inactive-employees-report-button";
import { filterActiveEmployees } from "@/lib/employee-status";
import { consolidatePayrollLines } from "@/lib/payroll-consolidation";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Loader2, Download, AlertTriangle, Clock, CheckCircle2, FileDown } from "lucide-react";
import { deriveEmployeeEmail, deriveEmployeePassword } from "@/lib/employee-access";
import {
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  LOYALTY_PLAN_STATUS_LABELS,
  PERMISSION_REQUEST_STATUS_LABELS,
  type Area,
  type ArlProvider,
  type City,
  type Client,
  type ClientContract,
  type ClientContractService,
  type ClientLoyaltyEvent,
  type ClientLoyaltyPlan,
  type ClientSurveyResponse,
  type Employee,
  type EmployeeContract,
  type EpsProvider,
  type InterviewQuestion,
  type JobPosition,
  type LoyaltyType,
  type PayrollEvent,
  type PayrollEventTypeCatalog,
  type PayrollRunLine,
  type PensionFund,
  type PermissionRequest,
  type PermissionType,
  type SeveranceFund,
  type ServiceType,
  type UniformDelivery,
  type WellnessFund,
} from "@/lib/types";

const Reports = () => {
  const isSpecial = useSpecialMode();
  const { companyProfile } = useCompanyProfile();
  const [loading, setLoading] = useState(true);
  const [events, setEvents] = useState<PayrollEvent[]>([]);
  const [allEvents, setAllEvents] = useState<PayrollEvent[]>([]);
  const [eventTypes, setEventTypes] = useState<PayrollEventTypeCatalog[]>([]);
  const [employees, setEmployees] = useState<Employee[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [cities, setCities] = useState<City[]>([]);
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [employeeContracts, setEmployeeContracts] = useState<EmployeeContract[]>([]);
  const [contractServices, setContractServices] = useState<ClientContractService[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);
  const [deliveries, setDeliveries] = useState<UniformDelivery[]>([]);
  const [assignmentCounts, setAssignmentCounts] = useState<Record<string, number>>({});
  const [epsOptions, setEpsOptions] = useState<EpsProvider[]>([]);
  const [arlOptions, setArlOptions] = useState<ArlProvider[]>([]);
  const [pensionOptions, setPensionOptions] = useState<PensionFund[]>([]);
  const [severanceOptions, setSeveranceOptions] = useState<SeveranceFund[]>([]);
  const [wellnessOptions, setWellnessOptions] = useState<WellnessFund[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [generatingPdf, setGeneratingPdf] = useState<string | null>(null);
  const [loyaltyPlans, setLoyaltyPlans] = useState<ClientLoyaltyPlan[]>([]);
  const [loyaltyTypes, setLoyaltyTypes] = useState<LoyaltyType[]>([]);
  const [loyaltyEvents, setLoyaltyEvents] = useState<ClientLoyaltyEvent[]>([]);
  const [surveyResponses, setSurveyResponses] = useState<ClientSurveyResponse[]>([]);
  const [surveyQuestions, setSurveyQuestions] = useState<InterviewQuestion[]>([]);
  const [permissionRequests, setPermissionRequests] = useState<PermissionRequest[]>([]);
  const [permissionTypes, setPermissionTypes] = useState<PermissionType[]>([]);
  const [employeeProfiles, setEmployeeProfiles] = useState<{ employee_id: string; full_name: string }[]>([]);
  const [profileEmails, setProfileEmails] = useState<Record<string, string>>({});
  const [deliveryFilter, setDeliveryFilter] = useState<"all" | "overdue" | "dueSoon" | "onTrack">("all");
  const [nomYear, setNomYear] = useState(new Date().getFullYear());
  const [nomMonth, setNomMonth] = useState(new Date().getMonth() + 1);
  const [nomLoading, setNomLoading] = useState<string | null>(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      const [
        eventsRes,
        allEventsRes,
        eventTypeRes,
        employeesRes,
        clientsRes,
        citiesRes,
        assignmentsRes,
        contractsRes,
        employeeContractsRes,
        contractServicesRes,
        serviceTypesRes,
        deliveriesRes,
        epsRes,
        arlRes,
        pensionRes,
        severanceRes,
        wellnessRes,
        jobPositionsRes,
        areasRes,
        loyaltyPlansRes,
        loyaltyTypesRes,
        loyaltyEventsRes,
        surveyResponsesRes,
        surveyQuestionsRes,
        permissionRequestsRes,
        permissionTypesRes,
        profilesRes,
      ] = await Promise.all([
      supabase.from("payroll_events").select("*").eq("status", "aprobada"),
      supabase.from("payroll_events").select("*"),
      supabase.from("payroll_event_types").select("*"),
      supabase.from("employees").select("*").eq("is_special", isSpecial),
        supabase.from("clients").select("*").eq("is_special", isSpecial),
        supabase.from("cities").select("*"),
        supabase.from("assignments").select("client_id").eq("status", "activa"),
        supabase.from("client_contracts").select("*"),
        supabase.from("employee_contracts").select("*"),
        supabase.from("client_contract_services").select("*"),
        supabase.from("service_types").select("*"),
        supabase.from("uniform_deliveries").select("*"),
        supabase.from("eps_providers").select("*"),
        supabase.from("arl_providers").select("*"),
        supabase.from("pension_funds").select("*"),
        supabase.from("severance_funds").select("*"),
        supabase.from("wellness_funds").select("*"),
        supabase.from("job_positions").select("*"),
        supabase.from("areas").select("*"),
        supabase.from("client_loyalty_plans").select("*"),
        supabase.from("loyalty_types").select("*"),
        supabase.from("client_loyalty_events").select("*").order("created_at", { ascending: false }),
        supabase.from("client_survey_responses").select("*"),
        supabase.from("interview_questions").select("*"),
        supabase.from("permission_requests").select("*"),
        supabase.from("permission_types").select("*"),
        supabase.from("profiles").select("employee_id, full_name").not("employee_id", "is", null),
      ]);
      const { data: sessionData } = await supabase.auth.getSession();
      const emailsRes = await supabase.functions.invoke("manage-user", {
        body: { action: "list_emails" },
        headers: { Authorization: `Bearer ${sessionData.session?.access_token}` },
      });
      setEvents(eventsRes.data ?? []);
      setAllEvents(allEventsRes.data ?? []);
      setEventTypes(eventTypeRes.data ?? []);
      setEmployees(employeesRes.data ?? []);
      setClients(clientsRes.data ?? []);
      setCities(citiesRes.data ?? []);
      setContracts(contractsRes.data ?? []);
      setEmployeeContracts(employeeContractsRes.data ?? []);
      setContractServices(contractServicesRes.data ?? []);
      setServiceTypes(serviceTypesRes.data ?? []);
      setDeliveries(deliveriesRes.data ?? []);
      setEpsOptions(epsRes.data ?? []);
      setArlOptions(arlRes.data ?? []);
      setPensionOptions(pensionRes.data ?? []);
      setSeveranceOptions(severanceRes.data ?? []);
      setWellnessOptions(wellnessRes.data ?? []);
      setJobPositions(jobPositionsRes.data ?? []);
      setAreas(areasRes.data ?? []);
      setLoyaltyPlans(loyaltyPlansRes.data ?? []);
      setLoyaltyTypes(loyaltyTypesRes.data ?? []);
      setLoyaltyEvents(loyaltyEventsRes.data ?? []);
      setSurveyResponses(surveyResponsesRes.data ?? []);
      setSurveyQuestions(surveyQuestionsRes.data ?? []);
      setPermissionRequests(permissionRequestsRes.data ?? []);
      setPermissionTypes(permissionTypesRes.data ?? []);
      setEmployeeProfiles((profilesRes.data as { employee_id: string; full_name: string }[] | null) ?? []);
      setProfileEmails((emailsRes.data as { emails?: Record<string, string> } | null)?.emails ?? {});
      const counts: Record<string, number> = {};
      for (const a of assignmentsRes.data ?? []) {
        counts[a.client_id] = (counts[a.client_id] ?? 0) + 1;
      }
      setAssignmentCounts(counts);
      setLoading(false);
    };
    load();
  }, []);

  const employeesMap = useMemo(() => new Map(employees.map((e) => [e.id, e])), [employees]);
  // Reportes y sistemas muestran solo empleados activos; los inactivos se
  // conservan en el histórico y se consultan mediante el "Informe de inactivos".
  const activeEmployees = useMemo(() => filterActiveEmployees(employees), [employees]);
  const activeEmployeesMap = useMemo(
    () => new Map(activeEmployees.map((e) => [e.id, e])),
    [activeEmployees]
  );
  const eventTypeMap = useMemo(() => new Map(eventTypes.map((t) => [t.id, t.name])), [eventTypes]);
  const eventLabel = (e: PayrollEvent) =>
    (e.event_type_id && eventTypeMap.get(e.event_type_id)) ||
    (e.type ? PAYROLL_TYPE_LABELS[e.type] : "") ||
    "Novedad";
  const citiesMap = useMemo(() => new Map(cities.map((c) => [c.id, c])), [cities]);
  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const epsMap = useMemo(() => new Map(epsOptions.map((o) => [o.id, o.name])), [epsOptions]);
  const arlMap = useMemo(() => new Map(arlOptions.map((o) => [o.id, o.name])), [arlOptions]);
  const pensionMap = useMemo(() => new Map(pensionOptions.map((o) => [o.id, o.name])), [pensionOptions]);
  const severanceMap = useMemo(() => new Map(severanceOptions.map((o) => [o.id, o.name])), [severanceOptions]);
  const wellnessMap = useMemo(() => new Map(wellnessOptions.map((o) => [o.id, o.name])), [wellnessOptions]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const areasMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const serviceTypesMap = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);

  // Mapa de empleado → perfil (para mostrar usuario/clave de acceso en reportes).
  const employeeProfileMap = useMemo(
    () => new Map(employeeProfiles.map((p) => [p.employee_id, p])),
    [employeeProfiles]
  );
  const loyaltyTypesMap = useMemo(() => new Map(loyaltyTypes.map((t) => [t.id, t.name])), [loyaltyTypes]);
  const surveyQuestionsMap = useMemo(() => new Map(surveyQuestions.map((q) => [q.id, q.question_text])), [surveyQuestions]);
  const lastLoyaltyEventByPlan = useMemo(() => {
    const map = new Map<string, ClientLoyaltyEvent>();
    for (const event of loyaltyEvents) {
      if (!map.has(event.loyalty_plan_id)) map.set(event.loyalty_plan_id, event);
    }
    return map;
  }, [loyaltyEvents]);

  const perceptionByQuestion = useMemo(() => {
    const grouped = new Map<string, { total: number; count: number }>();
    for (const r of surveyResponses) {
      if (r.score == null) continue;
      const entry = grouped.get(r.question_id) ?? { total: 0, count: 0 };
      entry.total += r.score;
      entry.count += 1;
      grouped.set(r.question_id, entry);
    }
    return Array.from(grouped.entries()).map(([questionId, data]) => {
      const label = surveyQuestionsMap.get(questionId) ?? "—";
      return {
        question: label.length > 30 ? `${label.slice(0, 30)}…` : label,
        promedio: Number((data.total / data.count).toFixed(1)),
      };
    });
  }, [surveyResponses, surveyQuestionsMap]);

  const perceptionByClient = useMemo(() => {
    const planClientMap = new Map(loyaltyPlans.map((p) => [p.id, p.client_id]));
    const grouped = new Map<string, { total: number; count: number }>();
    for (const r of surveyResponses) {
      if (r.score == null) continue;
      const clientId = planClientMap.get(r.loyalty_plan_id);
      if (!clientId) continue;
      const entry = grouped.get(clientId) ?? { total: 0, count: 0 };
      entry.total += r.score;
      entry.count += 1;
      grouped.set(clientId, entry);
    }
    return Array.from(grouped.entries())
      .map(([clientId, data]) => ({
        client: clientsMap.get(clientId)?.name ?? "—",
        promedio: Number((data.total / data.count).toFixed(1)),
      }))
      .sort((a, b) => a.promedio - b.promedio);
  }, [surveyResponses, loyaltyPlans, clientsMap]);
  const permissionTypesMap = useMemo(() => new Map(permissionTypes.map((t) => [t.id, t])), [permissionTypes]);
  const permissionsByJobPosition = useMemo(() => {
    const grouped = new Map<string, number>();
    for (const r of permissionRequests) {
      const employee = activeEmployeesMap.get(r.employee_id);
      if (!employee) continue;
      const jobPositionId = employee?.job_position_id;
      const label = jobPositionId ? jobPositionsMap.get(jobPositionId) ?? "Sin cargo" : "Sin cargo";
      grouped.set(label, (grouped.get(label) ?? 0) + 1);
    }
    return Array.from(grouped.entries()).map(([jobPosition, count]) => ({ jobPosition, count }));
  }, [permissionRequests, activeEmployeesMap, jobPositionsMap]);
  const permissionStats = useMemo(() => {
    const activeRequests = permissionRequests.filter((p) => activeEmployeesMap.has(p.employee_id));
    const pendiente = activeRequests.filter((p) => p.status === "pendiente").length;
    const aprobado = activeRequests.filter((p) => p.status === "aprobado").length;
    const rechazado = activeRequests.filter((p) => p.status === "rechazado").length;
    return { pendiente, aprobado, rechazado };
  }, [permissionRequests, activeEmployeesMap]);
  const contractServicesByContract = useMemo(() => {
    const map = new Map<string, ClientContractService[]>();
    for (const row of contractServices) {
      const list = map.get(row.contract_id) ?? [];
      list.push(row);
      map.set(row.contract_id, list);
    }
    return map;
  }, [contractServices]);
  const contractServiceLabelsMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const [contractId, rows] of contractServicesByContract.entries()) {
      map.set(
        contractId,
        rows.map((r) => `${serviceTypesMap.get(r.service_type_id) ?? "—"} (${r.staff_count})`).join(", ")
      );
    }
    return map;
  }, [contractServicesByContract, serviceTypesMap]);

  const byType = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const e of events) {
      if (!activeEmployeesMap.has(e.employee_id)) continue;
      counts[e.type] = (counts[e.type] ?? 0) + 1;
    }
    return Object.entries(counts).map(([type, count]) => ({
      type: PAYROLL_TYPE_LABELS[type as PayrollEvent["type"]],
      count,
    }));
  }, [events, activeEmployeesMap]);

  const byClient = useMemo(
    () =>
      clients
        .map((c) => ({ client: c, count: assignmentCounts[c.id] ?? 0 }))
        .sort((a, b) => b.count - a.count)
        .filter((c) => c.count > 0),
    [clients, assignmentCounts]
  );

  const pendingDeliveries = useMemo(
    () => deliveries.filter((d) => d.status === "pendiente" && activeEmployeesMap.has(d.employee_id)),
    [deliveries, activeEmployeesMap]
  );

  const today = new Date().toISOString().slice(0, 10);
  const in15Days = new Date(Date.now() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const deliveryDueStats = useMemo(() => {
    let overdue = 0;
    let dueSoon = 0;
    let onTrack = 0;
    for (const d of pendingDeliveries) {
      if (d.scheduled_date < today) overdue++;
      else if (d.scheduled_date <= in15Days) dueSoon++;
      else onTrack++;
    }
    return { overdue, dueSoon, onTrack };
  }, [pendingDeliveries, today, in15Days]);

  const sortedPendingDeliveries = useMemo(
    () => [...pendingDeliveries].sort((a, b) => a.scheduled_date.localeCompare(b.scheduled_date)),
    [pendingDeliveries]
  );

  // Entregas filtradas según el filtro de vencimiento seleccionado.
  const filteredDeliveries = useMemo(() => {
    if (deliveryFilter === "all") return sortedPendingDeliveries;
    return sortedPendingDeliveries.filter((d) => {
      const isOverdue = d.scheduled_date < today;
      const isDueSoon = !isOverdue && d.scheduled_date <= in15Days;
      if (deliveryFilter === "overdue") return isOverdue;
      if (deliveryFilter === "dueSoon") return isDueSoon;
      return !isOverdue && !isDueSoon;
    });
  }, [sortedPendingDeliveries, deliveryFilter, today, in15Days]);

  // ============ Excel export handlers ============

  const exportPayrollByEmployee = () => {
    const labels = eventTypes.map((t) => t.name);
    const grouped = new Map<string, Record<string, number>>();
    for (const e of allEvents) {
      if (!activeEmployeesMap.has(e.employee_id)) continue;
      const label = eventLabel(e);
      const row = grouped.get(e.employee_id) ?? {};
      row[label] = (row[label] ?? 0) + 1;
      grouped.set(e.employee_id, row);
    }
    const rows = Array.from(grouped.entries()).map(([employeeId, byLabel]) => {
      const emp = activeEmployeesMap.get(employeeId);
      const row: Record<string, unknown> = {
        empleado: emp?.full_name ?? "—",
        documento: emp?.document_id ?? "—",
        total_novedades: Object.values(byLabel).reduce((a, b) => a + b, 0),
      };
      for (const label of labels) row[label] = byLabel[label] ?? 0;
      return row;
    });
    exportToExcel(
      "Novedades por empleado",
      [
        { header: "Empleado", key: "empleado", width: 28 },
        { header: "Documento", key: "documento", width: 16 },
        { header: "Total novedades", key: "total_novedades", width: 16 },
        ...labels.map((label) => ({ header: label, key: label, width: 20 })),
      ],
      rows,
      "novedades-por-empleado",
      companyProfile
    );
  };

  const exportPayrollByType = () => {
    const rows = allEvents
      .filter((e) => activeEmployeesMap.has(e.employee_id))
      .map((e) => ({
        tipo: eventLabel(e),
        empleado: activeEmployeesMap.get(e.employee_id)?.full_name ?? "—",
        fecha_inicio: e.start_date,
        fecha_fin: e.end_date ?? "",
        horas: e.hours ?? "",
        estado: PAYROLL_STATUS_LABELS[e.status],
      }));
    exportToExcel(
      "Novedades por tipo",
      [
        { header: "Tipo", key: "tipo", width: 26 },
        { header: "Empleado", key: "empleado", width: 26 },
        { header: "Fecha inicio", key: "fecha_inicio", width: 14 },
        { header: "Fecha fin", key: "fecha_fin", width: 14 },
        { header: "Horas", key: "horas", width: 10 },
        { header: "Estado", key: "estado", width: 14 },
      ],
      rows,
      "novedades-por-tipo",
      companyProfile
    );
  };

  const exportContractsByTypeAndCity = () => {
    const rows = contracts.map((c) => {
      const client = clientsMap.get(c.client_id);
      const city = client?.city_id ? citiesMap.get(client.city_id)?.name : "—";
      return {
        cliente: client?.name ?? "—",
        municipio: city ?? "—",
        tipo_servicio: contractServiceLabelsMap.get(c.id) ?? "—",
        numero_contrato: c.contract_number ?? "",
        vigencia_inicio: c.start_date,
        vigencia_fin: c.end_date ?? "",
        personal_pactado: c.staff_count ?? "",
        tarifa_mensual: c.monthly_rate ?? "",
        estado: c.status,
      };
    });
    exportToExcel(
      "Contratos por tipo y municipio",
      [
        { header: "Cliente", key: "cliente", width: 26 },
        { header: "Municipio", key: "municipio", width: 18 },
        { header: "Tipo de servicio", key: "tipo_servicio", width: 18 },
        { header: "N.º Contrato", key: "numero_contrato", width: 16 },
        { header: "Inicio", key: "vigencia_inicio", width: 12 },
        { header: "Fin", key: "vigencia_fin", width: 12 },
        { header: "Personal pactado", key: "personal_pactado", width: 16 },
        { header: "Tarifa mensual", key: "tarifa_mensual", width: 16 },
        { header: "Estado", key: "estado", width: 12 },
      ],
      rows,
      "contratos-por-tipo-municipio",
      companyProfile
    );
  };

  const exportPendingDeliveries = () => {
    const source = deliveryFilter === "all" ? sortedPendingDeliveries : filteredDeliveries;
    const rows = source.map((d) => ({
      empleado: employeesMap.get(d.employee_id)?.full_name ?? "—",
      documento: employeesMap.get(d.employee_id)?.document_id ?? "—",
      periodo: d.period_label,
      fecha_programada: d.scheduled_date,
      estado: d.scheduled_date < today ? "Vencida" : d.scheduled_date <= in15Days ? "Por vencer" : "Al día",
      dias_atraso: d.scheduled_date < today
        ? Math.floor((Date.now() - new Date(d.scheduled_date).getTime()) / 86400000)
        : 0,
    }));
    const fileName =
      deliveryFilter === "overdue"
        ? "dotacion-pendiente-vencidas"
        : deliveryFilter === "dueSoon"
          ? "dotacion-pendiente-por-vencer"
          : deliveryFilter === "onTrack"
            ? "dotacion-pendiente-al-dia"
            : "dotacion-pendiente";
    exportToExcel(
      "Dotación pendiente",
      [
        { header: "Empleado", key: "empleado", width: 26 },
        { header: "Documento", key: "documento", width: 16 },
        { header: "Periodo", key: "periodo", width: 22 },
        { header: "Fecha programada", key: "fecha_programada", width: 16 },
        { header: "Estado", key: "estado", width: 14 },
        { header: "Días de atraso", key: "dias_atraso", width: 14 },
      ],
      rows,
      fileName,
      companyProfile
    );
  };

  const exportEmployeesList = async (status: "activo" | "inactivo" | "all") => {
    const list = status === "all" ? employees : employees.filter((e) => e.status === status);
    const companyName = companyProfile?.legal_name ?? "";
    // Lookups adicionales para completar la tabla del empleado (panel de ingreso).
    const [docTypesRes, bankEntitiesRes, arlRisksRes] = await Promise.all([
      supabase.from("document_types").select("id, name"),
      supabase.from("bank_entities").select("id, name"),
      supabase.from("arl_risks").select("id, name"),
    ]);
    const docTypeMap = new Map<string, string>((docTypesRes.data ?? []).map((d) => [d.id, d.name]));
    const bankEntityMap = new Map<string, string>((bankEntitiesRes.data ?? []).map((b) => [b.id, b.name]));
    const arlRiskMap = new Map<string, string>((arlRisksRes.data ?? []).map((r) => [r.id, r.name]));
    const rows = list.map((e) => {
      const profile = employeeProfileMap.get(e.id);
      const email = profile ? (profileEmails[profile.full_name] ?? deriveEmployeeEmail(e.full_name, companyName)) : "";
      return {
        nombre: e.full_name,
        documento: e.document_id,
        tipo_documento: e.document_type_id ? docTypeMap.get(e.document_type_id) ?? "" : "",
        fecha_nacimiento: e.birth_date ?? "",
        genero: e.gender ?? "",
        nivel_educacion: e.education_level ?? "",
        cargo: e.job_position_id ? jobPositionsMap.get(e.job_position_id) ?? "" : "",
        area: e.area_id ? areasMap.get(e.area_id) ?? "" : "",
        tipo_servicio: e.service_type_id ? serviceTypesMap.get(e.service_type_id) ?? "" : "",
        telefono: e.phone ?? "",
        correo: e.email ?? "",
        direccion: e.address ?? "",
        contacto_emergencia: e.emergency_contact ?? "",
        usuario: email,
        clave: profile ? deriveEmployeePassword(e.full_name) : "",
        fecha_ingreso: e.hire_date ?? "",
        fecha_retiro: e.termination_date ?? "",
        tiempo_empresa: computeTenure(e.hire_date),
        estado: e.status,
        eps: e.eps_id ? epsMap.get(e.eps_id) ?? "" : "",
        arl: e.arl_id ? arlMap.get(e.arl_id) ?? "" : "",
        riesgo_arl: e.arl_risk_id ? arlRiskMap.get(e.arl_risk_id) ?? "" : "",
        fondo_pension: e.pension_fund_id ? pensionMap.get(e.pension_fund_id) ?? "" : "",
        fondo_cesantias: e.severance_fund_id ? severanceMap.get(e.severance_fund_id) ?? "" : "",
        fondo_bienestar: e.wellness_fund_id ? wellnessMap.get(e.wellness_fund_id) ?? "" : "",
        entidad_bancaria: e.bank_entity_id ? bankEntityMap.get(e.bank_entity_id) ?? "" : "",
        tipo_cuenta: e.bank_account_type ?? "",
        numero_cuenta: e.bank_account_number ?? "",
        salario_base: e.base_salary ?? "",
        bono_desempeno: e.performance_bonus ?? "",
        bono_fechas_especiales: e.special_dates_bonus ?? "",
        auxilio_alimentacion: e.food_allowance ?? "",
        bono_extralegal: e.extralegal_allowance ?? "",
        notas: e.notes ?? "",
      };
    });
    exportToExcel(
      status === "activo" ? "Empleados activos" : status === "inactivo" ? "Empleados retirados" : "Todos los empleados",
      [
        { header: "Nombre", key: "nombre", width: 26 },
        { header: "Documento", key: "documento", width: 16 },
        { header: "Tipo documento", key: "tipo_documento", width: 16 },
        { header: "Fecha nacimiento", key: "fecha_nacimiento", width: 14 },
        { header: "Género", key: "genero", width: 12 },
        { header: "Nivel educación", key: "nivel_educacion", width: 14 },
        { header: "Cargo", key: "cargo", width: 20 },
        { header: "Área", key: "area", width: 18 },
        { header: "Tipo de servicio", key: "tipo_servicio", width: 18 },
        { header: "Teléfono", key: "telefono", width: 14 },
        { header: "Correo", key: "correo", width: 24 },
        { header: "Dirección", key: "direccion", width: 26 },
        { header: "Contacto emergencia", key: "contacto_emergencia", width: 22 },
        { header: "Usuario", key: "usuario", width: 24 },
        { header: "Clave", key: "clave", width: 14 },
        { header: "Fecha ingreso", key: "fecha_ingreso", width: 14 },
        { header: "Fecha retiro", key: "fecha_retiro", width: 14 },
        { header: "Tiempo en la empresa", key: "tiempo_empresa", width: 26 },
        { header: "Estado", key: "estado", width: 12 },
        { header: "EPS", key: "eps", width: 18 },
        { header: "ARL", key: "arl", width: 18 },
        { header: "Riesgo ARL", key: "riesgo_arl", width: 14 },
        { header: "Fondo de pensión", key: "fondo_pension", width: 20 },
        { header: "Fondo de cesantías", key: "fondo_cesantias", width: 20 },
        { header: "Fondo de bienestar", key: "fondo_bienestar", width: 20 },
        { header: "Entidad bancaria", key: "entidad_bancaria", width: 18 },
        { header: "Tipo cuenta", key: "tipo_cuenta", width: 14 },
        { header: "N.º cuenta", key: "numero_cuenta", width: 18 },
        { header: "Salario base", key: "salario_base", width: 14 },
        { header: "Bono desempeño", key: "bono_desempeno", width: 14 },
        { header: "Bono fechas especiales", key: "bono_fechas_especiales", width: 16 },
        { header: "Auxilio alimentación", key: "auxilio_alimentacion", width: 16 },
        { header: "Bono extralegal", key: "bono_extralegal", width: 14 },
        { header: "Notas", key: "notas", width: 30 },
      ],
      rows,
      status === "activo"
        ? "empleados-activos-(base-de-personal)"
        : status === "inactivo"
          ? "empleados-retirados"
          : "empleados-todos",
      companyProfile
    );
  };

  const exportLoyaltyFollowUp = () => {
    const rows = loyaltyPlans.map((p) => {
      const lastEvent = lastLoyaltyEventByPlan.get(p.id);
      return {
        cliente: clientsMap.get(p.client_id)?.name ?? "—",
        tipo_fidelizacion: loyaltyTypesMap.get(p.loyalty_type_id) ?? "—",
        fecha_inicio: p.start_date,
        fecha_vencimiento: p.due_date,
        estado: LOYALTY_PLAN_STATUS_LABELS[p.status as keyof typeof LOYALTY_PLAN_STATUS_LABELS] ?? p.status,
        responsable: p.responsible_job_position_id ? jobPositionsMap.get(p.responsible_job_position_id) ?? "—" : "—",
        encuesta: p.survey_completed_at ? "Respondida" : p.survey_sent_at ? "Enviada" : "Pendiente",
        ultima_actividad: lastEvent ? new Date(lastEvent.created_at).toLocaleString("es-CO") : "",
      };
    });
    exportToExcel(
      "Seguimiento cuidado al cliente",
      [
        { header: "Cliente", key: "cliente", width: 26 },
        { header: "Tipo de fidelización", key: "tipo_fidelizacion", width: 26 },
        { header: "Fecha inicio", key: "fecha_inicio", width: 14 },
        { header: "Fecha vencimiento", key: "fecha_vencimiento", width: 16 },
        { header: "Estado", key: "estado", width: 14 },
        { header: "Responsable", key: "responsable", width: 22 },
        { header: "Encuesta", key: "encuesta", width: 14 },
        { header: "Última actividad", key: "ultima_actividad", width: 22 },
      ],
      rows,
      "seguimiento-cuidado-cliente",
      companyProfile
    );
  };

  const exportClientPerception = () => {
    const planClientMap = new Map(loyaltyPlans.map((p) => [p.id, p.client_id]));
    const rows = surveyResponses.map((r) => ({
      cliente: clientsMap.get(planClientMap.get(r.loyalty_plan_id) ?? "")?.name ?? "—",
      pregunta: surveyQuestionsMap.get(r.question_id) ?? "—",
      calificacion: r.score ?? r.answer_text ?? "",
      fecha_respuesta: new Date(r.created_at).toLocaleDateString("es-CO"),
    }));
    exportToExcel(
      "Percepción de clientes",
      [
        { header: "Cliente", key: "cliente", width: 26 },
        { header: "Pregunta", key: "pregunta", width: 40 },
        { header: "Calificación", key: "calificacion", width: 16 },
        { header: "Fecha de respuesta", key: "fecha_respuesta", width: 18 },
      ],
      rows,
      "percepcion-clientes",
      companyProfile
    );
  };

  const exportPermissionRequests = () => {
    const rows = permissionRequests
      .filter((r) => activeEmployeesMap.has(r.employee_id))
      .map((r) => {
        const employee = activeEmployeesMap.get(r.employee_id);
        const type = permissionTypesMap.get(r.permission_type_id);
        return {
          empleado: employee?.full_name ?? "—",
          cargo: employee?.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—",
          tipo_permiso: type?.name ?? "—",
          de_ley: type?.is_legal ? "Sí" : "No",
          fecha_inicio: r.start_date,
          fecha_fin: r.end_date ?? "",
          horas: r.hours_requested ?? "",
          estado: PERMISSION_REQUEST_STATUS_LABELS[r.status],
          aprobado_por: r.approver_signed_by_name ?? "",
          fecha_aprobacion: r.approved_at ? new Date(r.approved_at).toLocaleDateString("es-CO") : "",
        };
      });
    exportToExcel(
      "Permisos",
      [
        { header: "Empleado", key: "empleado", width: 26 },
        { header: "Cargo", key: "cargo", width: 20 },
        { header: "Tipo de permiso", key: "tipo_permiso", width: 22 },
        { header: "De ley", key: "de_ley", width: 10 },
        { header: "Fecha inicio", key: "fecha_inicio", width: 14 },
        { header: "Fecha fin", key: "fecha_fin", width: 14 },
        { header: "Horas", key: "horas", width: 10 },
        { header: "Estado", key: "estado", width: 14 },
        { header: "Aprobado por", key: "aprobado_por", width: 22 },
        { header: "Fecha aprobación", key: "fecha_aprobacion", width: 16 },
      ],
      rows,
      "permisos-por-cargo-empleado",
      companyProfile
    );
  };

  // ============ Bulk PDF export handlers (matricial, grouped) ============

  const handlePrintAllContracts = async (preview = false) => {
    setGeneratingPdf("contracts");
    try {
      const activeContracts = contracts.filter((c) => activeEmployeesMap.has(c.employee_id));
      const activeEmployeeContracts = employeeContracts.filter((c) =>
        activeEmployeesMap.has(c.employee_id)
      );
      await runPdfAction(
        () =>
          generateAllContractsPdf(
            activeContracts,
            activeEmployeeContracts,
            clientsMap,
            activeEmployeesMap,
            companyProfile,
            contractServiceLabelsMap
          ),
        preview
      );
    } finally {
      setGeneratingPdf(null);
    }
  };

  const handlePrintAllPayroll = async (preview = false) => {
    setGeneratingPdf("payroll");
    try {
      const activeEvents = allEvents.filter((e) => activeEmployeesMap.has(e.employee_id));
      await runPdfAction(
        () => generateAllPayrollPdf(activeEvents, activeEmployeesMap, companyProfile),
        preview
      );
    } finally {
      setGeneratingPdf(null);
    }
  };

  const handlePrintAllDeliveries = async (preview = false) => {
    setGeneratingPdf("deliveries");
    try {
      const activeDeliveries = deliveries.filter((d) => activeEmployeesMap.has(d.employee_id));
      await runPdfAction(
        () => generateAllDeliveriesPdf(activeDeliveries, activeEmployeesMap, companyProfile),
        preview
      );
    } finally {
      setGeneratingPdf(null);
    }
  };

  // Carnés QR de empleados para impresión y corte.
  // Genera automáticamente el token del portal para los empleados que no lo tengan.
  const handlePrintQrCards = async (preview = false) => {
    setGeneratingPdf("qrcards");
    try {
      const active = employees.filter((e) => e.status === "activo");

      // Generar tokens faltantes para empleados que aún no tienen portal_token.
      const withoutToken = active.filter((e) => !e.portal_token);
      if (withoutToken.length > 0) {
        let generated = 0;
        for (const emp of withoutToken) {
          const token = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
          const { error } = await supabase
            .from("employees")
            .update({ portal_token: token, portal_token_generated_at: new Date().toISOString() })
            .eq("id", emp.id);
          if (!error) {
            emp.portal_token = token;
            generated++;
          }
        }
        if (generated > 0) {
          toast.success(`${generated} token(s) de portal generados automáticamente`);
        }
      }

      await runPdfAction(() => generateEmployeeQrCardsPdf({
        employees: active.map((e) => ({
          id: e.id,
          full_name: e.full_name,
          document_id: e.document_id,
          phone: e.phone,
          portal_token: e.portal_token,
        })),
        company: companyProfile,
      }), preview);
    } finally {
      setGeneratingPdf(null);
    }
  };

  // ============ Nómina: reportes de turnos y liquidación ============

  const isoOfNom = (y: number, m: number, d: number) =>
    `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;

  const fetchNomLines = async (): Promise<PayrollRunLine[]> => {
    const { data: runs } = await supabase
      .from("payroll_runs")
      .select("id")
      .eq("year", nomYear)
      .eq("month", nomMonth);
    const ids = (runs ?? []).map((r) => r.id);
    if (ids.length === 0) return [];
    const { data: lines } = await supabase
      .from("payroll_run_lines")
      .select("*")
      .in("run_id", ids);
    // Consolida las corridas del mes (p. ej. primera + segunda quincena) en
    // una línea por empleado; si solo hay una corrida, las deja igual.
    return consolidatePayrollLines((lines ?? []) as PayrollRunLine[]);
  };

  const exportMonthlyShiftReport = async () => {
    setNomLoading("shift");
    try {
      const days = new Date(nomYear, nomMonth, 0).getDate();
      const [schedRes, empRes, shiftRes] = await Promise.all([
        supabase.from("monthly_shift_schedules").select("id, employee_id").eq("year", nomYear).eq("month", nomMonth),
        supabase.from("employees").select("*").eq("is_special", isSpecial).eq("status", "activo").order("full_name"),
        supabase.from("shift_types").select("*"),
      ]);
      const shiftMap = new Map((shiftRes.data ?? []).map((s) => [s.id as string, s as { name: string }]));
      const empBySchedule = new Map((schedRes.data ?? []).map((s) => [s.id as string, s.employee_id as string]));
      const schedIds = (schedRes.data ?? []).map((s) => s.id as string);
      const entryMap: Record<string, Record<string, string>> = {};
      if (schedIds.length > 0) {
        const { data: entries } = await supabase
          .from("monthly_shift_entries")
          .select("schedule_id, day, shift_type_id")
          .in("schedule_id", schedIds);
        for (const e of entries ?? []) {
          const empId = empBySchedule.get(e.schedule_id);
          if (!empId || !e.shift_type_id) continue;
          if (!entryMap[empId]) entryMap[empId] = {};
          entryMap[empId][e.day] = e.shift_type_id;
        }
      }
      const columns = [
        { header: "Empleado", key: "empleado", width: 28 },
        ...Array.from({ length: days }, (_, i) => ({ header: String(i + 1), key: `d${i + 1}`, width: 5 })),
      ];
      const rows = (empRes.data ?? []).map((emp) => {
        const row: Record<string, unknown> = { empleado: emp.full_name };
        for (let d = 1; d <= days; d++) {
          const stId = entryMap[emp.id]?.[isoOfNom(nomYear, nomMonth, d)];
          row[`d${d}`] = stId ? (shiftMap.get(stId)?.name ?? "").slice(0, 3) : "";
        }
        return row;
      });
      await exportToExcel(
        "Programación mensual",
        columns,
        rows,
        `programacion-mensual-${nomYear}-${nomMonth}`,
        companyProfile
      );
    } finally {
      setNomLoading(null);
    }
  };

  const exportHoursAndExtra = async () => {
    setNomLoading("hours");
    try {
      const lines = (await fetchNomLines()).filter((l) => activeEmployeesMap.has(l.employee_id));
      const rows = lines.map((l) => ({
        empleado: activeEmployeesMap.get(l.employee_id)?.full_name ?? "—",
        horas_ordinarias: l.ordinary_hours,
        extra_diurna_horas: l.extra_diurna_hours,
        extra_nocturna_horas: l.extra_nocturna_hours,
        recargo_nocturno_horas: l.recargo_nocturno_hours,
        extra_dominical_diurna_horas: l.extra_dominical_diurna_hours,
        extra_dominical_nocturna_horas: l.extra_dominical_nocturna_hours,
        ordinaria: l.ordinary_pay,
        extra_diurna: l.extra_diurna_pay,
        extra_nocturna: l.extra_nocturna_pay,
      }));
      await exportToExcel(
        "Horas trabajadas y extra",
        [
          { header: "Empleado", key: "empleado", width: 28 },
          { header: "Ordinarias (h)", key: "horas_ordinarias", width: 14 },
          { header: "Extra diurna (h)", key: "extra_diurna_horas", width: 16 },
          { header: "Extra nocturna (h)", key: "extra_nocturna_horas", width: 18 },
          { header: "Recargo nocturno (h)", key: "recargo_nocturno_horas", width: 18 },
          { header: "Extra dominical diurna (h)", key: "extra_dominical_diurna_horas", width: 22 },
          { header: "Extra dominical nocturna (h)", key: "extra_dominical_nocturna_horas", width: 24 },
          { header: "Ordinaria ($)", key: "ordinaria", width: 14 },
          { header: "Extra diurna ($)", key: "extra_diurna", width: 16 },
          { header: "Extra nocturna ($)", key: "extra_nocturna", width: 18 },
        ],
        rows,
        `horas-trabajadas-${nomYear}-${nomMonth}`,
        companyProfile
      );
    } finally {
      setNomLoading(null);
    }
  };

  const exportDominicalFestivo = async () => {
    setNomLoading("dominical");
    try {
      const lines = (await fetchNomLines()).filter((l) => activeEmployeesMap.has(l.employee_id));
      const rows = lines.map((l) => ({
        empleado: activeEmployeesMap.get(l.employee_id)?.full_name ?? "—",
        dominical_festivo_horas: l.dominical_festivo_hours,
        dominical_festivo: l.dominical_festivo_pay,
        extra_dominical_diurna_horas: l.extra_dominical_diurna_hours,
        extra_dominical_diurna: l.extra_dominical_diurna_pay,
        extra_dominical_nocturna_horas: l.extra_dominical_nocturna_hours,
        extra_dominical_nocturna: l.extra_dominical_nocturna_pay,
      }));
      await exportToExcel(
        "Dominicales y festivos",
        [
          { header: "Empleado", key: "empleado", width: 28 },
          { header: "Dominical/festivo (h)", key: "dominical_festivo_horas", width: 20 },
          { header: "Dominical/festivo ($)", key: "dominical_festivo", width: 20 },
          { header: "Extra dominical diurna (h)", key: "extra_dominical_diurna_horas", width: 24 },
          { header: "Extra dominical diurna ($)", key: "extra_dominical_diurna", width: 24 },
          { header: "Extra dominical nocturna (h)", key: "extra_dominical_nocturna_horas", width: 26 },
          { header: "Extra dominical nocturna ($)", key: "extra_dominical_nocturna", width: 26 },
        ],
        rows,
        `dominicales-festivos-${nomYear}-${nomMonth}`,
        companyProfile
      );
    } finally {
      setNomLoading(null);
    }
  };

  const handlePrintPayrollSummary = async (preview = false) => {
    setNomLoading("summary");
    try {
      const lines = (await fetchNomLines()).filter((l) => activeEmployeesMap.has(l.employee_id));
      if (lines.length === 0) {
        toast.error("No hay liquidación para ese mes");
        return;
      }
      await runPdfAction(() => generatePayrollRunSummaryPdf({
        lines,
        employees: activeEmployees,
        year: nomYear,
        month: nomMonth,
        company: companyProfile,
        periodLabel: "Mes completo (consolidado)",
      }), preview);
    } finally {
      setNomLoading(null);
    }
  };

  const handlePrintAllPayslipsReport = async () => {
    setNomLoading("payslips");
    try {
      const lines = (await fetchNomLines()).filter((l) => activeEmployeesMap.has(l.employee_id));
      if (lines.length === 0) {
        toast.error("No hay liquidación para ese mes");
        return;
      }
      const { data: wageRows } = await supabase
        .from("wage_rate_parameters")
        .select("code, value")
        .eq("vigencia_year", nomYear);
      const wageParams: Record<string, number> = {};
      for (const w of wageRows ?? []) wageParams[w.code] = Number(w.value);
      await runPdfAction(() => generateAllPayslipsPdf({
        lines,
        employees: activeEmployees,
        year: nomYear,
        month: nomMonth,
        company: companyProfile,
        wageParams,
        periodLabel: "Mes completo (consolidado)",
      }), false);
    } finally {
      setNomLoading(null);
    }
  };

  const exportWorkPlansByClient = async (preview = false) => {
    setNomLoading("workplans");
    try {
      const [plansRes, planActsRes, activitiesRes, clientsRes, employeesRes] = await Promise.all([
        supabase.from("work_plans").select("id, employee_id, client_id, recommendations"),
        supabase.from("work_plan_activities").select("work_plan_id, activity_id, days_of_week, start_time, end_time"),
        supabase.from("activities").select("id, name"),
        supabase.from("clients").select("id, name").eq("is_special", isSpecial),
        supabase.from("employees").select("id, full_name").eq("is_special", isSpecial).eq("status", "activo"),
      ]);
      if (plansRes.data && plansRes.data.length > 0) {
        const activityNames: Record<string, string> = {};
        for (const a of activitiesRes.data ?? []) activityNames[a.id] = a.name;
        const employeeNames: Record<string, string> = {};
        for (const e of employeesRes.data ?? []) employeeNames[e.id] = e.full_name;
        const clientNames: Record<string, string> = {};
        for (const c of clientsRes.data ?? []) clientNames[c.id] = c.name;
        await runPdfAction(() => generateWorkPlansByClientPdf({
          workPlans: plansRes.data,
          workPlanActivities: planActsRes.data ?? [],
          activityNames,
          employeeNames,
          clientNames,
          company: companyProfile,
        }), preview);
      } else {
        toast.error("No hay planes de trabajo registrados");
      }
    } catch (err) {
      toast.error("No se pudo generar el reporte", { description: err instanceof Error ? err.message : undefined });
    } finally {
      setNomLoading(null);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Reportes</h1>
        <p className="text-sm text-muted-foreground">
          Indicadores operativos y reportes exportables, agrupados por módulo y tipo de archivo.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Resumen de plantilla</CardTitle>
          <CardDescription>Empleados registrados en el sistema</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Total empleados</p>
              <p className="font-display text-2xl font-semibold">{employees.length}</p>
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Activos</p>
              <p className="font-display text-2xl font-semibold">
                {employees.filter((e) => e.status === "activo").length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Inactivos</p>
              <p className="font-display text-2xl font-semibold">
                {employees.filter((e) => e.status === "inactivo").length}
              </p>
            </div>
            <div className="rounded-lg border border-border p-4">
              <p className="text-xs text-muted-foreground">Clientes activos</p>
              <p className="font-display text-2xl font-semibold">
                {clients.filter((c) => c.status === "activo").length}
              </p>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <Tabs defaultValue="personal">
            <TabsList className="flex-wrap">
              <TabsTrigger value="personal">Personal</TabsTrigger>
              <TabsTrigger value="negocios">Negocios</TabsTrigger>
              <TabsTrigger value="nomina">Nómina</TabsTrigger>
              <TabsTrigger value="incidencias">Incidencias</TabsTrigger>
            </TabsList>

            {/* ============ PERSONAL: Empleados, Novedades, Permisos, Memorandos, Dotación ============ */}
            <TabsContent value="personal" className="space-y-6 pt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Vencimientos de dotación</CardTitle>
                  <CardDescription>Estado de las entregas de dotación pendientes</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <button
                      type="button"
                      onClick={() => setDeliveryFilter(deliveryFilter === "overdue" ? "all" : "overdue")}
                      className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors ${
                        deliveryFilter === "overdue"
                          ? "border-destructive bg-destructive/10"
                          : "border-destructive/30 bg-destructive/5 hover:bg-destructive/10"
                      }`}
                    >
                      <AlertTriangle className="h-8 w-8 text-destructive" />
                      <div>
                        <p className="text-xs text-muted-foreground">Vencidas</p>
                        <p className="font-display text-2xl font-semibold text-destructive">{deliveryDueStats.overdue}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryFilter(deliveryFilter === "dueSoon" ? "all" : "dueSoon")}
                      className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors ${
                        deliveryFilter === "dueSoon"
                          ? "border-warning bg-warning/10"
                          : "border-warning/30 bg-warning/5 hover:bg-warning/10"
                      }`}
                    >
                      <Clock className="h-8 w-8 text-warning" />
                      <div>
                        <p className="text-xs text-muted-foreground">Por vencer (15 días)</p>
                        <p className="font-display text-2xl font-semibold text-warning">{deliveryDueStats.dueSoon}</p>
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryFilter(deliveryFilter === "onTrack" ? "all" : "onTrack")}
                      className={`flex items-center gap-3 rounded-lg border p-4 text-left transition-colors ${
                        deliveryFilter === "onTrack"
                          ? "border-success bg-success/10"
                          : "border-success/30 bg-success/5 hover:bg-success/10"
                      }`}
                    >
                      <CheckCircle2 className="h-8 w-8 text-success" />
                      <div>
                        <p className="text-xs text-muted-foreground">Al día</p>
                        <p className="font-display text-2xl font-semibold text-success">{deliveryDueStats.onTrack}</p>
                      </div>
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm text-muted-foreground">
                      {deliveryFilter === "all"
                        ? `Entregas pendientes: ${filteredDeliveries.length}`
                        : deliveryFilter === "overdue"
                        ? `Vencidas: ${filteredDeliveries.length}`
                        : deliveryFilter === "dueSoon"
                        ? `Por vencer: ${filteredDeliveries.length}`
                        : `Al día: ${filteredDeliveries.length}`}
                    </p>
                    <div className="flex items-center gap-2">
                      {deliveryFilter !== "all" && (
                        <Button size="sm" variant="ghost" onClick={() => setDeliveryFilter("all")}>
                          Quitar filtro
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={exportPendingDeliveries}
                        disabled={filteredDeliveries.length === 0}
                      >
                        <Download className="h-3.5 w-3.5" />
                        Descargar Excel
                      </Button>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Novedades aprobadas por tipo</CardTitle>
                  <CardDescription>Total de {events.length} novedades aprobadas históricamente</CardDescription>
                </CardHeader>
                <CardContent>
                  {byType.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">Aún no hay novedades aprobadas.</p>
                  ) : (
                    <ChartContainer
                      config={{ count: { label: "Novedades", color: "hsl(var(--primary))" } }}
                      className="h-72 w-full"
                    >
                      <BarChart data={byType} layout="vertical" margin={{ left: 16 }}>
                        <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                        <XAxis type="number" allowDecimals={false} />
                        <YAxis type="category" dataKey="type" width={140} tick={{ fontSize: 12 }} />
                        <Tooltip content={<ChartTooltipContent />} />
                        <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                      </BarChart>
                    </ChartContainer>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Permisos</CardTitle>
                  <CardDescription>Estado de las solicitudes de permiso y distribución por cargo</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                    <div className="flex items-center gap-3 rounded-lg border border-warning/30 bg-warning/5 p-4">
                      <Clock className="h-8 w-8 text-warning" />
                      <div>
                        <p className="text-xs text-muted-foreground">Pendientes</p>
                        <p className="font-display text-2xl font-semibold text-warning">{permissionStats.pendiente}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-success/30 bg-success/5 p-4">
                      <CheckCircle2 className="h-8 w-8 text-success" />
                      <div>
                        <p className="text-xs text-muted-foreground">Aprobados</p>
                        <p className="font-display text-2xl font-semibold text-success">{permissionStats.aprobado}</p>
                      </div>
                    </div>
                    <div className="flex items-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-4">
                      <AlertTriangle className="h-8 w-8 text-destructive" />
                      <div>
                        <p className="text-xs text-muted-foreground">Rechazados</p>
                        <p className="font-display text-2xl font-semibold text-destructive">{permissionStats.rechazado}</p>
                      </div>
                    </div>
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium text-foreground">Permisos por cargo</p>
                    {permissionsByJobPosition.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">No hay solicitudes de permiso registradas.</p>
                    ) : (
                      <ChartContainer
                        config={{ count: { label: "Permisos", color: "hsl(var(--primary))" } }}
                        className="h-72 w-full"
                      >
                        <BarChart data={permissionsByJobPosition} layout="vertical" margin={{ left: 16 }}>
                          <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                          <XAxis type="number" allowDecimals={false} />
                          <YAxis type="category" dataKey="jobPosition" width={140} tick={{ fontSize: 12 }} />
                          <Tooltip content={<ChartTooltipContent />} />
                          <Bar dataKey="count" fill="var(--color-count)" radius={4} />
                        </BarChart>
                      </ChartContainer>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Reportes en Excel</CardTitle>
                  <CardDescription>Empleados, novedades, dotación y permisos</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Button variant="outline" className="justify-start" onClick={() => exportEmployeesList("activo")}>
                      <Download className="h-4 w-4" />
                      Empleados activos (Base de Personal)
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={() => exportEmployeesList("inactivo")}>
                      <Download className="h-4 w-4" />
                      Informe de inactivos (retirados)
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={() => exportEmployeesList("all")}>
                      <Download className="h-4 w-4" />
                      Todos los empleados
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportPayrollByEmployee}>
                      <Download className="h-4 w-4" />
                      Novedades por empleado
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportPayrollByType}>
                      <Download className="h-4 w-4" />
                      Novedades por tipo
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportPendingDeliveries}>
                      <Download className="h-4 w-4" />
                      {deliveryFilter === "all" ? "Dotación pendiente" : `Dotación: ${deliveryFilter === "overdue" ? "vencidas" : deliveryFilter === "dueSoon" ? "por vencer" : "al día"}`}
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportPermissionRequests}>
                      <Download className="h-4 w-4" />
                      Permisos por cargo, fecha y empleado
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Reportes en PDF</CardTitle>
                  <CardDescription>Impresión masiva matricial, agrupada por empleado</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        className="justify-start flex-1"
                        onClick={() => handlePrintAllPayroll()}
                        disabled={generatingPdf === "payroll"}
                      >
                        {generatingPdf === "payroll" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileDown className="h-4 w-4" />
                        )}
                        Todas las novedades
                      </Button>
                      <PdfVerButton
                        onClick={() => handlePrintAllPayroll(true)}
                        disabled={generatingPdf === "payroll"}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        className="justify-start flex-1"
                        onClick={() => handlePrintAllDeliveries()}
                        disabled={generatingPdf === "deliveries"}
                      >
                        {generatingPdf === "deliveries" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileDown className="h-4 w-4" />
                        )}
                        Toda la dotación
                      </Button>
                      <PdfVerButton
                        onClick={() => handlePrintAllDeliveries(true)}
                        disabled={generatingPdf === "deliveries"}
                      />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        className="justify-start flex-1"
                        onClick={() => handlePrintQrCards()}
                        disabled={generatingPdf === "qrcards"}
                      >
                        {generatingPdf === "qrcards" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileDown className="h-4 w-4" />
                        )}
                        Carnés QR de empleados
                      </Button>
                      <PdfVerButton
                        onClick={() => handlePrintQrCards(true)}
                        disabled={generatingPdf === "qrcards"}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ============ NEGOCIOS: Clientes, Contratos, Cotizaciones, Fidelización ============ */}
            <TabsContent value="negocios" className="space-y-6 pt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Personal activo por cliente</CardTitle>
                  <CardDescription>Empleados con asignación vigente por cliente</CardDescription>
                </CardHeader>
                <CardContent>
                  {byClient.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">No hay asignaciones activas.</p>
                  ) : (
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Cliente</TableHead>
                          <TableHead className="text-right">Empleados asignados</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {byClient.map(({ client, count }) => (
                          <TableRow key={client.id}>
                            <TableCell className="font-medium">{client.name}</TableCell>
                            <TableCell className="text-right">{count}</TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Fidelización — percepción de clientes</CardTitle>
                  <CardDescription>Calificación promedio de las encuestas de percepción respondidas</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium text-foreground">Calificación promedio por pregunta</p>
                    {perceptionByQuestion.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">Aún no hay respuestas de encuestas.</p>
                    ) : (
                      <ChartContainer
                        config={{ promedio: { label: "Calificación promedio", color: "hsl(var(--primary))" } }}
                        className="h-72 w-full"
                      >
                        <BarChart data={perceptionByQuestion} layout="vertical" margin={{ left: 16 }}>
                          <CartesianGrid horizontal={false} stroke="hsl(var(--border))" />
                          <XAxis type="number" allowDecimals={false} />
                          <YAxis type="category" dataKey="question" width={160} tick={{ fontSize: 11 }} />
                          <Tooltip content={<ChartTooltipContent />} />
                          <Bar dataKey="promedio" fill="var(--color-promedio)" radius={4} />
                        </BarChart>
                      </ChartContainer>
                    )}
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium text-foreground">Calificación promedio por cliente</p>
                    {perceptionByClient.length === 0 ? (
                      <p className="py-8 text-center text-sm text-muted-foreground">Aún no hay respuestas de encuestas.</p>
                    ) : (
                      <Table>
                        <TableHeader>
                          <TableRow>
                            <TableHead>Cliente</TableHead>
                            <TableHead className="text-right">Calificación promedio</TableHead>
                          </TableRow>
                        </TableHeader>
                        <TableBody>
                          {perceptionByClient.map((row) => (
                            <TableRow key={row.client}>
                              <TableCell className="font-medium">{row.client}</TableCell>
                              <TableCell className="text-right">{row.promedio}</TableCell>
                            </TableRow>
                          ))}
                        </TableBody>
                      </Table>
                    )}
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Reportes en Excel</CardTitle>
                  <CardDescription>Contratos, fidelización y percepción de clientes</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Button variant="outline" className="justify-start" onClick={exportContractsByTypeAndCity}>
                      <Download className="h-4 w-4" />
                      Contratos por tipo y municipio
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportLoyaltyFollowUp}>
                      <Download className="h-4 w-4" />
                      Seguimiento cuidado al cliente
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportClientPerception}>
                      <Download className="h-4 w-4" />
                      Percepción de clientes
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Reportes en PDF</CardTitle>
                  <CardDescription>Impresión masiva matricial, agrupada por cliente</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        className="justify-start flex-1"
                        onClick={() => handlePrintAllContracts()}
                        disabled={generatingPdf === "contracts"}
                      >
                        {generatingPdf === "contracts" ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileDown className="h-4 w-4" />
                        )}
                        Todos los contratos
                      </Button>
                      <PdfVerButton
                        onClick={() => handlePrintAllContracts(true)}
                        disabled={generatingPdf === "contracts"}
                      />
                    </div>
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            {/* ============ NÓMINA: Turnos y liquidación ============ */}
            <TabsContent value="nomina" className="space-y-6 pt-4">
              <Card>
                <CardHeader>
                  <CardTitle className="text-base">Reportes de nómina</CardTitle>
                  <CardDescription>
                    Turnos y liquidación del mes seleccionado.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Mes</label>
                      <Select value={String(nomMonth)} onValueChange={(v) => setNomMonth(Number(v))}>
                        <SelectTrigger className="w-36"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
                            <SelectItem key={m} value={String(m)}>
                              {new Date(nomYear, m - 1, 1).toLocaleDateString("es-CO", { month: "long" })}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-xs text-muted-foreground">Año</label>
                      <Select value={String(nomYear)} onValueChange={(v) => setNomYear(Number(v))}>
                        <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          {Array.from({ length: 6 }, (_, i) => new Date().getFullYear() - 2 + i).map((y) => (
                            <SelectItem key={y} value={String(y)}>{y}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    <Button variant="outline" className="justify-start" onClick={exportMonthlyShiftReport} disabled={nomLoading === "shift"}>
                      {nomLoading === "shift" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      Programación mensual por empleado
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportHoursAndExtra} disabled={nomLoading === "hours"}>
                      {nomLoading === "hours" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      Horas trabajadas y extra
                    </Button>
                    <Button variant="outline" className="justify-start" onClick={exportDominicalFestivo} disabled={nomLoading === "dominical"}>
                      {nomLoading === "dominical" ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      Dominicales y festivos
                    </Button>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" className="justify-start flex-1" onClick={() => handlePrintPayrollSummary()} disabled={nomLoading === "summary"}>
                        {nomLoading === "summary" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                        Resumen de nómina
                      </Button>
                      <PdfVerButton onClick={() => handlePrintPayrollSummary(true)} disabled={nomLoading === "summary"} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" className="justify-start flex-1" onClick={() => handlePrintAllPayslipsReport()} disabled={nomLoading === "payslips"}>
                        {nomLoading === "payslips" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                        Desprendibles del mes
                      </Button>
                      <PdfVerButton onClick={() => handlePrintAllPayslipsReport(true)} disabled={nomLoading === "payslips"} />
                    </div>
                    <div className="flex items-center gap-2">
                      <Button variant="outline" className="justify-start flex-1" onClick={() => exportWorkPlansByClient()} disabled={nomLoading === "workplans"}>
                        {nomLoading === "workplans" ? <Loader2 className="h-4 w-4 animate-spin" /> : <FileDown className="h-4 w-4" />}
                        Plan de trabajo por cliente
                      </Button>
                      <PdfVerButton onClick={() => exportWorkPlansByClient(true)} disabled={nomLoading === "workplans"} />
                    </div>
                    <InactiveEmployeesReportButton
                      company={companyProfile}
                      scopeLabel="nomina"
                      className="justify-start"
                    />
                  </div>
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="incidencias" className="space-y-6 pt-4">
              <div className="flex justify-end">
                <InactiveEmployeesReportButton company={companyProfile} scopeLabel="incidencias" />
              </div>
              <IncidenceAnalytics />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default Reports;
