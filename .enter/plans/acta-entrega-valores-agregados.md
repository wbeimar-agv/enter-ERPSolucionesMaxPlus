# Plan: Adaptar calendario de Programación a Plan de trabajo, reportes por cliente y eliminar Programación

## Context

El módulo Programación (Assignments) ya no se necesita: su funcionalidad de calendarización por cliente se mueve a Plan de trabajo. Se agrega un reporte de planes de trabajo agrupados por cliente, y se elimina el botón "Generar programación de nómina" del editor de planes.

## Implementación

### 1. Eliminar "Generar programación de nómina" del WorkPlanEditorDialog

**`src/components/employees/work-plan-editor-dialog.tsx`**:
- Eliminar: `handleGeneratePayroll` function (líneas ~351-413)
- Eliminar: `generating` state, `canManageAssignments` variable, `canGenerate` variable
- Eliminar: el bloque UI del "Generar programación en nómina" (líneas ~560-575)
- Limpiar imports: quitar `CalendarClock` de lucide-react, quitar `CAN_MANAGE_ASSIGNMENTS` de types
- Limpiar imports: quitar `ClientContractService` si ya no se usa

### 2. Agregar vista de calendario por cliente a WorkPlans

**`src/pages/WorkPlans.tsx`**:
- Importar `ClientScheduleMatrix` de `@/components/assignments/client-schedule-matrix`
- Importar `Assignment` type
- Agregar estado: `assignments`, `viewMode` ("lista" | "calendario"), `matrixClientId`
- En `load()`, cargar también `assignments` activas
- Agregar toggle de vista (lista / calendario) en el header
- En vista calendario: mostrar selector de cliente + `ClientScheduleMatrix`

### 3. Agregar reporte "Plan de trabajo por cliente" en Reports

**`src/lib/pdf.ts`**:
- Nueva función `generateWorkPlansByClientPdf`:
  - Recibe: lista de work plans con sus actividades, clientes, empleados, companyProfile
  - Genera PDF agrupado por cliente: para cada cliente, lista sus empleados con sus actividades (días, horarios)
  - Incluye firma del representante legal (mismo patrón que generateWorkPlanPdf)

**`src/pages/Reports.tsx`**:
- En el tab "Nómina", agregar botón "Plan de trabajo por cliente"
- Handler: carga work_plans + work_plan_activities + activities + clients, llama `generateWorkPlansByClientPdf`

### 4. Eliminar módulo Programación

**`src/router.tsx`**:
- Eliminar la ruta `path: "programacion"` y su RoleGuard/Assignments
- Eliminar el import de Assignments

**`src/components/layout/app-layout.tsx`**:
- Eliminar el nav link `programacion` del grupo `operacion`
- Eliminar imports de iconos no usados (`CalendarClock` si solo lo usa programacion)

**`src/lib/access.ts`**:
- Eliminar `{ key: "programacion", label: "Programación" }` del módulo `operacion`

**Eliminar archivos** (no referenciados en ningún otro lugar):
- `src/pages/Assignments.tsx`
- `src/components/assignments/assignment-form-dialog.tsx`
- `src/components/assignments/month-calendar.tsx`

**Mantener**:
- `src/components/assignments/client-schedule-matrix.tsx` — reutilizado en WorkPlans
- `generateAssignmentsPdf` en pdf.ts — eliminar si no se referencia en ningún lado tras borrar Assignments

**`src/lib/types.ts`**:
- Actualizar `AUDIT_TABLE_LABELS`: mover `schedule_entries` de "Tablas maestras" a "Nómina" si aplica; `assignments` queda en Nómina

## Files to modify

1. `src/components/employees/work-plan-editor-dialog.tsx` — eliminar generar programación
2. `src/pages/WorkPlans.tsx` — agregar vista calendario por cliente
3. `src/lib/pdf.ts` — nueva función `generateWorkPlansByClientPdf`; eliminar `generateAssignmentsPdf` si no se usa
4. `src/pages/Reports.tsx` — agregar botón de reporte por cliente
5. `src/router.tsx` — eliminar ruta programacion
6. `src/components/layout/app-layout.tsx` — eliminar nav link programacion
7. `src/lib/access.ts` — eliminar submodule programacion

## Files to delete

- `src/pages/Assignments.tsx`
- `src/components/assignments/assignment-form-dialog.tsx`
- `src/components/assignments/month-calendar.tsx`

## Implementation checklist

- [ ] `work-plan-editor-dialog.tsx`: eliminar `handleGeneratePayroll`, `generating`, `canGenerate`, `canManageAssignments`, bloque UI de generar programación, e imports no usados
- [ ] `WorkPlans.tsx`: agregar imports `ClientScheduleMatrix`, `Assignment` type, `Building2`/`List` icons
- [ ] `WorkPlans.tsx`: agregar estados `assignments`, `viewMode`, `matrixClientId`
- [ ] `WorkPlans.tsx`: en `load()` cargar assignments activas
- [ ] `WorkPlans.tsx`: agregar toggle de vista lista/calendario en el header
- [ ] `WorkPlans.tsx`: en vista calendario, mostrar selector de cliente + `ClientScheduleMatrix`
- [ ] `pdf.ts`: crear `generateWorkPlansByClientPdf` con agrupación por cliente y firma del representante legal
- [ ] `Reports.tsx`: agregar botón "Plan de trabajo por cliente" en tab Nómina
- [ ] `Reports.tsx`: implementar handler que carga datos y llama `generateWorkPlansByClientPdf`
- [ ] `router.tsx`: eliminar ruta `programacion` y import de Assignments
- [ ] `app-layout.tsx`: eliminar nav link `programacion` del grupo operacion
- [ ] `access.ts`: eliminar submodule `programacion` de operacion
- [ ] Eliminar `src/pages/Assignments.tsx`
- [ ] Eliminar `src/components/assignments/assignment-form-dialog.tsx`
- [ ] Eliminar `src/components/assignments/month-calendar.tsx`
- [ ] `pdf.ts`: eliminar `generateAssignmentsPdf` si no se referencia tras borrar Assignments
- [ ] `pnpm run build` pasa sin errores
- [ ] `pnpm run lint` sin errores nuevos

## Verification checklist

- [ ] WorkPlanEditorDialog: no aparece el botón "Generar programación en nómina"
- [ ] WorkPlans: botón de toggle lista/calendario visible
- [ ] WorkPlans: vista calendario muestra selector de cliente y la matriz semanal
- [ ] WorkPlans: al cambiar cliente, la matriz se actualiza
- [ ] Reports: botón "Plan de trabajo por cliente" visible en tab Nómina
- [ ] Reports: al descargar, el PDF agrupa empleados por cliente con sus actividades
- [ ] Reports: el PDF incluye firma del representante legal
- [ ] Navegación: "Programación" ya NO aparece bajo Operación
- [ ] Ruta `/programacion` ya no existe (404 o redirect)
- [ ] Build pasa sin errores de imports rotos
