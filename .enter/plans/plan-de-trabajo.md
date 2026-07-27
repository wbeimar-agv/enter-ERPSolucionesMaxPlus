# Mover Perfiles/Roles a Usuarios y accesos + acciones masivas en Cronograma maestro

## Contexto
1. Las tablas maestras "Perfiles" (`AccessProfilesPanel`) y "Roles" (`RolesPanel`) hoy viven como pestañas raíz de Tablas maestras. Se piden dentro del menú **"Usuarios y accesos"** (que ya existe con la página `Users.tsx`, ruta `/usuarios`, rol `admin`).
2. El **Cronograma** maestro (dentro de Tablas maestras → Empleados → Plan de trabajo → Cronograma, `schedule-panel.tsx`) debe tener la misma funcionalidad de acciones masivas ya creada para el Plan de trabajo del empleado: marcar todos los días en todas las actividades + aplicar una hora de inicio/fin a todas las actividades con el botón "Aplicar a todas las actividades". Esa funcionalidad ya es 100% genérica en `ActivityScheduleMatrix` vía la prop `enableBulkActions` (ya usada en `work-plan-editor-dialog.tsx`); solo falta pasarla en `schedule-panel.tsx`.

## Diseño

### A. Perfiles y Roles dentro de "Usuarios y accesos"
- **`src/pages/Users.tsx`**: se envuelve el contenido actual (tabla de usuarios) en un `Tabs` con 3 pestañas: **"Usuarios"** (contenido actual sin cambios), **"Perfiles"** (`AccessProfilesPanel`), **"Roles"** (`RolesPanel`) — mismo patrón visual que ya usa `MasterData.tsx` (`Tabs`/`TabsList`/`TabsTrigger`/`TabsContent`).
- **`src/pages/MasterData.tsx`**: se eliminan las pestañas raíz `perfiles-acceso` y `roles` (y sus imports `AccessProfilesPanel`/`RolesPanel` que quedarían sin uso ahí).
- No se crean rutas nuevas: `AccessProfilesPanel`/`RolesPanel` ya solo dependen de Supabase, no de router, así que moverlos de archivo padre no requiere cambios de `router.tsx` ni de `app-layout.tsx` (el enlace "Usuarios" ya apunta a `/usuarios`).
- Permisos: las pestañas Perfiles/Roles dentro de `Users.tsx` heredan el mismo guard de la página (`RoleGuard allow={["admin"]}`), consistente con que hoy en Tablas maestras solo `admin`/`director_operativo`/`coordinador_rrhh` accedían — ahora quedan restringidas a `admin` únicamente, igual que el resto de "Usuarios y accesos". Se confirma que `AccessProfilesPanel`/`RolesPanel` no tienen su propio control de rol interno que se vea afectado por esto (se revisará al implementar; si lo tienen, se preserva tal cual).

### B. Acciones masivas en el Cronograma maestro
- **`src/components/master-data/schedule-panel.tsx`**: agregar `enableBulkActions` a la instancia de `<ActivityScheduleMatrix ... />` dentro de la pestaña "Editar", igual que en `work-plan-editor-dialog.tsx` línea 463. Sin ningún otro cambio: el componente ya trae toda la lógica (checkbox "marcar todos los días" + inputs de hora + botón "Aplicar a todas las actividades").

## Archivos a editar
- `src/pages/Users.tsx`
- `src/pages/MasterData.tsx`
- `src/components/master-data/schedule-panel.tsx`

## Fuera de alcance
- No se modifica `ActivityScheduleMatrix` (ya es reutilizable tal cual).
- No se agregan rutas nuevas ni cambios en `router.tsx`/`app-layout.tsx`.
- No se modifica el contenido interno de `AccessProfilesPanel` ni `RolesPanel`, solo su ubicación.

## Implementation checklist
- [passed] `Users.tsx`: envolver la tabla de usuarios existente en `Tabs` con pestañas "Usuarios" / "Perfiles" (`AccessProfilesPanel`) / "Roles" (`RolesPanel`).
- [passed] `MasterData.tsx`: eliminar las pestañas raíz `perfiles-acceso` y `roles`, y sus imports ahora no usados.
- [passed] `schedule-panel.tsx`: agregar `enableBulkActions` al `ActivityScheduleMatrix` de la pestaña "Editar".

## Verification checklist
- [manual-required] En `/usuarios`, aparecen las 3 pestañas y "Perfiles"/"Roles" funcionan igual que antes (crear/editar/eliminar).
- [passed] En Tablas maestras ya no aparecen las pestañas "Perfiles" ni "Roles" a nivel raíz.
- [manual-required] En Tablas maestras → Empleados → Plan de trabajo → Cronograma → Editar, aparece la barra de acciones masivas (marcar todos los días + aplicar hora a todas las actividades) y funciona igual que en el Plan de trabajo del empleado.
- [passed] Build/lint del proyecto sin errores tras los cambios.
