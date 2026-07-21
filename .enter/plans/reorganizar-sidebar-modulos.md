# Plan: Reagrupar el menú lateral en módulos y submódulos

## Objetivo
Reestructurar `app-layout.tsx` (sidebar) para que los ítems de navegación queden agrupados jerárquicamente en módulos colapsables, en este orden de arriba a abajo:

1. **Panel principal** — ítem suelto, sin módulo (como hoy).
2. **Negocios** (módulo nuevo)
   - Clientes
3. **Personal** (módulo nuevo)
   - Entrevistas
   - Empleados
   - Dotación
   - Memorandos
4. **Nómina** (módulo nuevo)
   - Programación
   - Novedades *(renombrado desde "Novedades de nómina")*
5. **Reportes** — ítem suelto (sin submódulos).
6. **Tablas maestras** — ítem suelto.
7. **Usuarios y accesos** — ítem suelto.

No se crean páginas ni rutas nuevas; todas las rutas (`/clientes`, `/entrevistas`, `/empleados`, `/dotacion`, `/memorandos`, `/programacion`, `/novedades`, `/reportes`, `/tablas-maestras`, `/usuarios`) y sus permisos por rol permanecen exactamente iguales. Solo cambia la organización visual del menú y la etiqueta "Novedades de nómina" → "Novedades" (donde aparezca en la UI, ej. título de página `Payroll.tsx`, no en las rutas).

## Cambios técnicos

**`src/components/layout/app-layout.tsx`**
- Reemplazar el arreglo plano `NAV_ITEMS` por una estructura mixta: ítems sueltos (`{ type: "link", ... }`) e ítems de módulo (`{ type: "group", key, label, icon, children: [...] }`).
- Cada módulo se renderiza con `Collapsible` (de `@/components/ui/collapsible`, ya instalado) + `SidebarMenuButton` como disparador (ícono, etiqueta, chevron que rota) + `SidebarMenuSub`/`SidebarMenuSubItem`/`SidebarMenuSubButton` (ya existen en `sidebar.tsx`) para los hijos, reutilizando `NavLink` para cada submódulo igual que ahora.
- Filtrado por rol: cada hijo del módulo se filtra individualmente por `roles.includes(profile.role)`; si un módulo queda sin hijos visibles para el rol actual, el módulo completo se oculta.
- El módulo se muestra expandido por defecto si la ruta activa actual pertenece a uno de sus hijos (usando `useLocation`).
- Nuevos íconos para evitar duplicados: módulo "Negocios" → `Briefcase`; módulo "Personal" → `Users` (el hijo "Empleados" pasa a usar `IdCard`); módulo "Nómina" → `Wallet`. Los íconos ya existentes de Clientes (`Building2`), Entrevistas (`ClipboardCheck`), Dotación (`Shirt`), Memorandos (`ScrollText`), Programación (`CalendarClock`) y Novedades (`ClipboardList`) se conservan en sus submódulos.

**`src/pages/Payroll.tsx`**
- Cambiar el título visible "Novedades de nómina" por "Novedades" (el título "Mis novedades" para empleados queda igual).

## Archivos a modificar
- `src/components/layout/app-layout.tsx` (reestructuración completa del menú)
- `src/pages/Payroll.tsx` (renombrar título de página)

## Fuera de alcance
- No se tocan rutas, permisos de `RoleGuard`, ni el plan en curso de "Perfiles de acceso configurables + Auditoría" (`perfiles-acceso-auditoria.md`) — son tareas independientes.
