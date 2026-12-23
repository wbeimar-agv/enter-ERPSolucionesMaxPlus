import { useEffect } from "react";
import { NavLink, Outlet, Navigate, useLocation } from "react-router-dom";
import {
  Activity,
  LayoutDashboard,
  Users,
  Briefcase,
  Building2,
  CalendarRange,
  ClipboardList,
  CalendarCheck,
  BarChart3,
  TrendingUp,
  ShieldCheck,
  LogOut,
  Loader2,
  Database,
  Shirt,
  ScrollText,
  ClipboardCheck,
  IdCard,
  Wallet,
  Calculator,
  ChevronRight,
  FileSpreadsheet,
  HeartHandshake,
  ClipboardSignature,
  History,
  FileSignature,
  UserPlus,
  ScanLine,
  NotebookPen,
  HardHat,
  FolderOpen,
  Receipt,
  Gauge,
  AlertTriangle,
  Radar,
  FileBarChart,
  Star,
  ReceiptText,
  Tags,
  Scale,
  HandCoins,
  PhoneCall,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useCompanyProfile } from "@/hooks/use-company-profile";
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
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ROLE_LABELS, type AppRole, type ModuleKey } from "@/lib/types";
import { canViewModule, canViewSubmodule, hasCustomModuleConfig } from "@/lib/access";

type LinkItem = {
  type: "link";
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: AppRole[];
  moduleAccent?: boolean;
  /** Color Tailwind del texto e ícono en el menú para distinguir la sección. */
  navColor?: string;
  /** Clave del submódulo (para filtrar por `canViewSubmodule`). */
  key?: string;
};

type GroupItem = {
  type: "group";
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  /** Color Tailwind del texto e ícono en el menú para distinguir la sección. */
  navColor?: string;
  children: LinkItem[];
};

type NavEntry = (LinkItem | GroupItem) & { moduleKey: ModuleKey; submoduleKey?: string };

