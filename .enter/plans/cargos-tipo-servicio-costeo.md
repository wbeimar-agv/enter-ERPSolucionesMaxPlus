# Plan: Cargos asociados a un Tipo de servicio (en Costeo) + Salario autocompletado e inmodificable en Empleados

## Alcance confirmado
1. **Relación Cargo ↔ Tipo de servicio**: un Tipo de servicio puede tener varios Cargos asociados, pero cada Cargo pertenece a un único Tipo de servicio (relación 1-a-muchos vía `job_positions.service_type_id`).
2. **Tabla Costeo**: al crear/editar un costeo (tarifa mensual por tipo de servicio), se puede seleccionar qué Cargos quedan asociados a ese tipo de servicio (multi-select). La tabla de costeo muestra también los cargos asociados a cada tipo de servicio.
3. **Formulario de Empleados**: al seleccionar el Cargo, si ese cargo tiene un Tipo de servicio asociado con una tarifa de Costeo activa, el campo "Salario base" se autocompleta con esa tarifa y queda **bloqueado (no editable)**. Si el cargo no tiene tipo de servicio asociado o no hay costeo definido, el campo permanece editable normalmente (comportamiento actual, sin romper nada).

## 1. Base de datos
```sql
alter table public.job_positions
  add column service_type_id uuid references public.service_types(id) on delete set null;

-- Permitir que Director Operativo (quien también gestiona Costeo/Contratos) pueda asociar cargos
-- a tipos de servicio desde el panel de Costeo, igual que ya puede con service_types/service_costing.
drop policy if exists job_positions_write_admin_rrhh on public.job_positions;
create policy job_positions_write_admin_rrhh on public.job_positions
  for all
  using (company_id = get_current_company_id(auth.uid()) and (has_role(auth.uid(),'admin') or has_role(auth.uid(),'coordinador_rrhh') or has_role(auth.uid(),'director_operativo')))
  with check (company_id = get_current_company_id(auth.uid()) and (has_role(auth.uid(),'admin') or has_role(auth.uid(),'coordinador_rrhh') or has_role(auth.uid(),'director_operativo')));
```

## 2. Frontend — `src/components/master-data/service-costing-panel.tsx`
- Se cargan también todos los `job_positions` (activos).
- En el diálogo de crear/editar costeo: nueva sección "Cargos asociados a este tipo de servicio" con checkboxes de todos los cargos; se marcan por defecto los que ya tengan `service_type_id` igual al tipo de servicio en edición.
- Al guardar: además del insert/update de `service_costing`, se actualiza `job_positions.service_type_id` — se asigna el tipo de servicio a los cargos marcados, y se limpia (`null`) en los cargos que estaban asociados a este tipo de servicio pero fueron desmarcados.
- La tabla principal del panel agrega una columna "Cargos asociados" listando los nombres de los cargos vinculados a cada tipo de servicio.

## 3. Frontend — `src/components/employees/employee-form-dialog.tsx`
- Se cargan además todas las filas de `service_costing` (activas).
- Nuevo cálculo derivado: al observar `job_position_id`, se busca el cargo seleccionado → su `service_type_id` → la tarifa en `service_costing` para ese tipo de servicio.
- Si se encuentra una tarifa: `form.setValue("base_salary", tarifa)` y el input de Salario base se muestra `disabled`, con una nota "Salario definido automáticamente según el costeo del cargo".
- Si no hay tipo de servicio asociado o no hay costeo activo para él: el campo sigue editable como hoy (sin cambios de comportamiento).

## Archivos a crear/modificar
- Migración SQL: `job_positions.service_type_id` + ajuste de política RLS de escritura de `job_positions`.
- `src/lib/types.ts`: `JobPosition` se regenera automáticamente con el nuevo campo tras la migración (no requiere cambio manual).
- `src/components/master-data/service-costing-panel.tsx` — selección de cargos asociados + columna en la tabla.
- `src/components/employees/employee-form-dialog.tsx` — autocompletar y bloquear Salario base según el costeo del cargo.

## Verificación
- En Tablas maestras → Contratos → Costeo, crear/editar un costeo para "Aseo" y asociarle los cargos "Aseador" y "Auxiliar de aseo"; confirmar que aparecen listados en la tabla.
- Editar el costeo de "Aseo" y desmarcar "Auxiliar de aseo"; confirmar que ese cargo deja de aparecer asociado (y queda libre para asociarse a otro tipo de servicio).
- Crear/editar un empleado y seleccionar el cargo "Aseador": confirmar que el Salario base se autocompleta con la tarifa de Costeo de "Aseo" y el campo queda bloqueado.
- Seleccionar un cargo sin tipo de servicio asociado: confirmar que el Salario base sigue siendo editable normalmente.
