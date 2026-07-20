import AppLayout from "./components/layout/app-layout";
import RoleGuard from "./components/layout/role-guard";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Employees from "./pages/Employees";
import Clients from "./pages/Clients";
import Assignments from "./pages/Assignments";
import Payroll from "./pages/Payroll";
import Reports from "./pages/Reports";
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
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}>
            <Employees />
          </RoleGuard>
        ),
      },
      {
        path: "clientes",
        name: "clients",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh", "supervisor"]}>
            <Clients />
          </RoleGuard>
        ),
      },
      {
        path: "programacion",
        name: "assignments",
        element: <Assignments />,
      },
      {
        path: "novedades",
        name: "payroll",
        element: <Payroll />,
      },
      {
        path: "reportes",
        name: "reports",
        element: (
          <RoleGuard allow={["admin", "director_operativo", "coordinador_rrhh"]}>
            <Reports />
          </RoleGuard>
        ),
      },
      {
        path: "usuarios",
        name: "users",
        element: (
          <RoleGuard allow={["admin"]}>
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
