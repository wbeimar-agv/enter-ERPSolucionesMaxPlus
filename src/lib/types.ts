import { Database, Tables } from "@/integrations/supabase/types";

export type AppRole = Tables<"profiles">["role"];
export type Employee = Tables<"employees">;
export type EmployeeStatus = Tables<"employees">["status"];
export type Client = Tables<"clients">;
export type ClientSite = Tables<"client_sites">;
export type Assignment = Tables<"assignments">;
export type EmployeeSpecialty = Tables<"assignments">["service_type"];
export type AssignmentStatus = Tables<"assignments">["status"];
export type PayrollEvent = Tables<"payroll_events">;
export type PayrollEventType = Database["public"]["Enums"]["payroll_event_type"];
export type PayrollEventStatus = Tables<"payroll_events">["status"];
export type PayrollEventTypeCatalog = Tables<"payroll_event_types">;
export type Profile = Tables<"profiles">;
export type Company = Tables<"companies">;

export type EpsProvider = Tables<"eps_providers">;
export type PensionFund = Tables<"pension_funds">;
export type ArlProvider = Tables<"arl_providers">;
export type ArlRisk = Tables<"arl_risks">;
export type SeveranceFund = Tables<"severance_funds">;
export type WellnessFund = Tables<"wellness_funds">;

export type UniformDelivery = Tables<"uniform_deliveries">;
export type UniformIssueType = Tables<"uniform_issue_types">;
export type DeliveryStatus = Tables<"uniform_deliveries">["status"];

export type MemoType = Tables<"memo_types">;
export type Memo = Tables<"memos">;
export type MemoStatus = Tables<"memos">["status"];
export type MemoCommitment = Tables<"memo_commitments">;

export type ClientContract = Tables<"client_contracts">;
export type ContractStatus = Tables<"client_contracts">["status"];
export type ContractAddonOption = Tables<"contract_addon_options">;
export type DeliveryActKind = Database["public"]["Enums"]["delivery_act_kind"];
export type DeliveryMode = Database["public"]["Enums"]["delivery_mode"];
export type DeliveryActStatus = Database["public"]["Enums"]["delivery_act_status"];
export type ItemCondition = Database["public"]["Enums"]["item_condition"];
export type ClientDeliveryAct = Tables<"client_delivery_acts">;
export type ClientDeliveryActItem = Tables<"client_delivery_act_items">;

export type ContractType = Tables<"contract_types">;
export type ContractAppliesTo = ContractType["applies_to"];
export type EmployeeContract = Tables<"employee_contracts">;
export type RenewalDecision = "renovado" | "terminado";

export type ContractTemplate = Tables<"contract_templates">;
export type ContractTemplateAppliesTo = ContractTemplate["applies_to"];
export type ContractAnnex = Tables<"contract_annexes">;

export type Department = Tables<"departments">;
export type City = Tables<"cities">;
export type Neighborhood = Tables<"neighborhoods">;

export type InventoryCategory = Tables<"inventory_categories">;
export type InventoryItemType = Tables<"inventory_item_types">;
export type InventoryResponsible = Tables<"inventory_responsibles">;
export type GarmentSize = Tables<"garment_sizes">;
export type DocumentType = Tables<"document_types">;
export type EmployeeUniformSize = Tables<"employee_uniform_sizes">;
export type ResignationAcceptance = Tables<"resignation_acceptances">;
export type InventoryItem = Tables<"inventory_items">;

export type ClientBusinessType = Tables<"client_business_types">;

export type WageUnit = Tables<"wage_rate_parameters">["unit"];
export type WageRateParameter = Tables<"wage_rate_parameters">;
export type EmployeeWageSelection = Tables<"employee_wage_selections">;

