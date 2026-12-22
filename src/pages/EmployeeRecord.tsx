import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import QRCode from "qrcode";
import { supabase } from "@/integrations/supabase/client";
import { useSpecialMode } from "@/contexts/special-mode";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { EmployeeWeeklySchedule } from "@/components/employees/employee-weekly-schedule";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { EmployeeContractFormDialog } from "@/components/employees/employee-contract-form-dialog";
import { UploadContractDialog } from "@/components/employees/upload-contract-dialog";
import { AnnexFormDialog } from "@/components/contracts/annex-form-dialog";
import { EmployeeFormDialog } from "@/components/employees/employee-form-dialog";
import { ReingresoDialog } from "@/components/employees/reingreso-dialog";
import { EditDeliveryDialog } from "@/components/uniform/edit-delivery-dialog";
import { EmployeePresentationLetterDialog } from "@/components/employees/employee-presentation-letter-dialog";
import { DeviceRegistrationDialog } from "@/components/employees/device-registration-dialog";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { MemoCommitmentDialog } from "@/components/memos/memo-commitment-dialog";
import { DeleteWithPasswordDialog } from "@/components/shared/delete-with-password-dialog";
import {
  generateEmployeeFullRecordPdf,
  generateEmployeeRecordsBatchPdf,
  generateMemoCommitmentPdf,
  generatePayrollAccountLetterPdf,
  generateLaborCertificatePdf,
  generateResignationAcceptancePdf,
  generateEmployeeContractPdf,
  generateSeveranceWithdrawalAuthPdf,
  generateProbationTerminationPdf,
  generateContractExpirationTerminationPdf,
  generateCircularQrPdf,
  runPdfAction,
} from "@/lib/pdf";
import { copyToClipboard } from "@/lib/utils";
import {
  ArrowLeft,
  Loader2,
  Mail,
  Phone,
  IdCard,
  CalendarDays,
  Download,
  Plus,
  PenLine,
  CheckCircle2,
  Pencil,
  FileSignature,
  Upload,
  Trash2,
  FileText,
  Landmark,
  FileUser,
  Award,
  FileX,
  Image as ImageIcon,
  FileUp,
  Hourglass,
  Shirt,
  Link2,
  Eye,
  Smartphone,
  QrCode,
  ExternalLink,
  Copy,
  UserPlus,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { computeTenure, computeAge } from "@/lib/date-utils";
import {
  CAN_MANAGE_EMPLOYEE_CONTRACTS,
  CAN_MANAGE_EMPLOYEES,
  CAN_MANAGE_MEMOS,
  CONTRACT_STATUS_LABELS,
  DAYS_OF_WEEK,
  DELIVERY_STATUS_LABELS,
  INTERVIEW_STATUS_LABELS,
  MEMO_STATUS_LABELS,
  PAYROLL_STATUS_LABELS,
  PAYROLL_TYPE_LABELS,
  SPECIALTY_LABELS,
  type Area,
  type ArlProvider,
  type Assignment,
  type Client,
  type Employee,
   type EmployeeContract,
   type ContractAnnex,
  type EpsProvider,
  type Interview,
  type JobPosition,
  type Memo,
  type MemoCommitment,
  type PayrollEvent,
  type PensionFund,
  type Profile,
  type SeveranceFund,
   type EmployeeDocument,
   type EmployeeDocumentType,
   type SgsstEmployeeSurveySummary,
   type UniformDelivery,
   type UniformIssueType,
   type WellnessFund,
   type EmployeeUniformSize,
   type GarmentSize,
   type InventoryItemType,
   type ResignationAcceptance,
   EDUCATION_LEVEL_LABELS,
} from "@/lib/types";

const dayLabel = (value: string) => DAYS_OF_WEEK.find((d) => d.value === value)?.label ?? value;

const initialsOf = (name: string) =>
  name.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]?.toUpperCase()).join("");

/** Construye el resumen agrupado de las encuestas SGSST respondidas por el
 *  empleado (una entrada por encuesta, con cada pregunta y su respuesta). */
async function buildEmployeeSgsstSurveys(employeeId: string): Promise<SgsstEmployeeSurveySummary[]> {
  const { data: respondents } = await supabase
    .from("sgsst_survey_respondents")
    .select("id, survey_id, submitted_at")
    .eq("employee_id", employeeId)
    .eq("link_disabled", true);

  const answered = (respondents ?? []) as { id: string; survey_id: string; submitted_at: string | null }[];
  if (answered.length === 0) return [];

  const surveyIds = [...new Set(answered.map((r) => r.survey_id))];
  const respondentIds = answered.map((r) => r.id);

  const [surveysRes, answersRes, questionsRes] = await Promise.all([
    supabase.from("sgsst_surveys").select("id, title, audience").in("id", surveyIds),
    supabase
      .from("sgsst_survey_answers")
      .select("respondent_id, question_id, option_id, answer_text")
      .in("respondent_id", respondentIds),
    supabase
      .from("sgsst_survey_questions")
      .select("id, survey_id, question_text")
      .in("survey_id", surveyIds)
      .order("sort_order"),
  ]);

  const questionIds = [...new Set((questionsRes.data ?? []).map((q) => q.id))];
  const optionsRes =
    questionIds.length > 0
      ? await supabase.from("sgsst_survey_options").select("id, option_label").in("id", questionIds)
      : { data: [] as { id: string; option_label: string }[] };
  const optionLabel = new Map((optionsRes.data ?? []).map((o) => [o.id, o.option_label]));

  const surveyById = new Map((surveysRes.data ?? []).map((s) => [s.id, s] as const));
  const questionsBySurvey = new Map<string, { id: string; question_text: string }[]>();
  for (const q of (questionsRes.data ?? []) as { id: string; survey_id: string; question_text: string }[]) {
    const arr = questionsBySurvey.get(q.survey_id) ?? [];
    arr.push({ id: q.id, question_text: q.question_text });
    questionsBySurvey.set(q.survey_id, arr);
  }

  const audienceLabel = (a?: string | null) =>
    a === "empleado" ? "Empleados" : a === "cliente" ? "Clientes" : "—";

  return answered.map((r) => {
    const survey = surveyById.get(r.survey_id);
    const questions = questionsBySurvey.get(r.survey_id) ?? [];
    const myAnswers = ((answersRes.data ?? []) as {
      respondent_id: string;
      question_id: string;
      option_id: string | null;
      answer_text: string | null;
    }[]).filter((a) => a.respondent_id === r.id);

    const answers = questions.map((q) => {
      const opts = myAnswers.filter((a) => a.question_id === q.id);
      const labels = opts
        .map((a) => (a.option_id ? optionLabel.get(a.option_id) ?? null : null))
        .filter((v): v is string => Boolean(v));
      const texts = opts.map((a) => a.answer_text).filter((v): v is string => Boolean(v && v.trim()));
      const response = [...labels, ...texts].join(", ");
      return { question: q.question_text, response: response || "Sin responder" };
    });

    return {
      title: survey?.title ?? "Encuesta",
      audienceLabel: audienceLabel(survey?.audience),
      submittedAt: r.submitted_at,
      answers,
    };
  });
}

