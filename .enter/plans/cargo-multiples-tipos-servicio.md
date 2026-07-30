# Permitir que un cargo se asocie a varios tipos de servicio

## Contexto

En **Datos maestros → Contratos → pestaña "Costeo"** (`src/components/master-data/service-costing-panel.tsx`), al editar el costeo de un tipo de servicio se muestra la lista de cargos para vincular. Hoy esa relación vive en la columna `job_positions.service_type_id` (un cargo solo puede apuntar a **un** tipo de servicio). Por eso, si un cargo ya está vinculado a otro tipo de servicio, su checkbox aparece deshabilitado con el mensaje *"Un cargo solo puede pertenecer a un tipo de servicio a la vez"*.

Se confirmó con el usuario que esta es la restricción a eliminar: un mismo cargo debe poder asociarse a **varios** tipos de servicio.

Esa relación de un solo valor también la usan hoy, para calcular tarifas/horarios, otros 3 módulos:
- **Salario del empleado**: `employee-form-dialog.tsx` autocompleta el salario buscando el costeo del `service_type_id` del cargo.
- **Plan de trabajo**: `work-plan-editor-dialog.tsx` busca la línea del contrato del cliente que coincida con el `service_type_id` del cargo, para sugerir días/horario.
- **Nómina y Turnos**: `PayrollRuns.tsx` y `ShiftSchedule.tsx` resuelven el salario a liquidar/mostrar buscando el costeo del `service_type_id` del cargo del empleado.

Como un cargo podrá tener varios tipos de servicio, estos 4 puntos quedarían ambiguos (¿cuál tipo de servicio aplica?). Según lo acordado con el usuario, la ambigüedad se resuelve pidiéndole que **elija el tipo de servicio aplicable al crear/editar el empleado**, guardando esa elección en el propio empleado para que Plan de trabajo, Nómina y Turnos la reutilicen sin volver a preguntar.

Fuera de alcance: el campo "Cargo asociado" de la pestaña **"Tipos de servicio"** (`service-types-panel.tsx`, columna `service_types.job_position_id`) es independiente, no tiene esta restricción y no se toca.

## Enfoque

### 1. Base de datos (migración)
- Crear tabla puente `public.job_position_service_types` (`job_position_id`, `service_type_id`, `company_id`), con `unique(job_position_id, service_type_id)`, RLS y políticas calcadas de `service_costing` (select por `company_id`, escritura para `admin` / `director_operativo` / `coordinador_rrhh`).
- Migrar los datos existentes: por cada `job_positions.service_type_id` no nulo, insertar la fila equivalente en la tabla puente.
- Agregar columna `employees.service_type_id uuid references service_types(id) on delete set null` (el tipo de servicio elegido para ese empleado).
- Backfill: `employees.service_type_id = job_positions.service_type_id` para los empleados cuyo cargo ya tenía un tipo de servicio único.
- Eliminar la columna `job_positions.service_type_id` (y su FK), ya que la relación pasa a vivir en la tabla puente.

### 2. `service-costing-panel.tsx`
- Reemplazar la lectura/escritura de `job_positions.service_type_id` por consultas a `job_position_service_types`.
- Quitar el estado `linkedElsewhere` y el `disabled` del checkbox: todos los cargos quedan siempre seleccionables.
- Al guardar, insertar/eliminar únicamente los vínculos de **este** tipo de servicio (`toLink`/`toUnlink`) en la tabla puente, sin tocar vínculos con otros tipos de servicio.
- Actualizar el texto de ayuda ("Un cargo puede asociarse a varios tipos de servicio.").

### 3. `employee-form-dialog.tsx`
- Cargar `job_position_service_types` junto con el resto del catálogo.
- Calcular los tipos de servicio vinculados al cargo seleccionado (`watch("job_position_id")`).
- Agregar campo `service_type_id` al formulario:
  - 0 tipos vinculados → campo oculto, se guarda `null`.
  - 1 tipo vinculado → se autoasigna, sin pedir elección.
  - 2+ tipos vinculados → mostrar un `Select` "Tipo de servicio" (obligatorio) para que el usuario elija.
