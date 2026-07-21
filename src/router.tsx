import AppLayout from "./components/layout/app-layout";
import RoleGuard from "./components/layout/role-guard";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import EmployeeRecord from "./pages/EmployeeRecord";
import Clients from "./pages/Clients";
import Assignments from "./pages/Assignments";
import Payroll from "./pages/Payroll";
import UniformDeliveries from "./pages/UniformDeliveries";
import Memos from "./pages/Memos";
import MasterData from "./pages/MasterData";
import Reports from "./pages/Reports";
import Interviews from "./pages/Interviews";
import InterviewDetail from "./pages/InterviewDetail";
import Users from "./pages/Users";
import NotFound from "./pages/NotFound";

export const routers = [
  {
    path: "/login",
    name: "login",
    element: <Login />,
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
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="personal">
            <Employees />
          </RoleGuard>
        ),
      },
      {
        path: "empleados/:id",
        name: "employee-record",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="personal">
            <EmployeeRecord />
          </RoleGuard>
        ),
      },
      {
        path: "clientes",
        name: "clients",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]} moduleKey="negocios">
            <Clients />
          </RoleGuard>
        ),
      },
      {
        path: "programacion",
        name: "assignments",
        element: (
          <RoleGuard
            allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"]}
            moduleKey="nomina"
          >
            <Assignments />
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
          >
            <UniformDeliveries />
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
          >
            <Memos />
          </RoleGuard>
        ),
      },
      {
        path: "tablas-maestras",
        name: "master-data",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]} moduleKey="tablas_maestras">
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
