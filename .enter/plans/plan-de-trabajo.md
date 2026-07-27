# Plan de trabajo → Nómina y Contrato de cliente: selección masiva, cliente asignado, generación de programación y propuesta desde cronograma

## Contexto
Se piden 5 mejoras encadenadas:
1. En el **Plan de trabajo del empleado**, poder marcar todos los días y aplicar una misma hora de inicio/fin a todas las actividades de una sola vez.
2. El plan de trabajo debe permitir **asignar un cliente**, mostrando de forma **informativa** lo que exige el contrato de ese cliente para el cargo del empleado (días y horas requeridas).
3. Al guardar el plan con cliente asignado, un botón explícito **"Generar programación en nómina"** crea/actualiza las **asignaciones** (módulo Nómina/Asignaciones) para ese empleado+cliente según las actividades del plan.
4. Nueva vista **"Por cliente"** en Nómina/Asignaciones: calendario matricial (días de la semana × actividades) de lo generado para un cliente.
5. En **Tipos de servicio** (tabla maestra), asociar un **cargo**; al agregar ese tipo de servicio en el contrato de cliente, se muestra el cargo asociado y el sistema **propone** días/horas desde el cronograma maestro de ese cargo, editable.

## Decisiones confirmadas con el usuario
- La generación de nómina es **manual** (botón), no automática al guardar.
- La vista "Por cliente" vive dentro de **Assignments.tsx** (módulo Nómina), como tercera pestaña junto a Lista/Calendario.
- Un tipo de servicio se asocia a **un solo cargo** (relación simple).

## Modelo de datos (migración)
```sql
-- 1. Plan de trabajo: cliente asignado (informativo + base para generar nómina)
alter table public.work_plans
  add column client_id uuid references public.clients(id) on delete set null;

-- 2. Asignaciones generadas desde un plan de trabajo: trazabilidad + regeneración idempotente
alter table public.assignments
  add column source_work_plan_activity_id uuid references public.work_plan_activities(id) on delete set null;

-- 3. Tipo de servicio -> cargo asociado (para proponer cronograma en el contrato de cliente)
alter table public.service_types
  add column job_position_id uuid references public.job_positions(id) on delete set null;
```
- `source_work_plan_activity_id` permite que "Generar programación en nómina" sea repetible: se borran las asignaciones previas generadas por las actividades de ese plan y se insertan las vigentes, sin duplicar ni dejar huérfanas.
- No se requieren cambios de RLS (las políticas existentes de `assignments`, `work_plans`, `service_types` ya cubren estas columnas nuevas por ser nullable/company-scoped).

## A. Selección masiva en `ActivityScheduleMatrix`
- Nueva prop opcional `enableBulkActions?: boolean` en `src/components/schedule/activity-schedule-matrix.tsx`.
- Cuando es `true`, se muestra una barra superior con:
  - Checkbox "Marcar todos los días en todas las actividades" (aplica los 7 días a cada fila vía `onChange`).
  - Dos inputs de hora + botón "Aplicar a todas las actividades" (aplica esa hora de inicio/fin a cada fila).
- Se activa **solo** en `work-plan-editor-dialog.tsx` (`<ActivityScheduleMatrix enableBulkActions ... />`), sin tocar Cronograma maestro ni Solicitud de personal (fuera de lo pedido).

## B. Cliente asignado + panel informativo en el plan de trabajo
En `work-plan-editor-dialog.tsx`:
- Nuevo `<Select>` "Cliente asignado" (opcional), cargando `clients` activos.
- Al seleccionar cliente: se busca el `service_type_id` del cargo del empleado (`job_positions.service_type_id`, ya existente), luego el contrato vigente de ese cliente (`client_contracts` + `client_contract_services`) que tenga esa `service_type_id`.
- Panel informativo de solo lectura (no editable, según "de manera informativa"): "Según el contrato con [cliente]: días requeridos [lista], horario [hh:mm–hh:mm]". Si no hay contrato/línea de servicio coincidente: "Sin información de contrato para este cargo con este cliente".
- Guardar: `client_id` se incluye en el payload de `work_plans`.

## C. Botón "Generar programación en nómina"
- Visible solo cuando el plan está guardado, tiene `client_id`, y el usuario tiene permiso real de escritura en `assignments` (rol `CAN_MANAGE_ASSIGNMENTS`, no `CAN_MANAGE_WORK_PLANS`, para evitar un botón que falle por RLS a `coordinador_rrhh`).
- Acción: por cada fila de `work_plan_activities` con días/horas definidas, upsert de una fila en `assignments` (`employee_id`, `client_id`, `service_type` = `employee.specialty` si existe o `'otro'`, `shift_start_time`, `shift_end_time`, `days_of_week`, `status: 'activa'`, `notes: "Generado desde plan de trabajo — {actividad}"`, `source_work_plan_activity_id`).
- Idempotencia: antes de insertar, se eliminan las asignaciones existentes cuyo `source_work_plan_activity_id` pertenezca a las actividades de este plan, luego se insertan las vigentes.