const NAV_ENTRIES: NavEntry[] = [
  {
    type: "link",
    moduleKey: "dashboard",
    to: "/",
    label: "Panel principal",
    icon: LayoutDashboard,
    navColor: "text-sky-400",
    roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
  },
  {
    type: "group",
    moduleKey: "negocios",
    key: "negocios",
    label: "Negocios",
    icon: Briefcase,
    children: [
      {
        type: "link",
        key: "clientes",
        to: "/clientes",
        label: "Clientes",
        icon: Building2,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "cotizaciones",
        to: "/cotizaciones",
        label: "Cotizaciones",
        icon: FileSpreadsheet,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "fidelizacion",
        to: "/fidelizacion",
        label: "Fidelización",
        icon: HeartHandshake,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "contratos",
        to: "/clientes/contratos",
        label: "Contratos",
        icon: FileSignature,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "personal",
    key: "personal",
    label: "Personal",
    icon: Users,
    children: [
      {
        type: "link",
        key: "entrevistas",
        to: "/entrevistas",
        label: "Entrevistas",
        icon: ClipboardCheck,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "empleados",
        to: "/empleados",
        label: "Empleados",
        icon: IdCard,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "dotacion",
        to: "/dotacion",
        label: "Dotación",
        icon: Shirt,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "contratos",
        to: "/empleados/contratos",
        label: "Contratos",
        icon: FileSignature,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "memorandos",
        to: "/memorandos",
        label: "Memorandos",
        icon: ScrollText,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "banco_hojas_vida",
        to: "/empleados/hojas-de-vida",
        label: "Banco CV",
        icon: FolderOpen,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "operacion",
    key: "operacion",
    label: "Operación",
    icon: Activity,
    children: [
      {
        type: "link",
        key: "plan_trabajo",
        to: "/plan-trabajo",
        label: "Plan de trabajo",
        icon: CalendarCheck,
        roles: ["admin", "coordinador_rrhh", "supervisor", "director_operativo"],
      },
      {
        type: "link",
        key: "bitacora",
        to: "/bitacora",
        label: "Bitácora",
        icon: NotebookPen,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "marcaciones",
        to: "/marcaciones",
        label: "Marcaciones",
        icon: ScanLine,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "novedades_asistencia",
        to: "/asistencia/novedades",
        label: "Novedades asistencia",
        icon: AlertTriangle,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "monitoreo",
        to: "/asistencia/monitoreo",
        label: "Monitoreo en vivo",
        icon: Radar,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "cierre_asistencia",
        to: "/asistencia/cierre",
        label: "Cierre e informes",
        icon: FileBarChart,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "prefacturacion",
        to: "/prefacturacion",
        label: "Prefacturación",
        icon: Receipt,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "solicitudes_personal",
        to: "/empleados/solicitudes-personal",
        label: "Solicitud de personal",
        icon: UserPlus,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "sgsst",
    key: "sgsst",
    label: "SGSST",
    icon: HardHat,
    children: [
      {
        type: "link",
        key: "encuestas",
        to: "/sgsst/encuestas",
        label: "Encuestas",
        icon: ClipboardList,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "induccion",
        to: "/sgsst/induccion",
        label: "Inducción",
        icon: HardHat,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "nomina",
    key: "nomina",
    label: "Nómina",
    icon: Wallet,
    children: [
      {
        type: "link",
        key: "turnos",
        to: "/nomina/turnos",
        label: "Turnos",
        icon: CalendarRange,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "novedades",
        to: "/novedades",
        label: "Novedades",
        icon: ClipboardList,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "liquidacion",
        to: "/nomina/liquidacion",
        label: "Liquidación",
        icon: Calculator,
        roles: ["admin", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "reporte_pago_banco",
        to: "/nomina/reporte-pago-banco",
        label: "Reporte pago/banco",
        icon: Wallet,
        roles: ["admin", "coordinador_rrhh", "director_operativo"],
      },
      {
        type: "link",
        key: "nomina_electronica",
        to: "/nomina/nomina-electronica",
        label: "Nómina electrónica",
        icon: ReceiptText,
        roles: ["admin", "aprobador_nomina", "coordinador_rrhh", "contador", "gerencia"],
      },
      {
        type: "link",
        key: "homologacion",
        to: "/nomina/homologacion",
        label: "Homologación DIAN",
        icon: Tags,
        roles: ["admin", "aprobador_nomina", "coordinador_rrhh"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "facturacion",
    key: "facturacion",
    label: "Facturación",
    icon: ReceiptText,
    children: [
      {
        type: "link",
        key: "facturas",
        to: "/facturacion/facturas",
        label: "Facturas",
        icon: ReceiptText,
        roles: ["admin", "facturador", "contador", "director_operativo", "gerencia"],
      },
      {
        type: "link",
        key: "cartera",
        to: "/facturacion/cartera",
        label: "Cartera",
        icon: Scale,
        roles: ["admin", "contador", "tesoreria", "gestor_cobranza", "gerencia", "director_operativo"],
      },
      {
        type: "link",
        key: "cobranza",
        to: "/facturacion/cobranza",
        label: "Cobranza",
        icon: PhoneCall,
        roles: ["admin", "gestor_cobranza", "contador", "gerencia"],
      },
      {
        type: "link",
        key: "pagos",
        to: "/facturacion/pagos",
        label: "Pagos",
        icon: HandCoins,
        roles: ["admin", "tesoreria", "contador", "director_operativo"],
      },
      {
        type: "link",
        key: "tableros",
        to: "/tableros",
        label: "Tableros",
        icon: Gauge,
        roles: ["admin", "gerencia", "contador", "director_operativo"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "costeo",
    key: "costeo",
    label: "Costeo",
    icon: Calculator,
    children: [
      {
        type: "link",
        key: "hoja_costeo",
        to: "/costeo",
        label: "Costeo por cargo",
        icon: Calculator,
        roles: ["admin", "costos", "contador", "gerencia", "director_operativo"],
      },
    ],
  },
  {
    type: "link",
    moduleKey: "reportes",
    to: "/reportes",
    label: "Reportes",
    icon: BarChart3,
    roles: ["admin", "director_operativo", "coordinador_rrhh"],
  },
  {
    type: "group",
    moduleKey: "scorecard",
    key: "scorecard",
    label: "Balanced Scorecard",
    icon: Gauge,
    navColor: "text-violet-400",
    children: [
      {
        type: "link",
        moduleKey: "scorecard",
        to: "/balanced-scorecard",
        label: "Tablero BSC",
        icon: Gauge,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "gerencia"],
      },
      {
        type: "link",
        moduleKey: "scorecard",
        to: "/balanced-scorecard/analisis-gerencial",
        label: "Análisis Gerencial",
        icon: TrendingUp,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "gerencia", "supervisor"],
      },
    ],
  },
  {
    type: "link",
    moduleKey: "tablas_maestras",
    submoduleKey: "tablas_maestras",
    to: "/tablas-maestras",
    label: "Tablas maestras",
    icon: Database,
    navColor: "text-emerald-400",
    roles: ["admin", "director_operativo", "coordinador_rrhh", "contador", "admin_maestras", "facturador"],
  },
  {
    type: "group",
    moduleKey: "usuarios",
    key: "usuarios",
    label: "Usuarios y accesos",
    icon: ShieldCheck,
    navColor: "text-amber-400",
    children: [
      {
        type: "link",
        key: "usuarios",
        to: "/usuarios",
        label: "Usuarios",
        icon: ShieldCheck,
        roles: ["admin"],
      },
      {
        type: "link",
        key: "auditoria",
        to: "/auditoria",
        label: "Log de auditoría",
        icon: History,
        roles: ["admin"],
      },
    ],
  },
  {
    type: "group",
    moduleKey: "empresas_especial",
    key: "empresas_especial",
    label: "Empresas especial",
    icon: Star,
    navColor: "text-rose-400",
    children: [
      {
        type: "link",
        key: "clientes",
        to: "/especial/clientes",
        label: "Clientes especial",
        icon: Building2,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "empleados",
        to: "/especial/empleados",
        label: "Empleados especial",
        icon: IdCard,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "entrevistas",
        to: "/especial/entrevistas",
        label: "Entrevistas especial",
        icon: ClipboardCheck,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "dotacion",
        to: "/especial/dotacion",
        label: "Dotación especial",
        icon: Shirt,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "contratos",
        to: "/especial/empleados/contratos",
        label: "Contratos especial",
        icon: FileSignature,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "memorandos",
        to: "/especial/memorandos",
        label: "Memorandos especial",
        icon: ScrollText,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "plan_trabajo",
        to: "/especial/plan-trabajo",
        label: "Plan de trabajo",
        icon: CalendarCheck,
        roles: ["admin", "coordinador_rrhh", "supervisor", "director_operativo"],
      },
      {
        type: "link",
        key: "bitacora",
        to: "/especial/bitacora",
        label: "Bitácora",
        icon: NotebookPen,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "marcaciones",
        to: "/especial/marcaciones",
        label: "Marcaciones",
        icon: ScanLine,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "novedades_asistencia",
        to: "/especial/asistencia/novedades",
        label: "Novedades asistencia",
        icon: AlertTriangle,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "monitoreo",
        to: "/especial/asistencia/monitoreo",
        label: "Monitoreo en vivo",
        icon: Radar,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor"],
      },
      {
        type: "link",
        key: "cierre_asistencia",
        to: "/especial/asistencia/cierre",
        label: "Cierre e informes",
        icon: FileBarChart,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "solicitudes_personal",
        to: "/especial/empleados/solicitudes-personal",
        label: "Solicitud de personal",
        icon: UserPlus,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
      {
        type: "link",
        key: "novedades",
        to: "/especial/novedades",
        label: "Novedades",
        icon: ClipboardList,
        roles: ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"],
      },
      {
        type: "link",
        key: "reportes",
        to: "/especial/reportes",
        label: "Reportes especial",
        icon: BarChart3,
        roles: ["admin", "director_operativo", "coordinador_rrhh"],
      },
    ],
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
  const { companyProfile } = useCompanyProfile();
  const location = useLocation();

  // Favicon dinámico: usa el logo de la empresa (tabla company_profile).
  useEffect(() => {
    if (!companyProfile?.logo_url) return;
    const iconTypes: { rel: string; sizes?: string }[] = [
      { rel: "icon" },
      { rel: "apple-touch-icon" },
    ];
    for (const { rel, sizes } of iconTypes) {
      let link = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
      if (!link) {
        link = document.createElement("link");
        link.rel = rel;
        document.head.appendChild(link);
      }
      link.href = companyProfile.logo_url;
      if (sizes) link.sizes = sizes;
    }
  }, [companyProfile?.logo_url]);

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

  // Si el usuario tiene rol personalizado o perfil de acceso, la autoridad para
  // ver módulos es la configuración de módulos, no el rol base del sistema.
  const useModuleConfig = hasCustomModuleConfig(profile);

  const visibleEntries = NAV_ENTRIES.filter((entry) => canViewModule(profile, entry.moduleKey))
    .map((entry) => {
      if (entry.type === "link") {
        if (!useModuleConfig && !entry.roles.includes(profile.role)) return null;
        return canViewSubmodule(profile, entry.moduleKey, entry.submoduleKey) ? entry : null;
      }
      const children = entry.children.filter(
        (child) =>
          (useModuleConfig || child.roles.includes(profile.role)) &&
          canViewSubmodule(profile, entry.moduleKey, child.key)
      );
      return children.length > 0 ? { ...entry, children } : null;
    })
    .filter((entry): entry is NavEntry => entry !== null);

  return (
    <SidebarProvider>
      <Sidebar collapsible="icon">
        <SidebarHeader className="gap-0 px-3 pt-3">
          <div className="flex items-center gap-2 px-1 pb-2 group-data-[collapsible=icon]:justify-center">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-sidebar-primary text-sidebar-primary-foreground">
              {companyProfile?.logo_url ? (
                <img
                  src={companyProfile.logo_url}
                  alt={companyProfile.legal_name ?? "Logo"}
                  className="h-full w-full object-cover"
                  crossOrigin="anonymous"
                />
              ) : (
                <ShieldCheck className="h-4 w-4" />
              )}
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
                {visibleEntries.map((entry) => {
                  if (entry.type === "link") {
                    return (
                      <SidebarMenuItem key={entry.to}>
                        <SidebarMenuButton asChild tooltip={entry.label}>
                          <NavLink
                            to={entry.to}
                            end={entry.to === "/"}
                            className={({ isActive }) =>
                              isActive ? "data-[active=true]:bg-sidebar-accent" : ""
                            }
                          >
                            {({ isActive }) => (
                              <span
                                data-active={isActive}
                                className="flex w-full items-center gap-2 data-[active=true]:font-medium"
                              >
                                <entry.icon className={`h-4 w-4 ${entry.navColor ?? ""}`} />
                                <span className={entry.navColor}>{entry.label}</span>
                              </span>
                            )}
                          </NavLink>
                        </SidebarMenuButton>
                      </SidebarMenuItem>
                    );
                  }

                  const isGroupActive = entry.children.some((child) =>
                    child.to === "/" ? location.pathname === "/" : location.pathname.startsWith(child.to)
                  );

                  return (
                    <Collapsible key={entry.key} defaultOpen={isGroupActive} className="group/collapsible">
                      <SidebarMenuItem>
                        <CollapsibleTrigger asChild>
                          <SidebarMenuButton tooltip={entry.label}>
                            <entry.icon className={`h-4 w-4 ${entry.navColor ?? ""}`} />
                            <span className={entry.navColor}>{entry.label}</span>
                            <ChevronRight
                              className={`ml-auto h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-90 ${entry.navColor ?? ""}`}
                            />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                        <CollapsibleContent>
                          <SidebarMenuSub>
                            {entry.children.map((child) => {
                              const navColor = child.navColor ?? entry.navColor ?? "";
                              return (
                                <SidebarMenuSubItem key={child.to}>
                                  <SidebarMenuSubButton asChild>
                                    <NavLink
                                      to={child.to}
                                      className={({ isActive }) =>
                                        isActive ? "data-[active=true]:bg-sidebar-accent" : ""
                                      }
                                    >
                                      {({ isActive }) => (
                                        <span
                                          data-active={isActive}
                                          className="flex w-full items-center gap-2 data-[active=true]:font-medium"
                                        >
                                          <child.icon className={`h-4 w-4 ${navColor}`} />
                                          <span className={navColor}>{child.label}</span>
                                        </span>
                                      )}
                                    </NavLink>
                                  </SidebarMenuSubButton>
                                </SidebarMenuSubItem>
                              );
                            })}
                          </SidebarMenuSub>
                        </CollapsibleContent>
                      </SidebarMenuItem>
                    </Collapsible>
                  );
                })}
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