export type SpecialDate = Tables<"special_dates">;
export type PayrollPeriodSettings = Tables<"payroll_period_settings">;
export type ShiftType = Tables<"shift_types">;
export type ShiftScheduleTemplate = Tables<"shift_schedule_templates">;
export type ShiftScheduleTemplateEntry = Tables<"shift_schedule_template_entries">;
export type MonthlyShiftSchedule = Tables<"monthly_shift_schedules">;
export type MonthlyShiftEntry = Tables<"monthly_shift_entries">;
export type AttendanceCheckpoint = Tables<"attendance_checkpoints">;
export type AttendanceRecord = Tables<"attendance_records">;
export type AttendanceRecordType = "ingreso" | "salida";
export type EmployeeDocumentType = Tables<"employee_document_types">;
export type EmployeeDocument = Tables<"employee_documents">;
export type PayrollRun = Tables<"payroll_runs">;
export type PayrollRunLine = Tables<"payroll_run_lines">;

export type CompanyProfile = Tables<"company_profile">;
export type CompanyBankAccount = Tables<"company_bank_accounts">;
export type BankEntity = Tables<"bank_entities">;

export type InterviewType = Tables<"interview_types">;
export type InterviewTypeAppliesTo = InterviewType["applies_to"];
export type InterviewQuestion = Tables<"interview_questions">;
export type InterviewQuestionType = InterviewQuestion["question_type"];
export type InterviewQuestionOption = Tables<"interview_question_options">;
export type Interview = Tables<"interviews">;
export type InterviewStatus = Tables<"interviews">["status"];
export type InterviewAnswer = Tables<"interview_answers">;

export type LoyaltyType = Tables<"loyalty_types">;
export type ClientLoyaltyPlan = Tables<"client_loyalty_plans">;
export type LoyaltyPlanStatus = ClientLoyaltyPlan["status"];
export type ClientLoyaltyEvent = Tables<"client_loyalty_events">;
export type LoyaltyEventType = ClientLoyaltyEvent["event_type"];
export type ClientSurveyResponse = Tables<"client_survey_responses">;

export type SgsstSurvey = Tables<"sgsst_surveys">;
export type SgsstAudience = Database["public"]["Enums"]["sgsst_audience"];
export type SgsstSurveyStatus = Database["public"]["Enums"]["sgsst_survey_status"];
export type SgsstQuestionType = Database["public"]["Enums"]["sgsst_question_type"];
export type SgsstSurveyQuestion = Tables<"sgsst_survey_questions">;
export type SgsstSurveyOption = Tables<"sgsst_survey_options">;
export type SgsstSurveyRespondent = Tables<"sgsst_survey_respondents">;
export type SgsstSurveyAnswer = Tables<"sgsst_survey_answers">;

export type InductionType = Tables<"induction_types">;
export type InductionGroup = Tables<"induction_groups">;
export type InductionQuestion = Tables<"induction_questions">;
export type InductionSession = Tables<"induction_sessions">;
export type InductionAnswer = Tables<"induction_answers">;
export type InductionAnswerValue = "si" | "no" | "check" | "na";

export const CAN_MANAGE_INDUCTION: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];

export const INDUCTION_ANSWER_LABELS: Record<InductionAnswerValue, string> = {
  si: "Sí",
  no: "No",
  check: "Conforme",
  na: "N/A",
};

export type ResumeBankEntry = Tables<"resume_bank">;

/** Fila normalizada para el reporte de destinatarios de una encuesta SGSST. */
export interface SgsstRespondentReportRow {
  name: string;
  identifier: string;
  submittedAt: string | null;
  answered: boolean;
  photoUrl: string | null;
}

/** Resumen de la respuesta de un empleado a una encuesta SGSST, para la hoja de vida. */
export interface SgsstEmployeeSurveyAnswerSummary {
  question: string;
  response: string;
}
export interface SgsstEmployeeSurveySummary {
  title: string;
  audienceLabel: string;
  submittedAt: string | null;
  answers: SgsstEmployeeSurveyAnswerSummary[];
}

