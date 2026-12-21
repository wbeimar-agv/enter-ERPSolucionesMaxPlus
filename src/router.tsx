import AppLayout from "./components/layout/app-layout";
import RoleGuard from "./components/layout/role-guard";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import EmployeeRecord from "./pages/EmployeeRecord";
import Clients from "./pages/Clients";
import ClientRecord from "./pages/ClientRecord";
import ClientContracts from "./pages/ClientContracts";
import Logbook from "./pages/Logbook";
import ProformaBilling from "./pages/ProformaBilling";
import Quotes from "./pages/Quotes";
import QuoteDetail from "./pages/QuoteDetail";
import PublicQuoteSign from "./pages/PublicQuoteSign";
import PublicEmployeeContractSign from "./pages/PublicEmployeeContractSign";
import PublicResignationSign from "./pages/PublicResignationSign";
import PublicClientContractSign from "./pages/PublicClientContractSign";
import PublicUniformDeliverySign from "./pages/PublicUniformDeliverySign";
import { PublicWorkPlanSign } from "./pages/PublicWorkPlanSign";
import PublicSGSTSurveyAnswer from "./pages/PublicSGSTSurveyAnswer";
import Loyalty from "./pages/Loyalty";
import LoyaltyPlanDetail from "./pages/LoyaltyPlanDetail";
import PublicSurveyAnswer from "./pages/PublicSurveyAnswer";
import Payroll from "./pages/Payroll";
import ShiftSchedule from "./pages/ShiftSchedule";
import Attendance from "./pages/Attendance";
import PayrollRuns from "./pages/PayrollRuns";
import ReportePagoBanco from "./pages/ReportePagoBanco";
import UniformDeliveries from "./pages/UniformDeliveries";
import Memos from "./pages/Memos";
import PermissionRequests from "./pages/PermissionRequests";
import PersonnelRequests from "./pages/PersonnelRequests";
import MasterData from "./pages/MasterData";
import Reports from "./pages/Reports";
import BalancedScorecard from "./pages/BalancedScorecard";
import GerencialAnalisis from "./pages/GerencialAnalisis";
import Interviews from "./pages/Interviews";
import InterviewDetail from "./pages/InterviewDetail";
import EmployeeContracts from "./pages/EmployeeContracts";
import EmployeeContractDetail from "./pages/EmployeeContractDetail";
import WorkPlans from "./pages/WorkPlans";
import Users from "./pages/Users";
import AuditLog from "./pages/AuditLog";
import NotFound from "./pages/NotFound";
import PublicAnnexSign from "./pages/PublicAnnexSign";
import SGSST from "./pages/SGSST";
import SGSSTSurveyDetail from "./pages/SGSSTSurveyDetail";
import Induction from "./pages/Induction";
import ResumeBank from "./pages/ResumeBank";
import RegisterEmployeeDevice from "./pages/RegisterEmployeeDevice";
import Marcacion from "./pages/Marcacion";
import NovedadesAsistencia from "./pages/NovedadesAsistencia";
import Monitoreo from "./pages/Monitoreo";
import CierreAsistencia from "./pages/CierreAsistencia";
import PresenciaCheck from "./pages/PresenciaCheck";
import ClientePortal from "./pages/ClientePortal";
import ChecklistTurno from "./pages/ChecklistTurno";
import EmpleadoPortal from "./pages/EmpleadoPortal";
import { SpecialModeProvider } from "./contexts/special-mode";
import DianConfig from "./pages/facturacion/DianConfig";
import HabilitacionDian from "./pages/facturacion/HabilitacionDian";
import BillingConcepts from "./pages/facturacion/BillingConcepts";
import Invoices from "./pages/facturacion/Invoices";
import Cartera from "./pages/facturacion/Cartera";
import Pagos from "./pages/facturacion/Pagos";
import Costeo from "./pages/facturacion/Costeo";
import NominaElectronica from "./pages/facturacion/NominaElectronica";
import HomologacionConceptos from "./pages/facturacion/HomologacionConceptos";
import Cobranza from "./pages/facturacion/Cobranza";
import Tableros from "./pages/facturacion/Tableros";