## D. Vista "Por cliente" en Assignments.tsx
- Nuevo botón/tab "Por cliente" junto a "Lista"/"Calendario" (mismo grupo de botones ya existente).
- Selector de cliente; nuevo componente `src/components/assignments/client-schedule-matrix.tsx`: matriz día de la semana × actividad, agregando `assignments` filtradas por `client_id` (mismo patrón de agrupación por `days_of_week` que ya usa `WeeklyScheduleView`, pero mostrando empleado + horario, ya que `assignments` no tiene `activity_id` propio; se usa el `notes` generado en el paso C como etiqueta de actividad cuando esté presente).

## E. Tipos de servicio ↔ Cargo + propuesta en contrato de cliente
- Nuevo panel dedicado `src/components/master-data/service-types-panel.tsx` (reemplaza el uso de `MasterCatalogPanel` para `service_types` en `MasterData.tsx`, mismo patrón que `SocialSecurityProviderPanel`): campos nombre, estado, y `<Select>` "Cargo asociado" (`job_position_id`), más importación Excel con lookup de cargo por nombre (sigue la convención ya documentada en `CodeGuideline.md`).
- En `contract-form-dialog.tsx`: al seleccionar `service_type_id` en una línea de servicio, se muestra (informativo) "Cargo asociado: {nombre}". Si la línea es nueva y aún no tiene días/horas definidos, se **propone automáticamente**: unión de `days_of_week` y rango de horas (mínimo `start_time`, máximo `end_time`) de `schedule_entries` del cargo asociado — quedando totalmente editable después, sin sobreescribir si el usuario ya había puesto datos.

## Archivos a crear
- `src/components/assignments/client-schedule-matrix.tsx`
- `src/components/master-data/service-types-panel.tsx`

## Archivos a editar
- Migración nueva (3 columnas descritas arriba).
- `src/components/schedule/activity-schedule-matrix.tsx` (bulk actions)
- `src/components/employees/work-plan-editor-dialog.tsx` (cliente, panel informativo, botón generar nómina)
- `src/pages/Assignments.tsx` (tercera vista "Por cliente")
- `src/components/clients/contract-form-dialog.tsx` (mostrar cargo asociado + propuesta de cronograma)
- `src/pages/MasterData.tsx` (usar `ServiceTypesPanel` en vez de `MasterCatalogPanel` para `service_types`)

## Fuera de alcance
- No se toca Cronograma maestro ni el formulario de Solicitud de personal (bulk actions solo en Plan de trabajo, según lo pedido).
- No se automatiza la generación de nómina al guardar el plan (queda como acción manual explícita, confirmado con el usuario).
- No se permiten varios cargos por tipo de servicio (relación simple 1 a 1, confirmado).

## Implementation checklist
- [passed] Migración: `work_plans.client_id`, `assignments.source_work_plan_activity_id`, `service_types.job_position_id`.
- [passed] `activity-schedule-matrix.tsx`: prop `enableBulkActions` con controles de marcar todos los días y aplicar hora a todas las actividades.
- [passed] `work-plan-editor-dialog.tsx`: selector de cliente, panel informativo de días/horas del contrato, botón "Generar programación en nómina" con lógica idempotente de regeneración.
- [passed] `Assignments.tsx` + `client-schedule-matrix.tsx`: tercera vista "Por cliente" con selector de cliente y matriz semanal.
- [passed] `service-types-panel.tsx`: panel dedicado con cargo asociado + importación Excel; reemplazo en `MasterData.tsx`.
- [passed] `contract-form-dialog.tsx`: mostrar cargo asociado por línea de servicio y proponer días/horas desde el cronograma del cargo cuando la línea esté vacía.

## Verification checklist
- [manual-required] En el plan de trabajo, marcar "todos los días" y aplicar una hora a todas las actividades → todas las filas quedan actualizadas.
- [manual-required] Asignar un cliente al plan con un contrato que tenga una línea de servicio para el cargo del empleado → el panel informativo muestra días/horas correctos; sin contrato coincidente, muestra el mensaje de "sin información".
- [manual-required] Generar programación en nómina → aparecen asignaciones nuevas en Assignments.tsx para ese empleado/cliente; volver a generar tras editar el plan no duplica, actualiza.
- [manual-required] Un rol sin permiso real de escritura en asignaciones no ve el botón de generar nómina.
- [manual-required] La vista "Por cliente" en Nómina muestra correctamente la matriz semanal para un cliente con asignaciones generadas.
- [manual-required] Asociar un cargo a un tipo de servicio, luego seleccionar ese tipo de servicio en una línea nueva del contrato de cliente → se muestra el cargo y se autocompletan días/horas propuestos, editables.
- [passed] Build/lint del proyecto sin errores tras los cambios.