const EmployeeRecord = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { profile } = useAuth();
  const { companyProfile } = useCompanyProfile();
  const isSpecial = useSpecialMode();
  const [loading, setLoading] = useState(true);
  const [employee, setEmployee] = useState<Employee | null>(null);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [clients, setClients] = useState<Client[]>([]);
  const [payrollEvents, setPayrollEvents] = useState<PayrollEvent[]>([]);
  const [deliveries, setDeliveries] = useState<UniformDelivery[]>([]);
  const [memos, setMemos] = useState<Memo[]>([]);
  const [commitments, setCommitments] = useState<MemoCommitment[]>([]);
  const [contracts, setContracts] = useState<EmployeeContract[]>([]);
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [jobPositions, setJobPositions] = useState<JobPosition[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [epsOptions, setEpsOptions] = useState<EpsProvider[]>([]);
  const [arlOptions, setArlOptions] = useState<ArlProvider[]>([]);
  const [pensionOptions, setPensionOptions] = useState<PensionFund[]>([]);
  const [severanceOptions, setSeveranceOptions] = useState<SeveranceFund[]>([]);
  const [wellnessOptions, setWellnessOptions] = useState<WellnessFund[]>([]);
  const [issueTypes, setIssueTypes] = useState<UniformIssueType[]>([]);
  const [contractFormOpen, setContractFormOpen] = useState(false);
  const [editingContract, setEditingContract] = useState<EmployeeContract | null>(null);
  const [annexes, setAnnexes] = useState<ContractAnnex[]>([]);
  const [annexFormOpen, setAnnexFormOpen] = useState(false);
  const [annexTargetContract, setAnnexTargetContract] = useState<EmployeeContract | null>(null);
  const [editingAnnex, setEditingAnnex] = useState<ContractAnnex | null>(null);
  const [editFormOpen, setEditFormOpen] = useState(false);
  const [commitmentTarget, setCommitmentTarget] = useState<Memo | null>(null);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [documentTypes, setDocumentTypes] = useState<EmployeeDocumentType[]>([]);
  const [documents, setDocuments] = useState<EmployeeDocument[]>([]);
  // Tallas de dotación del empleado + catálogos maestros.
  const [uniformSizes, setUniformSizes] = useState<EmployeeUniformSize[]>([]);
  const [inventoryItemTypes, setInventoryItemTypes] = useState<InventoryItemType[]>([]);
  const [garmentSizes, setGarmentSizes] = useState<GarmentSize[]>([]);
  // Documentos de aceptación de renuncia (con firma remota).
  const [resignations, setResignations] = useState<ResignationAcceptance[]>([]);
  const [docTypeId, setDocTypeId] = useState("");
  const [docName, setDocName] = useState("");
  const [docFile, setDocFile] = useState<File | null>(null);
  const [uploadingDoc, setUploadingDoc] = useState(false);
  const [generatingLetter, setGeneratingLetter] = useState(false);
  const [presentationLetterOpen, setPresentationLetterOpen] = useState(false);
  // Diálogo de borrado con clave para documentos de renuncia.
  const [deleteResignation, setDeleteResignation] = useState<ResignationAcceptance | null>(null);

  // Estado para las plantillas de Certificado Laboral y Aceptación de Renuncia.
  const [generatingCertificate, setGeneratingCertificate] = useState(false);
  const [generatingSeverance, setGeneratingSeverance] = useState(false);
  const [generatingProbation, setGeneratingProbation] = useState(false);
  const [generatingExpiration, setGeneratingExpiration] = useState(false);
  const [generatingResignation, setGeneratingResignation] = useState(false);
  const [generatingLink, setGeneratingLink] = useState(false);
  const [resignationDate, setResignationDate] = useState("");
  const [resignationTerminationDate, setResignationTerminationDate] = useState("");
  // Estado para la descarga del PDF de contrato desde la hoja de vida.
  const [downloadingContractId, setDownloadingContractId] = useState<string | null>(null);
  // Estado para el diálogo de subir contrato físico digitalizado en PDF.
  const [uploadContractOpen, setUploadContractOpen] = useState(false);

  const canManageContracts = (!!profile?.access_profile) || (profile ? CAN_MANAGE_EMPLOYEE_CONTRACTS.includes(profile.role) : false);
  const canEditEmployee = (!!profile?.access_profile) || (profile ? CAN_MANAGE_EMPLOYEES.includes(profile.role) : false);
  const canRegisterDevice = !!profile && ["admin", "coordinador_rrhh", "supervisor"].includes(profile.role);
  const [deviceRegOpen, setDeviceRegOpen] = useState(false);
  // Periodos de empleo (ingreso inicial y reingresos) para cartas y hoja de vida por periodo.
  const [tenures, setTenures] = useState<{
    id: string; employee_id: string; company_id: string | null;
    hire_date: string; termination_date: string | null;
    termination_reason: string | null; termination_reason_other: string | null;
    status: string; is_reingreso: boolean; previous_tenure_id: string | null;
    job_position_id: string | null; base_salary: number | null;
    contract_type_id: string | null; area_id: string | null; service_type_id: string | null;
    created_at: string; updated_at: string;
  }[]>([]);
  const [reingresoOpen, setReingresoOpen] = useState(false);
  const [editDeliveryTarget, setEditDeliveryTarget] = useState<UniformDelivery | null>(null);
  const [certificateTenureId, setCertificateTenureId] = useState<string>("");
  const [recordScope, setRecordScope] = useState<string>("complete");
  const [empPortalOpen, setEmpPortalOpen] = useState(false);
  const [empPortalUrl, setEmpPortalUrl] = useState<string | null>(null);
  const [empPortalQr, setEmpPortalQr] = useState<string | null>(null);
  const [empPortalBusy, setEmpPortalBusy] = useState(false);

  const handleEmpPortal = async () => {
    if (!employee) return;
    setEmpPortalBusy(true);
    try {
      // Reutilizar el token existente si ya hay uno; solo generar uno nuevo si
      // no existe. Así el enlace es único y permanente por empleado.
      let t = employee.portal_token;
      if (!t) {
        t = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
        const { error } = await supabase.from("employees").update({ portal_token: t, portal_token_generated_at: new Date().toISOString() }).eq("id", employee.id);
        if (error) throw error;
      }
      const url = `${window.location.origin}/empleado/${t}`;
      setEmpPortalUrl(url);
      const dataUrl = await QRCode.toDataURL(url, { width: 480, margin: 1 });
      setEmpPortalQr(dataUrl);
      setEmpPortalOpen(true);
      toast.success("QR del empleado generado");
    } catch (e) {
      toast.error("No se pudo generar el QR", { description: e instanceof Error ? e.message : String(e) });
    } finally { setEmpPortalBusy(false); }
  };

  // Genera la Circular QR: documento de bienvenida con el QR único del empleado.
  const handleCircularQr = async (preview: boolean) => {
    if (!employee) return;
    setEmpPortalBusy(true);
    try {
      let t = employee.portal_token;
      if (!t) {
        t = crypto.randomUUID().replace(/-/g, "") + crypto.randomUUID().replace(/-/g, "");
        const { error } = await supabase.from("employees").update({ portal_token: t, portal_token_generated_at: new Date().toISOString() }).eq("id", employee.id);
        if (error) throw error;
      }
      const url = `${window.location.origin}/empleado/${t}`;
      await runPdfAction(() => generateCircularQrPdf({
        company: companyProfile,
        employeeName: employee.full_name,
        portalUrl: url,
      }), preview);
    } catch (e) {
      toast.error("No se pudo generar la circular QR", { description: e instanceof Error ? e.message : String(e) });
    } finally { setEmpPortalBusy(false); }
  };

  const canManageMemos = (!!profile?.access_profile) || (profile ? CAN_MANAGE_MEMOS.includes(profile.role) : false);

  const clientsMap = useMemo(() => new Map(clients.map((c) => [c.id, c])), [clients]);
  const epsMap = useMemo(() => new Map(epsOptions.map((o) => [o.id, o.name])), [epsOptions]);
  const arlMap = useMemo(() => new Map(arlOptions.map((o) => [o.id, o.name])), [arlOptions]);
  const pensionMap = useMemo(() => new Map(pensionOptions.map((o) => [o.id, o.name])), [pensionOptions]);
  const severanceMap = useMemo(() => new Map(severanceOptions.map((o) => [o.id, o.name])), [severanceOptions]);
  const wellnessMap = useMemo(() => new Map(wellnessOptions.map((o) => [o.id, o.name])), [wellnessOptions]);
  const profilesMap = useMemo(() => new Map(profiles.map((p) => [p.id, p.full_name])), [profiles]);
  const jobPositionsMap = useMemo(() => new Map(jobPositions.map((p) => [p.id, p.name])), [jobPositions]);
  const areasMap = useMemo(() => new Map(areas.map((a) => [a.id, a.name])), [areas]);
  const issueTypesMap = useMemo(() => new Map(issueTypes.map((t) => [t.id, t.name])), [issueTypes]);
  const documentTypesMap = useMemo(() => new Map(documentTypes.map((t) => [t.id, t.name])), [documentTypes]);
  const commitmentsByMemo = useMemo(() => new Map(commitments.map((c) => [c.memo_id, c])), [commitments]);
  const inventoryTypesMap = useMemo(() => new Map(inventoryItemTypes.map((t) => [t.id, t.name])), [inventoryItemTypes]);
  const garmentSizesMap = useMemo(() => new Map(garmentSizes.map((s) => [s.id, s.name])), [garmentSizes]);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const [
      empRes,
      assignmentsRes,
      clientsRes,
      payrollRes,
      deliveriesRes,
      memosRes,
      commitmentsRes,
      contractsRes,
      interviewsRes,
      profilesRes,
      jobPositionsRes,
      areasRes,
      epsRes,
      arlRes,
      pensionRes,
      severanceRes,
      wellnessRes,
      issueTypesRes,
      docTypesRes,
      documentsRes,
      uniformSizesRes,
      invTypesRes,
      garmentSizesRes,
      resignationsRes,
      tenuresRes,
    ] = await Promise.all([
      supabase.from("employees").select("*").eq("id", id).maybeSingle(),
      supabase.from("assignments").select("*").eq("employee_id", id).order("start_date", { ascending: false }),
      supabase.from("clients").select("*").eq("is_special", isSpecial),
      supabase.from("payroll_events").select("*").eq("employee_id", id).order("start_date", { ascending: false }),
      supabase.from("uniform_deliveries").select("*").eq("employee_id", id).order("scheduled_date", { ascending: false }),
      supabase.from("memos").select("*").eq("employee_id", id).order("issued_at", { ascending: false }),
      supabase.from("memo_commitments").select("*").eq("employee_id", id),
      supabase.from("employee_contracts").select("*").eq("employee_id", id).order("start_date", { ascending: false }),
      supabase.from("interviews").select("*").eq("employee_id", id).order("interview_date", { ascending: false }),
      supabase.from("profiles").select("*"),
      supabase.from("job_positions").select("*"),
      supabase.from("areas").select("*"),
      supabase.from("eps_providers").select("*"),
      supabase.from("arl_providers").select("*"),
      supabase.from("pension_funds").select("*"),
      supabase.from("severance_funds").select("*"),
      supabase.from("wellness_funds").select("*"),
      supabase.from("uniform_issue_types").select("*"),
      supabase.from("employee_document_types").select("*").eq("status", "activo").order("name"),
      supabase.from("employee_documents").select("*").eq("employee_id", id).order("uploaded_at", { ascending: false }),
      supabase.from("employee_uniform_sizes").select("*").eq("employee_id", id),
      supabase.from("inventory_item_types").select("id, name").eq("status", "activo").order("name"),
      supabase.from("garment_sizes").select("id, name").eq("status", "activo").order("name"),
      supabase.from("resignation_acceptances").select("*").eq("employee_id", id).order("created_at", { ascending: false }),
      supabase.from("employee_tenures").select("*").eq("employee_id", id).order("hire_date", { ascending: true }),
    ]);
    if (empRes.error || !empRes.data) {
      toast.error("No se pudo cargar el empleado", { description: empRes.error?.message });
    } else {
      setEmployee(empRes.data);
    }
    setAssignments(assignmentsRes.data ?? []);
    setClients(clientsRes.data ?? []);
    setPayrollEvents(payrollRes.data ?? []);
    setDeliveries(deliveriesRes.data ?? []);
    setMemos(memosRes.data ?? []);
    setCommitments(commitmentsRes.data ?? []);
    setContracts(contractsRes.data ?? []);
    // Cargar anexos de los contratos del empleado
    const empContractIds = (contractsRes.data ?? []).map((c) => c.id);
    if (empContractIds.length > 0) {
      const { data: annexData } = await supabase
        .from("contract_annexes")
        .select("*")
        .in("employee_contract_id", empContractIds)
        .order("annex_date", { ascending: false });
      setAnnexes((annexData as ContractAnnex[] | null) ?? []);
    } else {
      setAnnexes([]);
    }
    setInterviews(interviewsRes.data ?? []);
    setProfiles(profilesRes.data ?? []);
    setJobPositions(jobPositionsRes.data ?? []);
    setAreas(areasRes.data ?? []);
    setEpsOptions(epsRes.data ?? []);
    setArlOptions(arlRes.data ?? []);
    setPensionOptions(pensionRes.data ?? []);
    setSeveranceOptions(severanceRes.data ?? []);
    setWellnessOptions(wellnessRes.data ?? []);
    setIssueTypes(issueTypesRes.data ?? []);
    setDocumentTypes(docTypesRes.data ?? []);
    setDocuments(documentsRes.data ?? []);
    setUniformSizes((uniformSizesRes.data ?? []) as EmployeeUniformSize[]);
    setInventoryItemTypes((invTypesRes.data ?? []) as InventoryItemType[]);
    setGarmentSizes((garmentSizesRes.data ?? []) as GarmentSize[]);
    setResignations((resignationsRes.data ?? []) as ResignationAcceptance[]);
    setTenures((tenuresRes.data ?? []) as typeof tenures);
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const handleDownloadRecord = async (preview = false, scope: string = recordScope) => {
    if (!employee) return;
    setGeneratingPdf(true);
    try {
      const sgsstSurveys = await buildEmployeeSgsstSurveys(employee.id);
      const baseInput = {
        employee,
        assignments,
        payrollEvents,
        deliveries,
        memos,
        contracts,
        interviews,
        clientsMap,
        epsMap,
        arlMap,
        pensionMap,
        severanceMap,
        wellnessMap,
        approvedByMap: profilesMap,
        jobPositionsMap,
        commitmentsByMemo,
        documents: documents.map((d) => ({
          name: d.name,
          typeName: documentTypesMap.get(d.document_type_id ?? "") ?? null,
          uploadedAt: d.uploaded_at,
        })),
        sgsstSurveys,
        uniformSizes,
        inventoryTypesMap,
        garmentSizesMap,
        company: companyProfile,
      };

      // Filtra el historial al rango de un periodo de empleo (sin mezclar periodos).
      const scopedInputFor = (t: typeof tenures[number]) => {
        const start = t.hire_date;
        const end = t.termination_date ?? new Date().toISOString().slice(0, 10);
        const inRange = (d?: string | null) => !!d && d >= start && d <= end;
        return {
          ...baseInput,
          employee: {
            ...employee,
            hire_date: t.hire_date,
            termination_date: t.termination_date,
            status: (t.status === "activo" ? "activo" : "inactivo") as typeof employee.status,
            job_position_id: t.job_position_id ?? employee.job_position_id,
            base_salary: t.base_salary ?? employee.base_salary,
          },
          contracts: contracts.filter((c) => (c.tenure_id ? c.tenure_id === t.id : inRange(c.start_date))),
          assignments: assignments.filter((a) => inRange(a.start_date)),
          payrollEvents: payrollEvents.filter((p) => inRange(p.start_date)),
          deliveries: deliveries.filter((d) => inRange(d.scheduled_date)),
          memos: memos.filter((m) => inRange(m.issued_at)),
          interviews: interviews.filter((i) => inRange(i.interview_date)),
        };
      };

      if (scope !== "complete" && scope) {
        const t = tenures.find((x) => x.id === scope);
        if (t) {
          await runPdfAction(() => generateEmployeeFullRecordPdf(scopedInputFor(t)), preview);
          return;
        }
      }
      if (scope === "complete" && tenures.length > 1) {
        // Hoja completa: una sección por cada periodo, sin mezclar la información.
        await runPdfAction(async () => generateEmployeeRecordsBatchPdf(tenures.map((t) => scopedInputFor(t))), preview);
        return;
      }
      await runPdfAction(() => generateEmployeeFullRecordPdf(baseInput), preview);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleDownloadCommitment = async (m: Memo, commitment: MemoCommitment, preview = false) => {
    if (!employee) return;
    setGeneratingPdf(true);
    try {
      await runPdfAction(() => generateMemoCommitmentPdf(
        commitment,
        m,
        employee,
        companyProfile,
        commitment.issuer_job_position_id
          ? jobPositionsMap.get(commitment.issuer_job_position_id) ?? null
          : null,
        employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? null : null
      ), preview);
    } catch (err) {
      toast.error("No se pudo generar el PDF del acta de compromiso", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingPdf(false);
    }
  };

  const handleUploadDocument = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!employee) return;
    if (!docFile) {
      toast.error("Selecciona un archivo");
      return;
    }
    setUploadingDoc(true);
    const ext = (docFile.name.split(".").pop() || "bin").toLowerCase().replace(/[^a-z0-9]/g, "");
    const path = `doc-${employee.id}-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext || "bin"}`;
    const { error: upErr } = await supabase.storage
      .from("employee-documents")
      .upload(path, docFile, { upsert: true });
    if (upErr) {
      setUploadingDoc(false);
      toast.error("No se pudo subir el documento", { description: upErr.message });
      return;
    }
    const fileUrl = supabase.storage.from("employee-documents").getPublicUrl(path).data.publicUrl;
    const { error } = await supabase.from("employee_documents").insert({
      employee_id: employee.id,
      document_type_id: docTypeId || null,
      name: docName || docFile.name,
      file_url: fileUrl,
      content_type: docFile.type || null,
      uploaded_by: profile?.id ?? null,
    });
    setUploadingDoc(false);
    if (error) {
      toast.error("No se pudo registrar el documento", { description: error.message });
      return;
    }
    toast.success("Documento cargado");
    setDocTypeId("");
    setDocName("");
    setDocFile(null);
    load();
  };

  const handleDeleteDocument = async (d: EmployeeDocument) => {
    const { error } = await supabase.from("employee_documents").delete().eq("id", d.id);
    if (error) {
      toast.error("No se pudo eliminar", { description: error.message });
      return;
    }
    toast.success("Documento eliminado");
    load();
  };

  // Borra una aceptación de renuncia (tras validar la clave en el diálogo).
  const handleDeleteResignation = async (): Promise<boolean> => {
    if (!deleteResignation) return false;
    const { error } = await supabase
      .from("resignation_acceptances")
      .delete()
      .eq("id", deleteResignation.id);
    if (error) {
      toast.error("No se pudo eliminar el documento", { description: error.message });
      return false;
    }
    return true;
  };

  const handleGeneratePayrollLetter = async (preview = false) => {
    if (!employee) return;
    setGeneratingLetter(true);
    try {
      // Find the payroll account.
      const { data: accountsRes } = await supabase
        .from("company_bank_accounts")
        .select("*")
        .eq("is_payroll_account", true)
        .maybeSingle();
      const payrollAccount = accountsRes as { bank_name: string; account_number: string; account_type: string; payroll_account_number: string | null } | null;
      if (!payrollAccount) {
        toast.error("No hay cuenta matriz de nómina configurada", {
          description: "Configura una cuenta con la bandera 'Cuenta matriz de nómina' en Tablas maestras › Mi empresa.",
        });
        setGeneratingLetter(false);
        return;
      }

      // Get contract type name (latest contract of the employee).
      let contractTypeName: string | null = null;
      const { data: empContractRes } = await supabase
        .from("employee_contracts")
        .select("contract_type_id")
        .eq("employee_id", employee.id)
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (empContractRes?.contract_type_id) {
        const { data: ctRes } = await supabase
          .from("contract_types")
          .select("name")
          .eq("id", empContractRes.contract_type_id)
          .maybeSingle();
        contractTypeName = ctRes?.name ?? null;
      }

      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;

      // Generate the PDF.
      await runPdfAction(() => generatePayrollAccountLetterPdf({
        employee,
        contractType: contractTypeName,
        jobPositionName,
        bankName: payrollAccount.bank_name,
        accountNumber: payrollAccount.account_number,
        payrollAccountNumber: payrollAccount.payroll_account_number,
        accountType: payrollAccount.account_type,
        company: companyProfile,
      }), preview);

      if (!preview) {
        // Register the document in the employee's hoja de vida.
        const docType = documentTypes.find((t) => t.name.toLowerCase().includes("apertura") || t.name.toLowerCase().includes("nómina") || t.name.toLowerCase().includes("nomina"));
        await supabase.from("employee_documents").insert({
          employee_id: employee.id,
          document_type_id: docType?.id ?? null,
          name: "Carta de apertura de cuenta de nómina",
          file_url: "carta-apertura-nomina-generada",
          content_type: "application/pdf",
          uploaded_by: profile?.id ?? null,
        });

        toast.success("Carta de apertura de nómina generada");
        load();
      }
    } catch (err) {
      toast.error("No se pudo generar la carta", { description: String(err) });
    } finally {
      setGeneratingLetter(false);
    }
  };

  // Genera el "Certificado Laboral" usando los datos del empleado y de la empresa.
  const handleGenerateLaborCertificate = async (preview = false) => {
    if (!employee) return;
    setGeneratingCertificate(true);
    try {
      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;
      const selectedTenure = tenures.find((t) => t.id === certificateTenureId) ?? null;
      const period = selectedTenure
        ? {
            hireDate: selectedTenure.hire_date,
            terminationDate: selectedTenure.termination_date,
            active: selectedTenure.status === "activo",
            jobPositionName: selectedTenure.job_position_id
              ? jobPositionsMap.get(selectedTenure.job_position_id) ?? null
              : jobPositionName,
          }
        : undefined;
      await runPdfAction(() => generateLaborCertificatePdf({
        employee,
        jobPositionName,
        period,
        company: companyProfile,
      }), preview);
      toast.success("Certificado laboral generado");
    } catch (err) {
      toast.error("No se pudo generar el certificado laboral", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingCertificate(false);
    }
  };

  // Genera la "Autorización de retiro de cesantías por terminación de contrato"
  // con los datos del empleado (cargo, fechas, fondo de cesantías, tipo de contrato).
  const handleGenerateSeveranceWithdrawal = async (preview = false) => {
    if (!employee) return;
    setGeneratingSeverance(true);
    try {
      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;
      const severanceFundName = employee.severance_fund_id
        ? severanceMap.get(employee.severance_fund_id) ?? null
        : null;
      // Determinar el tipo de contrato (último contrato del empleado).
      let contractTypeLabel: string | null = null;
      const { data: empContractRes } = await supabase
        .from("employee_contracts")
        .select("is_indefinite, contract_type_id")
        .eq("employee_id", employee.id)
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      if (empContractRes?.contract_type_id) {
        const { data: ctRes } = await supabase
          .from("contract_types")
          .select("name")
          .eq("id", empContractRes.contract_type_id)
          .maybeSingle();
        contractTypeLabel = ctRes?.name ?? (empContractRes.is_indefinite ? "indefinido" : "fijo");
      } else if (empContractRes) {
        contractTypeLabel = empContractRes.is_indefinite ? "indefinido" : "fijo";
      }

      await runPdfAction(() => generateSeveranceWithdrawalAuthPdf({
        employee,
        jobPositionName,
        severanceFundName,
        contractTypeLabel,
        company: companyProfile,
      }), preview);
      toast.success("Autorización de retiro de cesantías generada");
    } catch (err) {
      toast.error("No se pudo generar el documento", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingSeverance(false);
    }
  };

  // Genera la carta de "Terminación de contrato por periodo de prueba" con los
  // datos del empleado (cargo, ciudad, fechas, contrato).
  const handleGenerateProbationTermination = async (preview = false) => {
    if (!employee) return;
    setGeneratingProbation(true);
    try {
      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;
      // Ciudad de residencia del empleado.
      let cityName: string | null = null;
      if (employee.city_id) {
        const { data: cityRes } = await supabase
          .from("cities")
          .select("name")
          .eq("id", employee.city_id)
          .maybeSingle();
        cityName = cityRes?.name ?? null;
      }
      // Fecha de inicio del contrato (último contrato).
      let contractStartDate: string | null = null;
      const { data: empContractRes } = await supabase
        .from("employee_contracts")
        .select("start_date")
        .eq("employee_id", employee.id)
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      contractStartDate = empContractRes?.start_date ?? employee.hire_date ?? null;

      await runPdfAction(() => generateProbationTerminationPdf({
        employee,
        jobPositionName,
        cityName,
        contractStartDate,
        company: companyProfile,
      }), preview);
      toast.success("Carta de terminación por periodo de prueba generada");
    } catch (err) {
      toast.error("No se pudo generar el documento", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingProbation(false);
    }
  };

  // Genera la carta de "Terminación de contrato por vencimiento del término"
  // con los datos del empleado (cargo, ciudad, fechas de firma y fin del contrato).
  const handleGenerateExpirationTermination = async (preview = false) => {
    if (!employee) return;
    setGeneratingExpiration(true);
    try {
      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;
      let cityName: string | null = null;
      if (employee.city_id) {
        const { data: cityRes } = await supabase
          .from("cities")
          .select("name")
          .eq("id", employee.city_id)
          .maybeSingle();
        cityName = cityRes?.name ?? null;
      }
      // Fecha de firma y fecha de fin del contrato (último contrato a término fijo).
      let contractStartDate: string | null = null;
      let contractEndDate: string | null = null;
      const { data: empContractRes } = await supabase
        .from("employee_contracts")
        .select("start_date, end_date")
        .eq("employee_id", employee.id)
        .order("start_date", { ascending: false })
        .limit(1)
        .maybeSingle();
      contractStartDate = empContractRes?.start_date ?? employee.hire_date ?? null;
      contractEndDate = empContractRes?.end_date ?? employee.termination_date ?? null;

      await runPdfAction(() => generateContractExpirationTerminationPdf({
        employee,
        jobPositionName,
        cityName,
        contractStartDate,
        contractEndDate,
        company: companyProfile,
      }), preview);
      toast.success("Carta de terminación por vencimiento de término generada");
    } catch (err) {
      toast.error("No se pudo generar el documento", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingExpiration(false);
    }
  };

  // Descarga el PDF del contrato directamente desde la hoja de vida del
  // empleado, con toda la información: datos, condiciones, contenido,
  // firma del representante legal, firma y foto del trabajador.
  const handleDownloadContract = async (contract: EmployeeContract, preview = false) => {
    if (!employee) return;
    setDownloadingContractId(contract.id);
    try {
      await runPdfAction(() => generateEmployeeContractPdf(contract, employee, companyProfile), preview);
      toast.success("Contrato descargado");
    } catch (err) {
      toast.error("No se pudo generar el PDF del contrato", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setDownloadingContractId(null);
    }
  };

  // Genera un enlace público para que el empleado diligencie la aceptación de
  // renuncia remotamente (SÍ/NO, firma digital y foto con cámara). El enlace se
  // copia al portapapeles y el documento queda registrado para firma.
  const handleGenerateResignationLink = async () => {
    if (!employee) return;
    if (!resignationDate || !resignationTerminationDate) {
      toast.error("Ingresa la fecha de renuncia y la fecha de terminación de labores");
      return;
    }
    if (resignationTerminationDate < resignationDate) {
      toast.error("La fecha de terminación no puede ser anterior a la fecha de renuncia");
      return;
    }
    setGeneratingLink(true);
    try {
      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;
      const token = crypto.randomUUID();
      const { data, error } = await supabase
        .from("resignation_acceptances")
        .insert({
          employee_id: employee.id,
          resignation_date: resignationDate,
          termination_date: resignationTerminationDate,
          employee_name: employee.full_name,
          employee_document: employee.document_id,
          job_position_name: jobPositionName,
          public_token: token,
          status: "pendiente",
        })
        .select("id")
        .single();
      if (error || !data) {
        toast.error("No se pudo generar el enlace", { description: error?.message });
        return;
      }
      const url = `${window.location.origin}/#/firma-renuncia/${token}`;
      const ok = await copyToClipboard(url);
      toast.success(ok ? "Enlace copiado al portapapeles" : "Enlace generado", {
        description: url,
      });
      load();
    } finally {
      setGeneratingLink(false);
    }
  };

  // Descarga el formato de aceptación de renuncia EN LIMPIO (para imprimir),
  // dejando vacíos el nombre, la cédula y la decisión SÍ/NO.
  const handleDownloadBlankResignation = async (preview = false) => {
    if (!employee) return;
    setGeneratingResignation(true);
    try {
      const jobPositionName = employee.job_position_id
        ? jobPositionsMap.get(employee.job_position_id) ?? null
        : null;
      await runPdfAction(() => generateResignationAcceptancePdf({
        employee,
        jobPositionName,
        resignationDate: resignationDate || new Date().toISOString().slice(0, 10),
        terminationDate: resignationTerminationDate || new Date().toISOString().slice(0, 10),
        blankMode: true,
        company: companyProfile,
      }), preview);
      toast.success("Formato en limpio descargado");
    } catch (err) {
      toast.error("No se pudo generar el formato", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingResignation(false);
    }
  };

  // Descarga el documento firmado por el empleado (vía enlace remoto).
  const handleDownloadSignedResignation = async (r: ResignationAcceptance) => {
    if (!employee) return;
    setGeneratingResignation(true);
    try {
      await generateResignationAcceptancePdf({
        employee,
        jobPositionName: r.job_position_name,
        resignationDate: r.resignation_date,
        terminationDate: r.termination_date,
        employeeSignatureData: r.employee_signature_data,
        employeePhotoUrl: r.employee_photo_url,
        examDecision: r.exam_decision as "si" | "no" | null,
        company: companyProfile,
      });
      toast.success("Documento firmado descargado");
    } catch (err) {
      toast.error("No se pudo generar el documento", {
        description: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setGeneratingResignation(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">
        No se encontró el empleado solicitado.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/empleados")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a empleados
        </Button>
        <div className="flex items-center gap-2">
          {canEditEmployee && (
            <Button size="sm" variant="outline" onClick={() => setEditFormOpen(true)}>
              <Pencil className="h-4 w-4" />
              Editar datos
            </Button>
          )}
          {canEditEmployee && employee.status === "inactivo" && (
            <Button size="sm" onClick={() => setReingresoOpen(true)}>
              <UserPlus className="h-4 w-4" />
              Reingreso
            </Button>
          )}
        </div>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <Avatar className="h-16 w-16 border border-module-border">
              {employee.photo_url && <AvatarImage src={employee.photo_url} alt={employee.full_name} />}
              <AvatarFallback className="bg-module-soft text-module text-lg font-semibold">
                {initialsOf(employee.full_name)}
              </AvatarFallback>
            </Avatar>
            <div>
              <CardTitle className="font-display text-2xl">{employee.full_name}</CardTitle>
              <p className="text-sm text-muted-foreground">
                Hoja de vida — {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant={employee.status === "activo" ? "success" : "secondary"} className="w-fit">
              {employee.status === "activo" ? "Activo" : "Inactivo"}
            </Badge>
            {canRegisterDevice && (
              <Button size="sm" variant="outline" onClick={() => setDeviceRegOpen(true)}>
                <Smartphone className="h-4 w-4" />
                Registrar celular
              </Button>
            )}
            {canRegisterDevice && (
              <Button size="sm" variant="outline" onClick={handleEmpPortal} disabled={empPortalBusy}>
                <QrCode className="h-4 w-4" />
                Portal del empleado
              </Button>
            )}
            {canRegisterDevice && (
              <Button size="sm" variant="outline" onClick={() => handleCircularQr(false)} disabled={empPortalBusy}>
                <FileText className="h-4 w-4" />
                Circular QR
              </Button>
            )}
          </div>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IdCard className="h-4 w-4" /> {employee.document_id}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> {employee.phone || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mail className="h-4 w-4" /> {employee.email || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <CalendarDays className="h-4 w-4" /> Ingreso: {employee.hire_date || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IdCard className="h-4 w-4" /> Área: {employee.area_id ? areasMap.get(employee.area_id) ?? "—" : "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground" title="Tiempo en la empresa desde la fecha de ingreso">
            <Hourglass className="h-4 w-4" /> Tiempo en la empresa: <span className="text-foreground">{computeTenure(employee.hire_date)}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground" title="Edad calculada desde la fecha de nacimiento">
            <CalendarDays className="h-4 w-4" /> Edad: <span className="text-foreground">{computeAge(employee.birth_date)}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IdCard className="h-4 w-4" /> Género: <span className="text-foreground">{employee.gender ?? "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IdCard className="h-4 w-4" /> Escolaridad: <span className="text-foreground">{employee.education_level ? EDUCATION_LEVEL_LABELS[employee.education_level as keyof typeof EDUCATION_LEVEL_LABELS] ?? "—" : "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> Emergencia: <span className="text-foreground">{employee.emergency_contact ?? "—"}</span>
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <IdCard className="h-4 w-4" /> Dirección: <span className="text-foreground">{employee.address ?? "—"}</span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-base">
            <Shirt className="h-4 w-4 text-primary" />
            Tallas de dotación
          </CardTitle>
          <CardDescription>
            Talla/referencia del empleado por tipo de inventario.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {uniformSizes.length === 0 ? (
            <p className="py-3 text-center text-sm text-muted-foreground">Sin tallas registradas.</p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {uniformSizes.map((u) => (
                <Badge key={u.id} variant="secondary" className="gap-1.5 font-normal">
                  <span className="text-muted-foreground">{inventoryTypesMap.get(u.inventory_item_type_id) ?? "—"}</span>
                  <span className="text-foreground">{u.garment_size_id ? garmentSizesMap.get(u.garment_size_id) ?? "—" : "Sin talla"}</span>
                </Badge>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <Tabs defaultValue="assignments">
            <TabsList className="flex-wrap">
              <TabsTrigger value="assignments">Asignaciones</TabsTrigger>
              <TabsTrigger value="payroll">Novedades</TabsTrigger>
              <TabsTrigger value="uniforms">Dotación</TabsTrigger>
              <TabsTrigger value="memos">Memorandos</TabsTrigger>
              <TabsTrigger value="contracts">Contratos</TabsTrigger>
              <TabsTrigger value="interviews">Entrevistas</TabsTrigger>
              <TabsTrigger value="documents">Documentos</TabsTrigger>
              <TabsTrigger value="templates">Plantillas</TabsTrigger>
              <TabsTrigger value="schedule">Horario semanal</TabsTrigger>
            </TabsList>

            <TabsContent value="assignments" className="pt-4">
              {assignments.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin asignaciones registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Cliente</TableHead>
                      <TableHead>Servicio</TableHead>
                      <TableHead>Horario</TableHead>
                      <TableHead>Días</TableHead>
                      <TableHead>Vigencia</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {assignments.map((a) => (
                      <TableRow key={a.id}>
                        <TableCell className="font-medium">{clientsMap.get(a.client_id)?.name ?? "—"}</TableCell>
                        <TableCell>{SPECIALTY_LABELS[a.service_type]}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {a.shift_start_time && a.shift_end_time
                            ? `${a.shift_start_time.slice(0, 5)} - ${a.shift_end_time.slice(0, 5)}`
                            : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {a.days_of_week.length ? a.days_of_week.map(dayLabel).join(", ") : "—"}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {a.start_date} {a.end_date ? `→ ${a.end_date}` : "→ indefinido"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={a.status === "activa" ? "success" : "secondary"}>
                            {a.status === "activa" ? "Activa" : "Finalizada"}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="payroll" className="pt-4">
              {payrollEvents.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin novedades registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Periodo</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {payrollEvents.map((e) => (
                      <TableRow key={e.id}>
                        <TableCell className="font-medium">{e.type ? PAYROLL_TYPE_LABELS[e.type] : "Novedad"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {e.start_date} {e.end_date ? `→ ${e.end_date}` : ""}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              e.status === "aprobada" ? "success" : e.status === "rechazada" ? "destructive" : "warning"
                            }
                          >
                            {PAYROLL_STATUS_LABELS[e.status]}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="uniforms" className="pt-4">
              {deliveries.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin entregas de dotación registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Periodo</TableHead>
                      <TableHead>Novedad</TableHead>
                      <TableHead>Fecha programada</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Firmado</TableHead>
                      <TableHead className="w-20" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {deliveries.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">{d.period_label}</TableCell>
                        <TableCell>
                          {d.issue_type_id ? (
                            <Badge variant="secondary">{issueTypesMap.get(d.issue_type_id) ?? "Manual"}</Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">Programada</span>
                          )}
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{d.scheduled_date}</TableCell>
                        <TableCell>
                          <Badge variant={d.status === "entregada" ? "success" : "warning"}>
                            {DELIVERY_STATUS_LABELS[d.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {d.signed_at ? new Date(d.signed_at).toLocaleDateString("es-CO") : "—"}
                        </TableCell>
                        <TableCell>
                          {canEditEmployee && (
                            <Button size="sm" variant="ghost" className="h-7 w-7" title="Editar entrega" onClick={() => setEditDeliveryTarget(d)}>
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="memos" className="pt-4">
              {memos.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin memorandos registrados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Asunto</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Compromiso</TableHead>
                      <TableHead className="w-32" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {memos.map((m) => {
                      const commitment = commitmentsByMemo.get(m.id);
                      return (
                        <TableRow key={m.id}>
                          <TableCell className="font-medium">{m.subject}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {new Date(m.issued_at).toLocaleDateString("es-CO")}
                          </TableCell>
                          <TableCell>
                            <Badge variant={m.status === "firmado" || m.status === "cerrado" ? "success" : "warning"}>
                              {MEMO_STATUS_LABELS[m.status]}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {commitment ? (
                              <Badge variant="success">
                                <CheckCircle2 className="mr-1 h-3 w-3" />
                                Generado
                              </Badge>
                            ) : (
                              <span className="text-xs text-muted-foreground">—</span>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="flex gap-1">
                              {commitment && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-module hover:bg-module-soft"
                                  title="Descargar acta de compromiso (PDF)"
                                  disabled={generatingPdf}
                                  onClick={() => handleDownloadCommitment(m, commitment)}
                                >
                                  <Download className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {commitment && (
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-8 w-8 text-module hover:bg-module-soft"
                                  title="Ver acta de compromiso (PDF)"
                                  disabled={generatingPdf}
                                  onClick={() => handleDownloadCommitment(m, commitment, true)}
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                              )}
                              {canManageMemos && (
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="border-module-border text-module hover:bg-module-soft"
                                  onClick={() => setCommitmentTarget(m)}
                                >
                                  <FileSignature className="h-3.5 w-3.5" />
                                  {commitment ? "Ver" : "Generar"}
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="contracts" className="pt-4">
              <div className="mb-3 flex flex-wrap justify-end gap-2">
                {canManageContracts && (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setUploadContractOpen(true)}
                  >
                    <FileUp className="h-4 w-4" />
                    Subir contrato (PDF)
                  </Button>
                )}
                {canManageContracts && (
                  <Button
                    size="sm"
                    onClick={() => {
                      setEditingContract(null);
                      setContractFormOpen(true);
                    }}
                  >
                    <Plus className="h-4 w-4" />
                    Nuevo contrato
                  </Button>
                )}
              </div>
              {contracts.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin contratos registrados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N.º contrato</TableHead>
                      <TableHead>Cargo</TableHead>
                      <TableHead>Vigencia</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Firmado</TableHead>
                      <TableHead className="w-24">Acciones</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map((c) => {
                      const isDigitized = !!c.uploaded_pdf_url;
                      return (
                      <TableRow key={c.id}>
                        <TableCell className="font-medium">
                          <div className="flex items-center gap-2">
                            {c.contract_number || "Sin número"}
                            {isDigitized && (
                              <Badge variant="secondary" className="font-normal">Digitalizado</Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">{c.position_title ?? "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {c.start_date} {c.end_date ? `→ ${c.end_date}` : ""}
                        </TableCell>
                        <TableCell>
                          <Badge variant={c.status === "vigente" ? "success" : "secondary"}>
                            {CONTRACT_STATUS_LABELS[c.status]}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {isDigitized ? (
                            <Badge variant="secondary" className="gap-1 font-normal">
                              <FileUp className="h-3 w-3" />
                              PDF adjunto
                            </Badge>
                          ) : c.company_rep_signature_data || c.counterpart_signature_data ? (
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
                        <TableCell>
                          <div className="flex items-center gap-1">
                            {!isDigitized && (
                              <Button
                                variant="ghost"
                                size="icon"
                                className="h-8 w-8"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setEditingContract(c);
                                  setContractFormOpen(true);
                                }}
                                title="Editar contrato"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </Button>
                            )}
                            {isDigitized ? (
                              <a
                                href={c.uploaded_pdf_url ?? "#"}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex h-8 w-8 items-center justify-center rounded-md text-primary hover:bg-accent"
                                title="Ver PDF del contrato"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <FileText className="h-3.5 w-3.5" />
                              </a>
                            ) : (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-primary hover:text-primary"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadContract(c);
                                  }}
                                  disabled={downloadingContractId === c.id}
                                  title="Descargar contrato (PDF)"
                                >
                                  {downloadingContractId === c.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Download className="h-3.5 w-3.5" />
                                )}
                              </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-8 w-8 text-primary hover:text-primary"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDownloadContract(c, true);
                                  }}
                                  disabled={downloadingContractId === c.id}
                                  title="Ver contrato (PDF)"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </Button>
                              </>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}

              {/* Anexos - Otro sí */}
              {annexes.length > 0 && (
                <div className="mt-6 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">Anexos — Otro sí</p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Título</TableHead>
                        <TableHead>Fecha</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead>Firmado</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {annexes.map((a) => (
                        <TableRow key={a.id}>
                          <TableCell className="font-medium">{a.title}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{a.annex_date}</TableCell>
                          <TableCell>
                            <Badge variant={a.status === "firmado" ? "success" : "warning"}>
                              {a.status === "firmado" ? "Firmado" : a.status === "anulado" ? "Anulado" : "Borrador"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {a.company_rep_signature_data || a.counterpart_signature_data ? (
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
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => {
                                setEditingAnnex(a);
                                setAnnexTargetContract(
                                  contracts.find((c) => c.id === a.employee_contract_id) ?? null
                                );
                                setAnnexFormOpen(true);
                              }}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}

              {/* Botón nuevo anexo por contrato */}
              {canManageContracts && contracts.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {contracts.map((c) => (
                    <Button
                      key={c.id}
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setEditingAnnex(null);
                        setAnnexTargetContract(c);
                        setAnnexFormOpen(true);
                      }}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Otro sí: {c.contract_number || "Sin número"}
                    </Button>
                  ))}
                </div>
              )}
            </TabsContent>

            <TabsContent value="interviews" className="pt-4">
              {interviews.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin entrevistas registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Puntaje</TableHead>
                      <TableHead>Estado</TableHead>
                      <TableHead>Aprobación</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {interviews.map((i) => (
                      <TableRow
                        key={i.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/entrevistas/${i.id}`)}
                      >
                        <TableCell className="font-medium">{i.interview_date}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {i.total_score} / {i.max_possible_score}
                        </TableCell>
                        <TableCell>
                          <Badge variant={i.status === "completada" ? "success" : "warning"}>
                            {INTERVIEW_STATUS_LABELS[i.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {i.approved_at
                            ? `${i.approved_by ? profilesMap.get(i.approved_by) ?? "—" : "—"} · ${new Date(
                                i.approved_at
                              ).toLocaleDateString("es-CO")}`
                            : "Sin aprobar"}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
            <TabsContent value="documents" className="pt-4">
              {canEditEmployee && (
                <form
                  onSubmit={handleUploadDocument}
                  className="mb-4 flex flex-wrap items-end gap-2 rounded-lg border border-border p-3"
                >
                  <div className="min-w-[180px] flex-1 space-y-1">
                    <Label className="text-xs text-muted-foreground">Tipo de documento</Label>
                    <Select value={docTypeId} onValueChange={setDocTypeId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Selecciona un tipo" />
                      </SelectTrigger>
                      <SelectContent>
                        {documentTypes.map((t) => (
                          <SelectItem key={t.id} value={t.id}>
                            {t.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="min-w-[160px] flex-1 space-y-1">
                    <Label className="text-xs text-muted-foreground">Nombre (opcional)</Label>
                    <Input
                      value={docName}
                      onChange={(e) => setDocName(e.target.value)}
                      placeholder="Nombre del documento"
                    />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-xs text-muted-foreground">Archivo (PDF/imagen)</Label>
                    <Input
                      type="file"
                      accept="application/pdf,image/*"
                      onChange={(e) => setDocFile(e.target.files?.[0] ?? null)}
                      className="text-xs"
                    />
                  </div>
                  <Button type="submit" size="sm" disabled={uploadingDoc}>
                    {uploadingDoc && <Loader2 className="h-4 w-4 animate-spin" />}
                    <Upload className="h-3.5 w-3.5" />
                    Cargar
                  </Button>
                </form>
              )}
              {documents.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin documentos cargados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Tipo</TableHead>
                      <TableHead>Documento</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead className="w-20" />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {documents.map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="font-medium">
                          {documentTypesMap.get(d.document_type_id ?? "") ?? "—"}
                        </TableCell>
                        <TableCell>
                          <a
                            href={d.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-primary hover:underline"
                          >
                            <FileText className="h-3.5 w-3.5" />
                            {d.name}
                          </a>
                        </TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {new Date(d.uploaded_at).toLocaleDateString("es-CO")}
                        </TableCell>
                        <TableCell>
                          {canEditEmployee && (
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => handleDeleteDocument(d)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}

              {/* Documentos de aceptación de renuncia */}
              {resignations.length > 0 && (
                <div className="mt-6 space-y-2">
                  <p className="text-xs font-medium text-muted-foreground">
                    Aceptaciones de renuncia
                  </p>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Fecha renuncia</TableHead>
                        <TableHead>Último día</TableHead>
                        <TableHead>Decisión</TableHead>
                        <TableHead>Estado</TableHead>
                        <TableHead className="w-20" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {resignations.map((r) => (
                        <TableRow key={r.id}>
                          <TableCell className="font-medium">{r.resignation_date}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{r.termination_date}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {r.exam_decision === "si" ? "Sí desea exámenes" : r.exam_decision === "no" ? "No desea exámenes" : "Sin diligenciar"}
                          </TableCell>
                          <TableCell>
                            <Badge variant={r.status === "firmado" ? "success" : "warning"}>
                              {r.status === "firmado" ? "Firmado" : "Pendiente"}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => setDeleteResignation(r)}
                              title="Eliminar documento"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </TabsContent>

            <TabsContent value="templates" className="pt-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {/* Hoja de vida del empleado (PDF) */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileUser className="h-4 w-4 text-primary" />
                      Hoja de Vida
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Documento completo de la hoja de vida del empleado con todos sus datos,
                      historial de asignaciones, novedades, dotación, memorandos, contratos y documentos.
                      Firmado por el Coordinador de RRHH.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Empleado: <span className="text-foreground">{employee.full_name}</span></li>
                      <li>• Documento: <span className="text-foreground">{employee.document_id}</span></li>
                      <li>• Estado: <span className="text-foreground">{employee.status === "activo" ? "Activo" : "Retirado"}</span></li>
                    </ul>
                    {tenures.length > 0 && (
                      <div className="space-y-1">
                        <Label className="text-xs">Alcance</Label>
                        <Select value={recordScope} onValueChange={setRecordScope}>
                          <SelectTrigger className="h-8"><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="complete">Completa (una sección por periodo)</SelectItem>
                            {tenures.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.is_reingreso ? "Reingreso" : "Ingreso inicial"} · {t.hire_date}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleDownloadRecord(false, recordScope)}
                        disabled={generatingPdf}
                        className="flex-1"
                      >
                        {generatingPdf ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Descargar Hoja de Vida (PDF)
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleDownloadRecord(true, recordScope)} disabled={generatingPdf} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Carta de presentación */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileUser className="h-4 w-4 text-primary" />
                      Carta de Presentación
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Carta formal de presentación del empleado ante un cliente, con foto del
                      empleado y del cliente, datos de asignación, horario y vigencia. Firmada por
                      el Coordinador de RRHH.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>
                        • Asignaciones:{" "}
                        <span className="text-foreground">{assignments.length}</span>
                      </li>
                      <li>
                        • Clientes:{" "}
                        <span className="text-foreground">{clients.length}</span>
                      </li>
                    </ul>
                    <Button
                      onClick={() => setPresentationLetterOpen(true)}
                      className="w-full"
                    >
                      <FileUser className="h-4 w-4" />
                      Generar Carta de Presentación
                    </Button>
                  </CardContent>
                </Card>

                {/* Carta de apertura de nómina */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Landmark className="h-4 w-4 text-primary" />
                      Carta de Apertura de Nómina
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Carta dirigida al banco para la apertura de cuenta de nómina del empleado,
                      con los datos laborales y la cuenta matriz configurada en la empresa. Firmada
                      por el Coordinador de RRHH.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Empleado: <span className="text-foreground">{employee.full_name}</span></li>
                      <li>• Documento: <span className="text-foreground">{employee.document_id}</span></li>
                      <li>• Cargo:{" "}
                        <span className="text-foreground">
                          {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
                        </span>
                      </li>
                    </ul>
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleGeneratePayrollLetter()}
                        disabled={generatingLetter}
                        className="flex-1"
                      >
                        {generatingLetter ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Landmark className="h-4 w-4" />
                        )}
                        Generar Carta de Apertura
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleGeneratePayrollLetter(true)} disabled={generatingLetter} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Certificado Laboral */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Award className="h-4 w-4 text-primary" />
                      Certificado Laboral
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Certificado laboral con los datos del empleado y de la empresa tomados
                      automáticamente de la base de datos. Firmado por el Coordinador de RRHH.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Empleado: <span className="text-foreground">{employee.full_name}</span></li>
                      <li>• Documento: <span className="text-foreground">{employee.document_id}</span></li>
                      <li>
                        • Cargo:{" "}
                        <span className="text-foreground">
                          {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
                        </span>
                      </li>
                      <li>• Fecha de ingreso: <span className="text-foreground">{employee.hire_date ?? "—"}</span></li>
                      <li>
                        • Fecha de retiro:{" "}
                        <span className="text-foreground">{employee.termination_date ?? "Vinculado"}</span>
                      </li>
                    </ul>
                    {tenures.length > 1 && (
                      <div className="space-y-1">
                        <Label className="text-xs">Periodo</Label>
                        <Select value={certificateTenureId} onValueChange={setCertificateTenureId}>
                          <SelectTrigger className="h-8"><SelectValue placeholder="Periodo vigente" /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="">Periodo vigente</SelectItem>
                            {tenures.map((t) => (
                              <SelectItem key={t.id} value={t.id}>
                                {t.is_reingreso ? "Reingreso" : "Ingreso inicial"} · {t.hire_date}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      </div>
                    )}
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleGenerateLaborCertificate()}
                        disabled={generatingCertificate}
                        className="flex-1"
                      >
                        {generatingCertificate ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Descargar Certificado (PDF)
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleGenerateLaborCertificate(true)} disabled={generatingCertificate} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Autorización de retiro de cesantías */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <Landmark className="h-4 w-4 text-primary" />
                      Autorización retiro de cesantías
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Autorización de retiro de cesantías por terminación de contrato, dirigida al
                      fondo de cesantías del empleado. Firmada por el representante legal y el
                      Coordinador de RRHH.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Empleado: <span className="text-foreground">{employee.full_name}</span></li>
                      <li>• Documento: <span className="text-foreground">{employee.document_id}</span></li>
                      <li>
                        • Cargo:{" "}
                        <span className="text-foreground">
                          {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
                        </span>
                      </li>
                      <li>
                        • Fondo de cesantías:{" "}
                        <span className="text-foreground">
                          {employee.severance_fund_id ? severanceMap.get(employee.severance_fund_id) ?? "—" : "—"}
                        </span>
                      </li>
                      <li>• Ingreso: <span className="text-foreground">{employee.hire_date ?? "—"}</span></li>
                      <li>• Retiro: <span className="text-foreground">{employee.termination_date ?? "—"}</span></li>
                    </ul>
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleGenerateSeveranceWithdrawal()}
                        disabled={generatingSeverance}
                        className="flex-1"
                      >
                        {generatingSeverance ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Descargar Autorización (PDF)
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleGenerateSeveranceWithdrawal(true)} disabled={generatingSeverance} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Terminación por periodo de prueba */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileX className="h-4 w-4 text-primary" />
                      Terminación periodo de prueba
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Carta de terminación unilateral del contrato por no superar el periodo de
                      prueba (artículo 78 CST). Firmada por el representante legal y el Coordinador
                      de RRHH, con constancia del trabajador.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Empleado: <span className="text-foreground">{employee.full_name}</span></li>
                      <li>• Documento: <span className="text-foreground">{employee.document_id}</span></li>
                      <li>
                        • Cargo:{" "}
                        <span className="text-foreground">
                          {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
                        </span>
                      </li>
                      <li>• Ingreso: <span className="text-foreground">{employee.hire_date ?? "—"}</span></li>
                    </ul>
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleGenerateProbationTermination()}
                        disabled={generatingProbation}
                        className="flex-1"
                      >
                        {generatingProbation ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Descargar Carta (PDF)
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleGenerateProbationTermination(true)} disabled={generatingProbation} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Terminación por vencimiento del término */}
                <Card className="flex flex-col border border-module-border">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileX className="h-4 w-4 text-primary" />
                      Vencimiento de término
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Notificación de terminación de contrato por vencimiento del término (artículo
                      61 CST). Firmada por el representante legal y el Coordinador de RRHH, con
                      constancia del trabajador.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-3">
                    <ul className="space-y-1 text-xs text-muted-foreground">
                      <li>• Empleado: <span className="text-foreground">{employee.full_name}</span></li>
                      <li>• Documento: <span className="text-foreground">{employee.document_id}</span></li>
                      <li>
                        • Cargo:{" "}
                        <span className="text-foreground">
                          {employee.job_position_id ? jobPositionsMap.get(employee.job_position_id) ?? "—" : "—"}
                        </span>
                      </li>
                      <li>• Ingreso: <span className="text-foreground">{employee.hire_date ?? "—"}</span></li>
                    </ul>
                    <div className="flex gap-2">
                      <Button
                        onClick={() => handleGenerateExpirationTermination()}
                        disabled={generatingExpiration}
                        className="flex-1"
                      >
                        {generatingExpiration ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                        Descargar Carta (PDF)
                      </Button>
                      <Button variant="outline" size="icon" onClick={() => handleGenerateExpirationTermination(true)} disabled={generatingExpiration} title="Ver PDF">
                        <Eye className="h-4 w-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>

                {/* Aceptación de Renuncia */}
                <Card className="flex flex-col border border-module-border sm:col-span-2 lg:col-span-2">
                  <CardHeader className="gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                      <FileX className="h-4 w-4 text-primary" />
                      Aceptación de Renuncia
                    </CardTitle>
                    <p className="text-xs text-muted-foreground">
                      Ingresa las fechas y genera un enlace para que el empleado diligencie la
                      manifestación SÍ/NO, firme digitalmente y tome su foto desde cualquier
                      dispositivo. También puedes descargar el formato en limpio para imprimir.
                    </p>
                  </CardHeader>
                  <CardContent className="mt-auto space-y-4">
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">Fecha de renuncia</Label>
                        <Input
                          type="date"
                          value={resignationDate}
                          onChange={(e) => setResignationDate(e.target.value)}
                          disabled={generatingLink || generatingResignation}
                        />
                      </div>
                      <div className="space-y-1.5">
                        <Label className="text-xs text-muted-foreground">
                          Fecha de terminación de labores
                        </Label>
                        <Input
                          type="date"
                          value={resignationTerminationDate}
                          onChange={(e) => setResignationTerminationDate(e.target.value)}
                          disabled={generatingLink || generatingResignation}
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <Button
                        onClick={handleGenerateResignationLink}
                        disabled={generatingLink || generatingResignation}
                        variant="default"
                      >
                        {generatingLink ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <Link2 className="h-4 w-4" />
                        )}
                        Generar enlace de diligenciamiento
                      </Button>
                      <div className="flex gap-2">
                        <Button
                          onClick={() => handleDownloadBlankResignation()}
                          disabled={generatingLink || generatingResignation}
                          variant="outline"
                          className="flex-1"
                        >
                          {generatingResignation ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                          Descargar formato en limpio (imprimir)
                        </Button>
                        <Button variant="outline" size="icon" onClick={() => handleDownloadBlankResignation(true)} disabled={generatingLink || generatingResignation} title="Ver PDF">
                          <Eye className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </TabsContent>

            <TabsContent value="schedule" className="pt-4">
              {employee && (
                <EmployeeWeeklySchedule employeeId={employee.id} canEdit={canEditEmployee} jobPositionId={employee.job_position_id} />
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <EmployeeContractFormDialog
        open={contractFormOpen}
        onOpenChange={setContractFormOpen}
        employee={employee}
        contract={editingContract}
        onSaved={load}
      />

      <UploadContractDialog
        open={uploadContractOpen}
        onOpenChange={setUploadContractOpen}
        employee={employee}
        onSaved={load}
      />

      <AnnexFormDialog
        open={annexFormOpen}
        onOpenChange={(open) => !open && setAnnexFormOpen(false)}
        appliesTo="empleado"
        contractId={annexTargetContract?.id ?? ""}
        contractNumber={annexTargetContract?.contract_number ?? ""}
        editingAnnex={editingAnnex}
        onSaved={load}
      />

      <MemoCommitmentDialog
        open={!!commitmentTarget}
        onOpenChange={(open) => !open && setCommitmentTarget(null)}
        memo={commitmentTarget}
        employee={employee}
        jobPositions={jobPositions}
        existing={commitmentTarget ? commitmentsByMemo.get(commitmentTarget.id) ?? null : null}
        onSaved={load}
      />

      <EmployeeFormDialog
        open={editFormOpen}
        onOpenChange={setEditFormOpen}
        employee={employee}
        onSaved={load}
      />

      {employee && (
        <ReingresoDialog
          open={reingresoOpen}
          onOpenChange={setReingresoOpen}
          employee={employee}
          jobPositions={jobPositions}
          onSaved={load}
        />
      )}

      <EditDeliveryDialog
        open={!!editDeliveryTarget}
        onOpenChange={(open) => !open && setEditDeliveryTarget(null)}
        delivery={editDeliveryTarget}
        issueTypes={issueTypes}
        onSaved={load}
      />

      <EmployeePresentationLetterDialog
        open={presentationLetterOpen}
        onOpenChange={setPresentationLetterOpen}
        employee={employee}
        assignments={assignments}
        clients={clients}
        jobPositions={jobPositions}
        areas={areas}
        company={companyProfile}
      />

      <DeviceRegistrationDialog
        open={deviceRegOpen}
        onOpenChange={setDeviceRegOpen}
        employee={employee}
      />

      <Dialog open={empPortalOpen} onOpenChange={setEmpPortalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><QrCode className="h-5 w-5 text-primary" /> Portal del empleado</DialogTitle>
            <DialogDescription>
              El empleado escanea este QR y ve sus datos, plan de trabajo, novedades, colillas de pago, dotación, memorandos y contratos — sin iniciar sesión. El enlace es único y permanente por empleado: al volver a generarlo se muestra siempre el mismo QR.
            </DialogDescription>
          </DialogHeader>
          {empPortalQr && (
            <div className="space-y-3">
              <div className="flex justify-center">
                <img src={empPortalQr} alt="QR del empleado" className="h-56 w-56 rounded-md border border-border" />
              </div>
              {empPortalUrl && (
                <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/40 p-2">
                  <span className="flex-1 truncate text-xs text-foreground">{empPortalUrl}</span>
                  <Button size="sm" variant="ghost" onClick={() => { navigator.clipboard.writeText(empPortalUrl); toast.success("Enlace copiado"); }}>
                    <Copy className="h-4 w-4" />
                  </Button>
                </div>
              )}
              {empPortalUrl && (
                <Button asChild className="w-full">
                  <a href={empPortalUrl} target="_blank" rel="noreferrer">
                    <ExternalLink className="h-4 w-4" /> Abrir portal
                  </a>
                </Button>
              )}
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" onClick={() => setEmpPortalOpen(false)}>Cerrar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <DeleteWithPasswordDialog
        open={!!deleteResignation}
        onOpenChange={(open) => !open && setDeleteResignation(null)}
        itemDescription="la aceptación de renuncia"
        auditTable="resignation_acceptances"
        recordId={deleteResignation?.id ?? ""}
        recordData={deleteResignation ? { ...deleteResignation } : null}
        onDelete={handleDeleteResignation}
        onDeleted={load}
      />
    </div>
  );
};

export default EmployeeRecord;
