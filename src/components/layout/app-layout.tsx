import { NavLink, Outlet, Navigate } from "react-router-dom";
import {
  LayoutDashboard,
  Users,
  Building2,
  CalendarClock,
  ClipboardList,
  BarChart3,
  ShieldCheck,
  LogOut,
  Loader2,
  Database,
  Shirt,
  ScrollText,
  ClipboardCheck,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ROLE_LABELS, type AppRole } from "@/lib/types";

type NavItem = {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
  moduleAccent?: boolean;
};

const NAV_ITEMS: NavItem[] = [
  {
    to: "/",
    label: "Panel principal",
    icon: LayoutDashboard,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
  },
  {
    to: "/empleados",
    label: "Empleados",
    icon: Users,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
  },
  {
    to: "/clientes",
    label: "Clientes",
    icon: Building2,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
  },
  {
    to: "/programacion",
    label: "Programación",
    icon: CalendarClock,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
  },
  {
    to: "/novedades",
    label: "Novedades de nómina",
    icon: ClipboardList,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
  },
  {
    to: "/dotacion",
    label: "Dotación",
    icon: Shirt,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
    moduleAccent: true,
  },
  {
    to: "/memorandos",
    label: "Memorandos",
    icon: ScrollText,
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
    moduleAccent: true,
  },
  {
    to: "/tablas-maestras",
    label: "Tablas maestras",
    icon: Database,
    roles: ["admin", "director_operativo", "coordinador_rrhh"],
  },
  {
    to: "/reportes",
    label: "Reportes",
    icon: BarChart3,
    roles: ["admin", "director_operativo", "coordinador_rrhh"],
  },
  {
    to: "/entrevistas",
    label: "Entrevistas",
    icon: ClipboardCheck,
    roles: ["admin", "director_operativo", "coordinador_rrhh"],
    moduleAccent: true,
  },
  {
    to: "/usuarios",
    label: "Usuarios y accesos",
    icon: ShieldCheck,
    roles: ["admin"],
  },
];

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

const AppLayout = () => {
  const { session, profile, loading, signOut } = useAuth();

  if (loading) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!session) {
    return <Navigate to="/login" replace />;
  }

  if (!profile) {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-background text-center text-sm text-muted-foreground">
        No se encontró un perfil asociado a tu cuenta. Contacta al administrador.
      </div>
    );
  }

  const visibleItems = NAV_ITEMS.filter((item) => item.roles.includes(profile.role));

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="gap-0 px-3 pt-3">
          <div className="flex items-center gap-2 px-1 pb-2 group-data-[collapsible=icon]:justify-center">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div className="flex flex-col leading-tight group-data-[collapsible=icon]:hidden">
              <span className="font-display text-sm font-semibold text-sidebar-foreground">
                Personal en Misión
              </span>
              <span className="text-[11px] text-sidebar-foreground/60">Colombia</span>
            </div>
          </div>
        </SidebarHeader>
        <SidebarContent>
          <SidebarGroup>
            <SidebarGroupLabel>Navegación</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                {visibleItems.map((item) => (
                  <SidebarMenuItem key={item.to}>
                    <SidebarMenuButton asChild tooltip={item.label}>
                      <NavLink
                        to={item.to}
                        end={item.to === "/"}
                        className={({ isActive }) =>
                          isActive ? "data-[active=true]:bg-sidebar-accent" : ""
                        }
                      >
                        {({ isActive }) => (
                          <span
                            data-active={isActive}
                            className="flex w-full items-center gap-2 data-[active=true]:font-medium"
                          >
                            <item.icon className={`h-4 w-4 ${item.moduleAccent ? "text-module" : ""}`} />
                            <span>{item.label}</span>
                          </span>
                        )}
                      </NavLink>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
        </SidebarContent>
        <SidebarFooter className="gap-3 border-t border-sidebar-border px-3 py-3">
          <div className="flex items-center gap-2 group-data-[collapsible=icon]:justify-center">
            <Avatar className="h-8 w-8 shrink-0">
              <AvatarFallback className="bg-sidebar-accent text-sidebar-accent-foreground text-xs">
                {initialsOf(profile.full_name)}
              </AvatarFallback>
            </Avatar>
            <div className="flex min-w-0 flex-col leading-tight group-data-[collapsible=icon]:hidden">
              <span className="truncate text-sm font-medium text-sidebar-foreground">
                {profile.full_name}
              </span>
              <span className="truncate text-[11px] text-sidebar-foreground/60">
                {ROLE_LABELS[profile.role]}
              </span>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full justify-start gap-2 border-sidebar-border bg-transparent text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground group-data-[collapsible=icon]:justify-center"
            onClick={() => signOut()}
          >
            <LogOut className="h-4 w-4" />
            <span className="group-data-[collapsible=icon]:hidden">Cerrar sesión</span>
          </Button>
        </SidebarFooter>
      </Sidebar>
      <SidebarInset>
        <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-4">
          <SidebarTrigger />
          <div className="h-4 w-px bg-border" />
          <span className="text-sm text-muted-foreground">
            {ROLE_LABELS[profile.role]}
          </span>
        </header>
        <div className="flex-1 overflow-auto p-4 md:p-6">
          <Outlet />
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
};

export default AppLayout;
