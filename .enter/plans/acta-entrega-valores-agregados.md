# Plan: Plan de trabajo en Nómina con carga automática de cliente y actividades específicas

## Context

El usuario necesita que el módulo "Plan de trabajo" se mueva de Operación a Nómina (justo debajo de Turnos), que el cliente se autocargue desde la asignación hecha en la tabla de Turnos, y que se puedan agregar actividades específicas por cliente sin modificar la plantilla estándar (schedule_entries).

Actualmente:
- "Plan de trabajo" está en Operación (`/empleados/planes-trabajo`, `moduleKey="operacion"`)
- El WorkPlanEditorDialog ya autocarga el cronograma desde `schedule_entries` cuando no hay plan, pero no autocarga el cliente
- Las actividades se filtran solo por `job_position_id`; no hay forma de distinguir estándar vs específica de cliente
- La tabla `activities` no tiene `client_id`

## Implementación

### 1. Migración: agregar `client_id` a `activities`

```sql
alter table activities add column if not exists client_id uuid references clients(id) on delete set null;
comment on column activities.client_id is 'NULL = actividad estándar del cargo. No-NULL = actividad específica de un cliente.';
```

### 2. Mover "Plan de trabajo" a Nómina (debajo de Turnos)

**`src/lib/access.ts`** (línea ~57 y ~65):
- Quitar `{ key: "plan_trabajo", label: "Plan de trabajo" }` del módulo `operacion`
- Añadir `{ key: "plan_trabajo", label: "Plan de trabajo" }` al módulo `nomina`, después de `turnos`

**`src/components/layout/app-layout.tsx`** (línea ~205 y ~263):
- Quitar el enlace `plan_trabajo` del grupo `operacion`
- Añadirlo al grupo `nomina`, justo después de `turnos`, con `to: "/nomina/plan-trabajo"`

**`src/router.tsx`** (línea ~137):
- Cambiar `path: "empleados/planes-trabajo"` → `path: "nomina/plan-trabajo"`
- Cambiar `moduleKey="operacion"` → `moduleKey="nomina"` en el RoleGuard

### 3. Autocargar cliente desde la asignación de Turnos

**`src/components/employees/work-plan-editor-dialog.tsx`** — en el `useEffect` de carga (línea ~89):
- Cuando no hay plan existente, consultar `assignments` donde `employee_id = employee.id` y `status = 'activa'`, ordenar por `created_at desc`, tomar la primera
- Auto-poblar `clientId` con el `client_id` de esa asignación
- Esto usa los mismos datos que la selección de cliente en ShiftSchedule (`handleClientChange`)

### 4. Permitir agregar actividades específicas de cliente

**`src/components/employees/work-plan-editor-dialog.tsx`**:
- Modificar la carga de actividades: además de las estándar (`client_id IS NULL`), cargar también las específicas del cliente seleccionado (`client_id = clientId`)
  ```ts
  supabase.from("activities")
    .select("*")
    .eq("job_position_id", employee.job_position_id)
    .eq("status", "activo")
    .or(`client_id.is.null,client_id.eq.${clientId}`)
    .order("name")
  ```
- Recargar actividades cuando cambie el `clientId` seleccionado
- Añadir botón "Nueva actividad" (visible solo si hay `clientId` seleccionado) que abre un diálogo simple (nombre + descripción) y crea la actividad en `activities` con `job_position_id` del empleado y `client_id` seleccionado
- La nueva actividad NO se agrega a `schedule_entries` (la plantilla estándar queda intacta)
- La nueva actividad aparece en la matriz y se puede configurar con días/horas

### 5. Filtrar ActivitiesPanel para mostrar solo actividades estándar

**`src/components/master-data/activities-panel.tsx`** (línea ~99):
- Añadir `.is("client_id", null)` al query de actividades para que las específicas de cliente no aparezcan en tablas maestras

### 6. Mostrar cliente en la lista de WorkPlans

**`src/pages/WorkPlans.tsx`**:
- Cargar clientes: `supabase.from("clients").select("id, name").eq("status", "activo")`
- Añadir columna "Cliente" en la tabla que muestre el nombre del cliente del work plan (`plan.client_id`)
- Ordenar por nombre de cliente, luego por nombre de empleado

## Files to modify

1. `src/integrations/supabase/types.ts` — regenerado automáticamente por la migración
2. `src/lib/access.ts` — mover plan_trabajo a nomina
3. `src/components/layout/app-layout.tsx` — mover nav link a nomina
4. `src/router.tsx` — cambiar ruta y moduleKey
5. `src/components/employees/work-plan-editor-dialog.tsx` — autocargar cliente + actividades específicas + botón nueva actividad
6. `src/components/master-data/activities-panel.tsx` — filtrar client_id IS NULL
7. `src/pages/WorkPlans.tsx` — columna cliente

## Verification

- `pnpm run build` compila sin errores
- `pnpm run lint` sin errores nuevos
- En la navegación, "Plan de trabajo" aparece bajo Nómina, justo debajo de Turnos
- Al abrir el editor de plan de trabajo para un empleado con cliente asignado en Turnos, el cliente se autocarga
- El botón "Nueva actividad" aparece solo cuando hay cliente seleccionado
- Crear una actividad específica no la agrega a schedule_entries
- El ActivitiesPanel en tablas maestras no muestra actividades con client_id

## Implementation checklist

- [ ] Migración: `alter table activities add column client_id uuid references clients(id) on delete set null`
- [ ] `src/lib/access.ts`: mover `plan_trabajo` de `operacion` a `nomina` (después de `turnos`)
- [ ] `src/components/layout/app-layout.tsx`: mover nav link `plan_trabajo` a grupo `nomina`, cambiar `to` a `/nomina/plan-trabajo`
- [ ] `src/router.tsx`: cambiar path a `nomina/plan-trabajo`, cambiar `moduleKey` a `"nomina"`
- [ ] `src/components/employees/work-plan-editor-dialog.tsx`: autocargar `clientId` desde `assignments` activas del empleado
- [ ] `src/components/employees/work-plan-editor-dialog.tsx`: cargar actividades estándar + específicas del cliente seleccionado
- [ ] `src/components/employees/work-plan-editor-dialog.tsx`: recargar actividades al cambiar `clientId`
- [ ] `src/components/employees/work-plan-editor-dialog.tsx`: añadir botón "Nueva actividad" con diálogo de nombre+descripción
- [ ] `src/components/master-data/activities-panel.tsx`: filtrar `.is("client_id", null)` en query
- [ ] `src/pages/WorkPlans.tsx`: añadir columna "Cliente" y ordenar por cliente
- [ ] `pnpm run build` pasa sin errores
- [ ] `pnpm run lint` sin errores nuevos

## Verification checklist

- [ ] Navegación: "Plan de trabajo" visible bajo Nómina, debajo de Turnos
- [ ] Navegación: "Plan de trabajo" ya NO visible bajo Operación
- [ ] Ruta `/nomina/plan-trabajo` carga la página WorkPlans
- [ ] Al abrir editor de plan para empleado con asignación activa, `clientId` se autocarga
- [ ] Al cambiar cliente en el editor, las actividades se recargan (estándar + específicas)
- [ ] Botón "Nueva actividad" visible solo cuando hay cliente seleccionado
- [ ] Actividad creada desde el editor tiene `client_id` y no aparece en schedule_entries
- [ ] ActivitiesPanel en tablas maestras no muestra actividades con client_id
- [ ] WorkPlans: columna "Cliente" muestra el nombre del cliente
- [ ] WorkPlans: empleados ordenados por nombre de cliente