export const SGSST_AUDIENCE_LABELS: Record<SgsstAudience, string> = {
  empleado: "Empleados",
  cliente: "Clientes",
};
export const SGSST_STATUS_LABELS: Record<SgsstSurveyStatus, string> = {
  borrador: "Borrador",
  abierta: "Abierta",
  cerrada: "Cerrada",
};
export const SGSST_QUESTION_TYPE_LABELS: Record<SgsstQuestionType, string> = {
  opcion_unica: "Opción única",
  opcion_multiple: "Opción múltiple",
  abierta: "Respuesta abierta",
};
export const CAN_MANAGE_SGSST: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_RESUME_BANK: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];

export type LogbookType = Tables<"logbook_types">;
export type LogbookEntry = Tables<"logbook_entries">;
export type LogbookEntryMaterial = Tables<"logbook_entry_materials">;
export type LogbookEntryStatus = "pendiente" | "resuelta" | "validada" | "rechazada";
export type LogbookEvidenceType = "foto" | "video";

export type JobPosition = Tables<"job_positions">;
export type Area = Tables<"areas">;

export type ServiceType = Tables<"service_types">;
export type ServiceCosting = Tables<"service_costing">;
export type JobPositionServiceType = Tables<"job_position_service_types">;
export type ClientContractService = Tables<"client_contract_services">;

export type AddonDuration = Tables<"addon_durations">;
export type Quote = Tables<"quotes">;
export type QuoteStatus = Quote["status"];
export type QuoteService = Tables<"quote_services">;
export type QuoteAddon = Tables<"quote_addons">;

export type PermissionType = Tables<"permission_types">;
export type PermissionRequest = Tables<"permission_requests">;
export type PermissionRequestStatus = PermissionRequest["status"];

export type Activity = Tables<"activities">;
export type ScheduleEntry = Tables<"schedule_entries">;
export type WorkPlan = Tables<"work_plans">;
export type WorkPlanActivity = Tables<"work_plan_activities">;
export type WorkPlanVersion = Tables<"work_plan_versions">;
export type WorkPlanVersionStatus = WorkPlanVersion["status"];

export type PersonnelRequestType = Tables<"personnel_request_types">;
export type PersonnelRequest = Tables<"personnel_requests">;
export type PersonnelRequestSchedule = Tables<"personnel_request_schedules">;
export type PersonnelRequestStatus = PersonnelRequest["status"];

export type AuditLog = Tables<"audit_logs">;
export type AuditAction = AuditLog["action"];

export type EducationLevel =
  | "ninguno"
  | "bachiller"
  | "tecnico"
  | "tecnologo"
  | "profesional"
  | "especialista"
  | "magister"
  | "doctorado";

export type AccessProfile = Tables<"access_profiles">;
export type ModuleKey =
  | "dashboard"
  | "negocios"
  | "personal"
  | "operacion"
  | "sgsst"
  | "nomina"
  | "facturacion"
  | "costeo"
  | "reportes"
  | "scorecard"
  | "tablas_maestras"
  | "usuarios"
  | "empresas_especial";
export type ModulePermissions = Record<ModuleKey, boolean>;
export type CrudAction = "read" | "create" | "update" | "delete";
export type CrudActions = Record<CrudAction, boolean>;
/** Permisos por submódulo: { [submoduleKey]: { read, create, update, delete } }. */
export type SubmodulePermissions = Record<string, CrudActions>;
/**
 * Configuración de un módulo en `access_profiles.modules`:
 * - `true`/ausente → acceso total al módulo (retrocompatible con perfiles viejos).
 * - `false` → módulo oculto.
 * - objeto → granular por submódulo con las 4 acciones.
 */
export type ModuleConfig = boolean | SubmodulePermissions;
export type ProfileWithAccess = Profile & { access_profile: AccessProfile | null; role_modules_config?: Record<string, unknown> | null; role_display_name?: string | null };