- El autocompletado de salario (`costingRate`) pasa a buscar el costeo por el `service_type_id` elegido, no por el del cargo.
- Guardar `service_type_id` en el payload de `employees`.

### 4. `work-plan-editor-dialog.tsx`
- Cambiar la búsqueda de la línea de contrato: usar `employee.service_type_id` en vez de `jobPosition?.service_type_id`.

### 5. `PayrollRuns.tsx` y `ShiftSchedule.tsx`
- `resolveSalary` / `salaryByEmployeeId` deben tomar `emp.service_type_id` en vez de `position?.service_type_id` para buscar el costeo.
- En `PayrollRuns.tsx`, si `positionById`/el fetch de `job_positions` ya no se usa para nada más, se elimina esa carga y el import de `JobPosition` que quede sin uso.
- En `ShiftSchedule.tsx`, `jobPositions` se conserva (se sigue usando en un `Select` de la vista), solo cambia la fuente del salario.

### 6. Tipos (`src/lib/types.ts`)
- Agregar `export type JobPositionServiceType = Tables<"job_position_service_types">;`.
- `Employee` y `JobPosition` se actualizan solos (se generan desde el esquema) al aplicar la migración.

## Implementation checklist
- [passed] Migración: crear `job_position_service_types` con RLS (select por compañía, escritura admin/director_operativo/coordinador_rrhh) y `unique(job_position_id, service_type_id)`.
- [passed] Migración: backfill de `job_position_service_types` desde `job_positions.service_type_id`.
- [passed] Migración: agregar `employees.service_type_id` (FK a `service_types`, `on delete set null`).
- [passed] Migración: backfill de `employees.service_type_id` desde el cargo del empleado.
- [passed] Migración: eliminar columna `job_positions.service_type_id`.
- [passed] `service-costing-panel.tsx`: leer/escribir vínculos vía `job_position_service_types`, sin bloquear cargos ya vinculados a otro tipo de servicio.
- [passed] `service-costing-panel.tsx`: actualizar texto de ayuda del formulario.
- [passed] `employee-form-dialog.tsx`: selector de tipo de servicio condicional (oculto/auto/obligatorio según cantidad de tipos vinculados al cargo).
- [passed] `employee-form-dialog.tsx`: autocompletar salario y guardar `service_type_id` según la elección.
- [passed] `work-plan-editor-dialog.tsx`: usar `employee.service_type_id` para sugerir horario del contrato.
- [passed] `PayrollRuns.tsx`: resolver salario por `emp.service_type_id`; limpiar fetch/import de `job_positions`/`JobPosition` si queda sin uso.
- [passed] `ShiftSchedule.tsx`: resolver salario por `emp.service_type_id`, conservando el uso existente de `jobPositions` en la UI.
- [passed] `src/lib/types.ts`: agregar tipo `JobPositionServiceType`.

## Verification checklist
- [manual-required] En Costeo, vincular el mismo cargo a dos tipos de servicio distintos y confirmar que ambos quedan guardados (sin checkbox deshabilitado).
- [manual-required] Desvincular un cargo de un tipo de servicio sin afectar su vínculo con otro tipo de servicio.
- [manual-required] Crear un empleado con un cargo sin tipos de servicio vinculados: no aparece el selector, salario no se autocompleta desde costeo.
- [manual-required] Crear un empleado con un cargo con exactamente 1 tipo de servicio vinculado: no aparece el selector, salario se autocompleta igual que antes.
- [manual-required] Crear un empleado con un cargo con 2+ tipos de servicio vinculados: el selector es obligatorio; al elegir uno, el salario se autocompleta con el costeo correspondiente.
- [manual-required] Plan de trabajo de un empleado con `service_type_id` definido: la sugerencia de días/horario del contrato coincide con la línea del tipo de servicio elegido por el empleado.
- [manual-required] Nómina (`PayrollRuns.tsx`) liquida el salario tomando el costeo del `service_type_id` del empleado (no del cargo).
- [manual-required] Turnos (`ShiftSchedule.tsx`) calcula el valor del turno con el mismo criterio de salario.
- [passed] `pnpm run build` y lint sin errores tras los cambios.