export const routers = [
  {
    path: "/login",
    name: "login",
    element: <Login />,
  },
  {
    path: "/cotizacion/:token",
    name: "public-quote-sign",
    element: <PublicQuoteSign />,
  },
  {
    path: "/firma-contrato/:token",
    name: "public-employee-contract-sign",
    element: <PublicEmployeeContractSign />,
  },
  {
    path: "/firma-renuncia/:token",
    name: "public-resignation-sign",
    element: <PublicResignationSign />,
  },
  {
    path: "/firma-cliente/:token",
    name: "public-client-contract-sign",
    element: <PublicClientContractSign />,
  },
  {
    path: "/firma-dotacion/:token",
    name: "public-uniform-delivery-sign",
    element: <PublicUniformDeliverySign />,
  },
  {
    path: "/firma-plan-cliente/:token",
    name: "public-work-plan-client-sign",
    element: <PublicWorkPlanSign mode="client" />,
  },
  {
    path: "/firma-plan-empleado/:token",
    name: "public-work-plan-employee-sign",
    element: <PublicWorkPlanSign mode="employee" />,
  },
  {
    path: "/encuesta/:token",
    name: "public-survey-answer",
    element: <PublicSurveyAnswer />,
  },
  {
    path: "/encuesta-sgsst/compartida/:shareToken",
    name: "public-sgsst-survey-shared",
    element: <PublicSGSTSurveyAnswer />,
  },
  {
    path: "/firma-anexo/:token",
    name: "public-annex-sign",
    element: <PublicAnnexSign />,
  },
  {
    path: "/encuesta-sgsst/:token",
    name: "public-sgsst-survey-answer",
    element: <PublicSGSTSurveyAnswer />,
  },
  {
    path: "/registrar-celular/:token",
    name: "register-employee-device",
    element: <RegisterEmployeeDevice />,
  },
  {
    path: "/m/:token",
    name: "marcacion",
    element: <Marcacion />,
  },
  {
    path: "/presencia/:token",
    name: "presencia-check",
    element: <PresenciaCheck />,
  },
  {
    path: "/portal/:token",
    name: "cliente-portal",
    element: <ClientePortal />,
  },
  {
    path: "/checklist/:token",
    name: "checklist-turno",
    element: <ChecklistTurno />,
  },
  {
    path: "/empleado/:token",
    name: "empleado-portal",
    element: <EmpleadoPortal />,
  },
  {
    path: "/",
    name: "app",
    element: <AppLayout />,
    children: [
      { index: true, name: "dashboard", element: <Dashboard /> },
      {
        path: "empleados",
        name: "employees",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="personal" submoduleKey="empleados">
            <Employees />
          </RoleGuard>
        ),
      },
      {
        path: "empleados/:id",
        name: "employee-record",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="personal" submoduleKey="empleados">
            <EmployeeRecord />
          </RoleGuard>
        ),
      },
      {
        path: "empleados/contratos",
        name: "employee-contracts",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <EmployeeContracts />
          </RoleGuard>
        ),
      },
      {
        path: "empleados/hojas-de-vida",
        name: "resume-bank",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal" submoduleKey="banco_hojas_vida">
            <ResumeBank />
          </RoleGuard>
        ),
      },
      {
        path: "empleados/contratos/:id",
        name: "employee-contract-detail",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <EmployeeContractDetail />
          </RoleGuard>
        ),
      },
      {
        path: "plan-trabajo",
        name: "work-plans",
        element: (
          <RoleGuard allow={["admin", "coordinador_rrhh", "supervisor", "director_operativo"]} moduleKey="operacion" submoduleKey="plan_trabajo">
            <WorkPlans />
          </RoleGuard>
        ),
      },
      {
        path: "empleados/solicitudes-personal",
        name: "personnel-requests",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="operacion" submoduleKey="solicitudes_personal">
            <PersonnelRequests />
          </RoleGuard>
        ),
      },
      {
        path: "clientes",
        name: "clients",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios" submoduleKey="clientes">
            <Clients />
          </RoleGuard>
        ),
      },
      {
        path: "clientes/:id",
        name: "client-record",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios" submoduleKey="clientes">
            <ClientRecord />
          </RoleGuard>
        ),
      },
      {
        path: "clientes/contratos",
        name: "client-contracts",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios" submoduleKey="contratos">
            <ClientContracts />
          </RoleGuard>
        ),
      },
      {
        path: "bitacora",
        name: "logbook",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="operacion"
            submoduleKey="bitacora"
          >
            <Logbook />
          </RoleGuard>
        ),
      },
      {
        path: "prefacturacion",
        name: "proforma-billing",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh"]}
            moduleKey="operacion"
            submoduleKey="prefacturacion"
          >
            <ProformaBilling />
          </RoleGuard>
        ),
      },
      {
        path: "sgsst/encuestas",
        name: "sgsst",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}
            moduleKey="sgsst"
            submoduleKey="encuestas"
          >
            <SGSST />
          </RoleGuard>
        ),
      },
      {
        path: "sgsst/encuestas/:id",
        name: "sgsst-detail",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}
            moduleKey="sgsst"
            submoduleKey="encuestas"
          >
            <SGSSTSurveyDetail />
          </RoleGuard>
        ),
      },
      {
        path: "sgsst/induccion",
        name: "induction",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}
            moduleKey="sgsst"
            submoduleKey="induccion"
          >
            <Induction />
          </RoleGuard>
        ),
      },
      {
        path: "cotizaciones",
        name: "quotes",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="negocios">
            <Quotes />
          </RoleGuard>
        ),
      },
      {
        path: "cotizaciones/:id",
        name: "quote-detail",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="negocios">
            <QuoteDetail />
          </RoleGuard>
        ),
      },
      {
        path: "fidelizacion",
        name: "loyalty",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios">
            <Loyalty />
          </RoleGuard>
        ),
      },
      {
        path: "fidelizacion/:id",
        name: "loyalty-plan-detail",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios">
            <LoyaltyPlanDetail />
          </RoleGuard>
        ),
      },
      {
        path: "nomina/turnos",
        name: "shift-schedule",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="nomina"
          >
            <ShiftSchedule />
          </RoleGuard>
        ),
      },
      {
        path: "nomina/liquidacion",
        name: "payroll-runs",
        element: (
          <RoleGuard allow={["admin", "coordinador_rrhh"]} moduleKey="nomina" submoduleKey="liquidacion">
            <PayrollRuns />
          </RoleGuard>
        ),
      },
      {
        path: "nomina/reporte-pago-banco",
        name: "reporte-pago-banco",
        element: (
          <RoleGuard allow={["admin", "coordinador_rrhh", "director_operativo"]} moduleKey="nomina" submoduleKey="reporte_pago_banco">
            <ReportePagoBanco />
          </RoleGuard>
        ),
      },
      {
        path: "nomina/nomina-electronica",
        name: "nomina-electronica",
        element: (
          <RoleGuard allow={["admin", "aprobador_nomina", "coordinador_rrhh", "contador", "gerencia"]} moduleKey="nomina" submoduleKey="nomina_electronica">
            <NominaElectronica />
          </RoleGuard>
        ),
      },
      {
        path: "nomina/homologacion",
        name: "homologacion",
        element: (
          <RoleGuard allow={["admin", "aprobador_nomina", "coordinador_rrhh"]} moduleKey="nomina" submoduleKey="homologacion">
            <HomologacionConceptos />
          </RoleGuard>
        ),
      },
      {
        path: "novedades",
        name: "payroll",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="nomina"
          >
            <Payroll />
          </RoleGuard>
        ),
      },
      {
        path: "dotacion",
        name: "uniform-deliveries",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="personal"
            submoduleKey="dotacion"
          >
            <UniformDeliveries />
          </RoleGuard>
        ),
      },
      {
        path: "marcaciones",
        name: "attendance",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="operacion"
            submoduleKey="marcaciones"
          >
            <Attendance />
          </RoleGuard>
        ),
      },
      {
        path: "asistencia/novedades",
        name: "novedades-asistencia",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}
            moduleKey="operacion"
            submoduleKey="novedades_asistencia"
          >
            <NovedadesAsistencia />
          </RoleGuard>
        ),
      },
      {
        path: "asistencia/monitoreo",
        name: "monitoreo",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}
            moduleKey="operacion"
            submoduleKey="monitoreo"
          >
            <Monitoreo />
          </RoleGuard>
        ),
      },
      {
        path: "asistencia/cierre",
        name: "cierre-asistencia",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh"]}
            moduleKey="operacion"
            submoduleKey="cierre_asistencia"
          >
            <CierreAsistencia />
          </RoleGuard>
        ),
      },
      {
        path: "memorandos",
        name: "memos",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="personal"
            submoduleKey="memorandos"
          >
            <Memos />
          </RoleGuard>
        ),
      },
      {
        path: "permisos",
        name: "permission-requests",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="nomina"
          >
            <PermissionRequests />
          </RoleGuard>
        ),
      },
      {
        path: "tablas-maestras",
        name: "master-data",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "contador", "admin_maestras", "facturador"]} moduleKey="tablas_maestras" submoduleKey="tablas_maestras">
            <MasterData />
          </RoleGuard>
        ),
      },
      {
        path: "reportes",
        name: "reports",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="reportes">
            <Reports />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/configuracion-dian",
        name: "dian-config",
        element: (
          <RoleGuard allow={["admin"]} moduleKey="facturacion" submoduleKey="config_dian">
            <DianConfig />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/habilitacion-dian",
        name: "habilitacion-dian",
        element: (
          <RoleGuard allow={["admin"]} moduleKey="facturacion" submoduleKey="habilitacion_dian">
            <HabilitacionDian />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/conceptos",
        name: "billing-concepts",
        element: (
          <RoleGuard allow={["admin", "facturador", "contador", "admin_maestras", "director_operativo"]} moduleKey="facturacion" submoduleKey="conceptos">
            <BillingConcepts />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/facturas",
        name: "invoices",
        element: (
          <RoleGuard allow={["admin", "facturador", "contador", "director_operativo", "gerencia"]} moduleKey="facturacion" submoduleKey="facturas">
            <Invoices />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/cartera",
        name: "cartera",
        element: (
          <RoleGuard allow={["admin", "contador", "tesoreria", "gestor_cobranza", "gerencia", "director_operativo"]} moduleKey="facturacion" submoduleKey="cartera">
            <Cartera />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/cobranza",
        name: "cobranza",
        element: (
          <RoleGuard allow={["admin", "gestor_cobranza", "contador", "gerencia"]} moduleKey="facturacion" submoduleKey="cobranza">
            <Cobranza />
          </RoleGuard>
        ),
      },
      {
        path: "tableros",
        name: "tableros",
        element: (
          <RoleGuard allow={["admin", "gerencia", "contador", "director_operativo"]} moduleKey="facturacion" submoduleKey="facturas">
            <Tableros />
          </RoleGuard>
        ),
      },
      {
        path: "facturacion/pagos",
        name: "pagos",
        element: (
          <RoleGuard allow={["admin", "tesoreria", "contador", "director_operativo"]} moduleKey="facturacion" submoduleKey="pagos">
            <Pagos />
          </RoleGuard>
        ),
      },
      {
        path: "costeo",
        name: "costeo",
        element: (
          <RoleGuard allow={["admin", "costos", "contador", "gerencia", "director_operativo"]} moduleKey="costeo" submoduleKey="hoja_costeo">
            <Costeo />
          </RoleGuard>
        ),
      },
      {
        path: "balanced-scorecard",
        name: "balanced-scorecard",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "gerencia"]} moduleKey="scorecard">
            <BalancedScorecard />
          </RoleGuard>
        ),
      },
      {
        path: "balanced-scorecard/analisis-gerencial",
        name: "analisis-gerencial",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "gerencia", "supervisor"]} moduleKey="scorecard">
            <GerencialAnalisis />
          </RoleGuard>
        ),
      },
      {
        path: "entrevistas",
        name: "interviews",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <Interviews />
          </RoleGuard>
        ),
      },
      {
        path: "entrevistas/:id",
        name: "interview-detail",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <InterviewDetail />
          </RoleGuard>
        ),
      },
      {
        path: "usuarios",
        name: "users",
        element: (
          <RoleGuard allow={["admin"]} moduleKey="usuarios">
            <Users />
          </RoleGuard>
        ),
      },
      {
        path: "auditoria",
        name: "audit-log",
        element: (
          <RoleGuard allow={["admin"]} moduleKey="usuarios">
            <AuditLog />
          </RoleGuard>
        ),
      },
      // --- Módulo Empresas especial (mismas páginas, filtradas por is_special) ---
      {
        path: "especial/clientes",
        name: "special-clients",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios" submoduleKey="clientes">
            <SpecialModeProvider><Clients /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/clientes/:id",
        name: "special-client-record",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios" submoduleKey="clientes">
            <SpecialModeProvider><ClientRecord /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/empleados",
        name: "special-employees",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="personal" submoduleKey="empleados">
            <SpecialModeProvider><Employees /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/empleados/:id",
        name: "special-employee-record",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="personal" submoduleKey="empleados">
            <SpecialModeProvider><EmployeeRecord /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/entrevistas",
        name: "special-interviews",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <SpecialModeProvider><Interviews /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/entrevistas/:id",
        name: "special-interview-detail",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <SpecialModeProvider><InterviewDetail /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/dotacion",
        name: "special-uniform-deliveries",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]} moduleKey="personal" submoduleKey="dotacion">
            <SpecialModeProvider><UniformDeliveries /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/empleados/contratos",
        name: "special-employee-contracts",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <SpecialModeProvider><EmployeeContracts /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/empleados/contratos/:id",
        name: "special-employee-contract-detail",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="personal">
            <SpecialModeProvider><EmployeeContractDetail /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/memorandos",
        name: "special-memos",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]} moduleKey="personal" submoduleKey="memorandos">
            <SpecialModeProvider><Memos /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/plan-trabajo",
        name: "special-work-plans",
        element: (
          <RoleGuard allow={["admin", "coordinador_rrhh", "supervisor", "director_operativo"]} moduleKey="operacion" submoduleKey="plan_trabajo">
            <SpecialModeProvider><WorkPlans /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/bitacora",
        name: "special-logbook",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]} moduleKey="operacion" submoduleKey="bitacora">
            <SpecialModeProvider><Logbook /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/marcaciones",
        name: "special-attendance",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]} moduleKey="operacion" submoduleKey="marcaciones">
            <SpecialModeProvider><Attendance /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/asistencia/novedades",
        name: "special-novedades-asistencia",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="operacion" submoduleKey="novedades_asistencia">
            <SpecialModeProvider><NovedadesAsistencia /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/asistencia/monitoreo",
        name: "special-monitoreo",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="operacion" submoduleKey="monitoreo">
            <SpecialModeProvider><Monitoreo /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/asistencia/cierre",
        name: "special-cierre-asistencia",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="operacion" submoduleKey="cierre_asistencia">
            <SpecialModeProvider><CierreAsistencia /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/empleados/solicitudes-personal",
        name: "special-personnel-requests",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="operacion" submoduleKey="solicitudes_personal">
            <SpecialModeProvider><PersonnelRequests /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/novedades",
        name: "special-payroll",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]} moduleKey="nomina">
            <SpecialModeProvider><Payroll /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
      {
        path: "especial/reportes",
        name: "special-reports",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="reportes">
            <SpecialModeProvider><Reports /></SpecialModeProvider>
          </RoleGuard>
        ),
      },
    ],
  },
  /* ADD ALL CUSTOM ROUTES ABOVE THE CATCH-ALL "*" ROUTE */
  {
    path: "*",
    name: "404",
    element: <NotFound />,
  },
];

declare global {
  interface Window {
    __routers__: typeof routers;
  }
}

window.__routers__ = routers;