export const ROLE_LABELS: Record<AppRole, string> = {
  admin: "Administrador",
  director_operativo: "Director Operativo",
  coordinador_rrhh: "Coordinador RRHH",
  supervisor: "Supervisor",
  empleado: "Empleado",
  gerencia: "Gerencia",
  contador: "Contador",
  costos: "Costos",
  facturador: "Facturador",
  tesoreria: "Tesorería",
  gestor_cobranza: "Gestor de cobranza",
  aprobador_nomina: "Aprobador de nómina",
  admin_maestras: "Administrador de maestras",
};

export const ROLE_DESCRIPTIONS: Record<AppRole, string> = {
  admin: "Acceso total a todos los módulos: Negocios, Personal, Nómina, Facturación, Reportes, Tablas maestras y Usuarios y accesos.",
  director_operativo: "Acceso operativo: Negocios, Personal, Nómina y Reportes.",
  coordinador_rrhh: "Acceso de talento humano: Personal, Nómina, Reportes y Tablas maestras.",
  supervisor: "Acceso de campo: Clientes, Empleados, Programación, Novedades y Dotación.",
  empleado: "Acceso limitado a su propia información: Programación, Novedades y Dotación.",
  gerencia: "Tableros, rentabilidad y aprobación de excepciones (venta bajo costo, condonaciones, castigos).",
  contador: "Impuestos, retenciones, conciliaciones y reportes contables y de cartera.",
  costos: "Maestra de cargos, conceptos de costeo, hojas de costeo y parámetros legales.",
  facturador: "Emisión de facturas y notas crédito/débito electrónicas.",
  tesoreria: "Registro y aplicación de pagos, recibos de caja y conciliación bancaria.",
  gestor_cobranza: "Gestiones de cobro, promesas de pago y seguimiento de cartera.",
  aprobador_nomina: "Aprobación de liquidaciones y nómina electrónica.",
  admin_maestras: "Administración de tablas maestras y catálogos DIAN.",
};

export const SPECIALTY_LABELS: Record<EmployeeSpecialty, string> = {
  aseo: "Aseo",
  mantenimiento: "Mantenimiento",
  limpieza: "Limpieza",
  jardineria: "Jardinería",
  plomeria: "Plomería",
  locativo_varios: "Locativos varios",
  otro: "Otro",
};

export const PAYROLL_TYPE_LABELS: Record<PayrollEventType, string> = {
  ausencia_injustificada: "Ausencia injustificada",
  incapacidad: "Incapacidad (EPS/ARL)",
  permiso_remunerado: "Permiso remunerado",
  permiso_no_remunerado: "Permiso no remunerado",
  vacaciones: "Vacaciones",
  tardanza: "Tardanza",
  horas_extra: "Horas extra",
};

export const PAYROLL_STATUS_LABELS: Record<PayrollEventStatus, string> = {
  pendiente: "Pendiente",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
};

export const DELIVERY_STATUS_LABELS: Record<DeliveryStatus, string> = {
  pendiente: "Pendiente",
  entregada: "Entregada",
};

export const MEMO_STATUS_LABELS: Record<MemoStatus, string> = {
  borrador: "Borrador",
  enviado: "Enviado",
  firmado: "Firmado",
  con_descargos: "Con descargos",
  cerrado: "Cerrado",
};

export const CONTRACT_STATUS_LABELS: Record<ContractStatus, string> = {
  vigente: "Vigente",
  vencido: "Vencido",
  terminado: "Terminado",
};

export const DELIVERY_ACT_KIND_LABELS: Record<DeliveryActKind, string> = {
  entrega: "Entrega",
  devolucion: "Devolución",
};

export const DELIVERY_MODE_LABELS: Record<DeliveryMode, string> = {
  prestamo: "Préstamo",
  comodato: "Comodato",
  definitivo: "Definitivo",
};

export const DELIVERY_ACT_STATUS_LABELS: Record<DeliveryActStatus, string> = {
  borrador: "Borrador",
  entregado: "Entregado",
  devuelto: "Devuelto",
  anulado: "Anulado",
};

export const ITEM_CONDITION_LABELS: Record<ItemCondition, string> = {
  bueno: "Bueno",
  regular: "Regular",
  danado: "Dañado",
};

export const RENEWAL_DECISION_LABELS: Record<RenewalDecision, string> = {
  renovado: "Renovado",
  terminado: "Terminado",
};

export const INTERVIEW_STATUS_LABELS: Record<InterviewStatus, string> = {
  en_progreso: "En progreso",
  completada: "Completada",
};

export const INTERVIEW_TYPE_APPLIES_TO_LABELS: Record<InterviewTypeAppliesTo, string> = {
  empleado: "Empleado",
  cliente: "Cliente",
  otro: "Otro",
};

export const INTERVIEW_QUESTION_TYPE_LABELS: Record<InterviewQuestionType, string> = {
  opcion_unica: "Opción única (con puntaje)",
  abierta: "Abierta (texto libre)",
};

export const LOYALTY_PLAN_STATUS_LABELS: Record<LoyaltyPlanStatus, string> = {
  pendiente: "Pendiente",
  en_progreso: "En progreso",
  completado: "Completado",
};

export const LOYALTY_EVENT_TYPE_LABELS: Record<LoyaltyEventType, string> = {
  nota: "Nota",
  llamada: "Llamada",
  visita: "Visita",
  cambio_estado: "Cambio de estado",
  encuesta_enviada: "Encuesta enviada",
  encuesta_respondida: "Encuesta respondida",
};

export const QUOTE_STATUS_LABELS: Record<string, string> = {
  borrador: "Borrador",
  enviada: "Enviada",
  aprobada: "Aprobada",
  rechazada: "Rechazada",
  convertida: "Convertida en contrato",
};

export const LOGBOOK_STATUS_LABELS: Record<LogbookEntryStatus, string> = {
  pendiente: "Pendiente",
  resuelta: "Resuelta",
  validada: "Validada",
  rechazada: "Rechazada",
};

export const PERMISSION_REQUEST_STATUS_LABELS: Record<PermissionRequestStatus, string> = {
  pendiente: "Pendiente",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
};

export const PERSONNEL_REQUEST_STATUS_LABELS: Record<string, string> = {
  pendiente: "Pendiente",
  validado_rrhh: "Validado RRHH",
  aprobado: "Aprobado",
  rechazado: "Rechazado",
};

export const AUDIT_ACTION_LABELS: Record<AuditAction, string> = {
  insert: "Creación",
  update: "Actualización",
  delete: "Eliminación",
};

export const AUDIT_TABLE_LABELS: Record<string, { module: string; label: string }> = {
  clients: { module: "Negocios", label: "Clientes" },
  quotes: { module: "Negocios", label: "Cotizaciones" },
  client_contracts: { module: "Negocios", label: "Contratos de clientes" },
  client_loyalty_plans: { module: "Negocios", label: "Fidelización" },
  logbook_entries: { module: "Negocios", label: "Bitácora de clientes" },
  logbook_types: { module: "Tablas maestras", label: "Tipos de bitácora" },
  logbook_entry_materials: { module: "Negocios", label: "Materiales usados en bitácora" },
  employees: { module: "Personal", label: "Empleados" },
  attendance_checkpoints: { module: "Personal", label: "Puntos de marcación" },
  attendance_records: { module: "Personal", label: "Marcaciones" },
  employee_contracts: { module: "Personal", label: "Contratos de empleados" },
  memos: { module: "Personal", label: "Memorandos" },
  memo_commitments: { module: "Personal", label: "Actas de compromiso" },
  permission_requests: { module: "Personal", label: "Permisos" },
  uniform_deliveries: { module: "Personal", label: "Dotación" },
  uniform_issue_types: { module: "Tablas maestras", label: "Novedades de dotación" },
  interviews: { module: "Personal", label: "Entrevistas" },
  payroll_events: { module: "Nómina", label: "Novedades" },
  assignments: { module: "Nómina", label: "Programación" },
  special_dates: { module: "Nómina", label: "Días especiales" },
  payroll_event_types: { module: "Nómina", label: "Tipos de novedad" },
  shift_types: { module: "Nómina", label: "Tipos de turno" },
  monthly_shift_schedules: { module: "Nómina", label: "Turnos mensuales" },
  shift_schedule_templates: { module: "Nómina", label: "Plantillas de turno" },
  payroll_runs: { module: "Nómina", label: "Liquidación de nómina" },
  job_positions: { module: "Tablas maestras", label: "Cargos" },
  areas: { module: "Tablas maestras", label: "Áreas" },
  access_profiles: { module: "Tablas maestras", label: "Perfiles de acceso" },
  permission_types: { module: "Tablas maestras", label: "Tipos de permiso" },
  loyalty_types: { module: "Tablas maestras", label: "Tipos de fidelización" },
  interview_types: { module: "Tablas maestras", label: "Tipos de entrevista" },
  contract_types: { module: "Tablas maestras", label: "Tipos de contrato" },
  contract_templates: { module: "Tablas maestras", label: "Plantillas de contrato" },
  service_types: { module: "Tablas maestras", label: "Tipos de servicio" },
  activities: { module: "Tablas maestras", label: "Actividades" },
  schedule_entries: { module: "Tablas maestras", label: "Cronograma" },
  work_plans: { module: "Personal", label: "Planes de trabajo" },
  personnel_request_types: { module: "Tablas maestras", label: "Tipos de solicitud de personal" },
  personnel_requests: { module: "Personal", label: "Solicitudes de personal" },
  bank_entities: { module: "Tablas maestras", label: "Entidades bancarias" },
  profiles: { module: "Usuarios", label: "Usuarios" },
};

export const EDUCATION_LEVEL_LABELS: Record<EducationLevel, string> = {
  ninguno: "Ninguno",
  bachiller: "Bachiller",
  tecnico: "Técnico",
  tecnologo: "Tecnólogo",
  profesional: "Profesional",
  especialista: "Especialista",
  magister: "Magíster",
  doctorado: "Doctorado",
};

export const MODULE_LABELS: Record<ModuleKey, string> = {
  dashboard: "Panel principal",
  negocios: "Negocios",
  personal: "Personal",
  operacion: "Operación",
  sgsst: "SGSST",
  nomina: "Nómina",
  facturacion: "Facturación",
  costeo: "Costeo",
  reportes: "Reportes",
  scorecard: "Balanced Scorecard",
  tablas_maestras: "Tablas maestras",
  usuarios: "Usuarios y accesos",
  empresas_especial: "Empresas especial",
};

export const WAGE_UNIT_LABELS: Record<WageUnit, string> = {
  cop: "Pesos (COP)",
  percent: "Porcentaje (%)",
  hora: "Horas",
  minuto: "Minutos",
};

export const DAYS_OF_WEEK = [
  { value: "lun", label: "Lun" },
  { value: "mar", label: "Mar" },
  { value: "mie", label: "Mié" },
  { value: "jue", label: "Jue" },
  { value: "vie", label: "Vie" },
  { value: "sab", label: "Sáb" },
  { value: "dom", label: "Dom" },
] as const;

export const CAN_MANAGE_EMPLOYEES: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_CLIENTS: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_ASSIGNMENTS: AppRole[] = ["admin", "director_operativo", "supervisor"];
export const CAN_REVIEW_PAYROLL: AppRole[] = ["admin", "coordinador_rrhh", "supervisor"];
export const CAN_MANAGE_USERS: AppRole[] = ["admin"];
export const CAN_MANAGE_MASTER_DATA: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_UNIFORMS: AppRole[] = ["admin", "coordinador_rrhh", "supervisor"];
export const CAN_MANAGE_MEMOS: AppRole[] = ["admin", "coordinador_rrhh", "supervisor"];
export const CAN_MANAGE_MEMO_TYPES: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_CONTRACTS: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_LOCATIONS: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_INVENTORY: AppRole[] = ["admin", "coordinador_rrhh", "supervisor"];
export const CAN_MANAGE_WAGE_RATES: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_PAYROLL_RUNS: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_COMPANY_PROFILE: AppRole[] = ["admin"];
export const CAN_MANAGE_CONTRACT_TYPES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_CONTRACT_TEMPLATES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_EMPLOYEE_CONTRACTS: AppRole[] = ["admin", "coordinador_rrhh"];
/** Solo el Director de Recursos Humanos (coordinador_rrhh) o el Administrador
 *  del sistema pueden cargar la firma del representante legal en los contratos
 *  de empleados, previa validación de la clave de borrado. */
export const CAN_SIGN_REP_SIGNATURE: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_INTERVIEWS: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_INTERVIEW_TYPES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_LOYALTY_TYPES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_LOGBOOK_TYPES: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_LOYALTY: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_ACCESS_PROFILES: AppRole[] = ["admin"];
export const CAN_MANAGE_JOB_POSITIONS: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_MANAGE_SERVICE_TYPES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_SERVICE_COSTING: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_QUOTES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_PERMISSION_TYPES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_ACTIVITIES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_MANAGE_WORK_PLANS: AppRole[] = ["admin", "coordinador_rrhh", "supervisor", "director_operativo"];
export const CAN_MANAGE_ATTENDANCE_CHECKPOINTS: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_VIEW_ATTENDANCE_REPORT: AppRole[] = [
  "admin",
  "director_operativo",
  "coordinador_rrhh",
  "supervisor",
];
export const CAN_CREATE_PERSONNEL_REQUESTS: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh"];
export const CAN_VALIDATE_PERSONNEL_REQUESTS_RRHH: AppRole[] = ["admin", "coordinador_rrhh"];
export const CAN_APPROVE_PERSONNEL_REQUESTS: AppRole[] = ["admin"];
export const STAFF_ROLES: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh", "supervisor"];
/** Only the system administrator (superuser) can permanently delete records, across every module. */
export const CAN_DELETE_RECORDS: AppRole[] = ["admin"];

/**
 * Vigencias cuatrimestrales de dotación según las fechas de corte del gobierno
 * colombiano: 30 de abril, 31 de agosto y 31 de diciembre. `startMonth` indica
 * el mes de inicio del cuatrimestre (para etiquetas/periodos pasados) y
 * `cutMonth`/`cutDay` la fecha límite de entrega del cuatrimestre.
 */
export const UNIFORM_PERIODS = [
  { label: "Enero - Abril", shortLabel: "30 abr", startMonth: 0, cutMonth: 3, cutDay: 30 },
  { label: "Mayo - Agosto", shortLabel: "31 ago", startMonth: 4, cutMonth: 7, cutDay: 31 },
  { label: "Septiembre - Diciembre", shortLabel: "31 dic", startMonth: 8, cutMonth: 11, cutDay: 31 },
] as const;

/** Fecha de corte gubernamental (YYYY-MM-DD) para una vigencia y cuatrimestre. */
export function uniformCutDate(year: number, periodIndex: number): string {
  const p = UNIFORM_PERIODS[periodIndex];
  const d = new Date(year, p.cutMonth, p.cutDay);
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

/** Días calendareo entre dos fechas 'YYYY-MM-DD' (to - from), sin desfase UTC. */
export function daysBetween(from: string, to: string): number {
  const [fy, fm, fd] = from.split("-").map(Number);
  const [ty, tm, td] = to.split("-").map(Number);
  const a = new Date(fy, fm - 1, fd).getTime();
  const b = new Date(ty, tm - 1, td).getTime();
  return Math.round((b - a) / 86_400_000);
}

/** Fecha local actual en formato 'YYYY-MM-DD' (sin desfase UTC). */
export function todayLocalISO(): string {
  const d = new Date();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${mm}-${dd}`;
}

// ============================================================
// Facturación electrónica DIAN + Cartera + Pagos (Fase 1)
// ============================================================
export type BillingConcept = Tables<"billing_concepts">;
export type DianUnit = Tables<"dian_units">;
export type DianPaymentMean = Tables<"dian_payment_means">;
export type DianCorrectionConcept = Tables<"dian_correction_concepts">;
export type DianConfig = Tables<"dian_config">;
export type DianResolution = Tables<"dian_resolutions">;
export type InterestRate = Tables<"interest_rates">;
export type ClientBillingConfig = Tables<"client_billing_config">;
export type Invoice = Tables<"invoices">;
export type InvoiceLine = Tables<"invoice_lines">;
export type InvoiceAllowanceCharge = Tables<"invoice_allowance_charges">;
export type InvoiceTax = Tables<"invoice_taxes">;
export type BillingNote = Tables<"billing_notes">;
export type Payment = Tables<"payments">;
export type PaymentApplication = Tables<"payment_applications">;
export type CashReceipt = Tables<"cash_receipts">;
export type PaymentReversal = Tables<"payment_reversals">;
export type CostCenter = Tables<"cost_centers">;
export type TaxRate = Tables<"tax_rates">;

export const INVOICE_STATUS_LABELS: Record<string, string> = {
  borrador: "Borrador",
  prefactura: "Prefactura",
  firmada: "Firmada",
  enviada: "Enviada",
  validada: "Validada DIAN",
  rechazada: "Rechazada",
  contingencia: "En contingencia",
  error_comunicacion: "Error de comunicación",
};

export const INVOICE_STATUS_VARIANTS: Record<string, "secondary" | "warning" | "success" | "destructive"> = {
  borrador: "secondary",
  prefactura: "secondary",
  firmada: "warning",
  enviada: "warning",
  validada: "success",
  rechazada: "destructive",
  contingencia: "warning",
  error_comunicacion: "destructive",
};

export const DIAN_AMBIENTES: Record<number, string> = {
  2: "Habilitación (Pruebas)",
  1: "Producción",
};

export const IVA_MODE_LABELS: Record<string, string> = {
  general: "IVA general",
  aiu: "IVA por AIU",
};

export const CAN_MANAGE_FACTURACION: AppRole[] = ["admin", "facturador", "contador", "director_operativo"];
export const CAN_MANAGE_CARTERA: AppRole[] = ["admin", "contador", "tesoreria", "gestor_cobranza"];
export const CAN_MANAGE_PAGOS: AppRole[] = ["admin", "tesoreria", "contador"];
export const CAN_MANAGE_DIAN_CONFIG: AppRole[] = ["admin"];
export const CAN_APPROVE_UNDER_COST: AppRole[] = ["admin", "gerencia"];

// Costeo (Fase 2)
export type CostingConcept = Tables<"costing_concepts">;
export type CostingSheet = Tables<"costing_sheets">;
export type CostingSheetLine = Tables<"costing_sheet_lines">;
export const CAN_MANAGE_COSTEO: AppRole[] = ["admin", "costos"];

// Nómina electrónica DSPNE (Fase 3)
export type DianNominaConfig = Tables<"dian_nomina_config">;
export type NominaConceptCatalog = Tables<"nomina_concepts_catalog">;
export type NominaDocument = Tables<"nomina_documents">;
export type PayrollEventTypeRow = Tables<"payroll_event_types">;
export const CAN_MANAGE_NOMINA_ELECTRONICA: AppRole[] = ["admin", "aprobador_nomina", "coordinador_rrhh"];
export const NOMINA_DOC_STATUS_LABELS: Record<string, string> = {
  borrador: "Borrador",
  generado: "Generado",
  firmado: "Firmado",
  enviado: "Enviado",
  aceptado: "Aceptado",
  rechazado: "Rechazado",
  error_comunicacion: "Error de comunicación",
};

// Cobranza (Fase 4)
export type CollectionStage = Tables<"collection_stages">;
export type CollectionAttempt = Tables<"collection_attempts">;
export type PaymentPromise = Tables<"payment_promises">;
export const CAN_MANAGE_COBRANZA: AppRole[] = ["admin", "gestor_cobranza", "contador"];
