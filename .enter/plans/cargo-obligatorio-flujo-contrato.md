# Plan: Cargo obligatorio (reemplaza Especialidad en Empleados) + flujo Crear empleado → Contrato

## Alcance confirmado
1. **Eliminar "Especialidad" de la tabla Empleados**: se elimina por completo la columna `employees.specialty` de la base de datos. Solo queda "Cargo" (`job_position_id`, del catálogo `job_positions`), que pasa a ser **obligatorio**.
   - No se toca `assignments.service_type` ni `client_contracts.service_type` (siguen usando el enum `employee_specialty` como "Tipo de servicio", campo independiente y ya usado en Programación/Contratos de cliente).
   - Los lugares que hoy muestran `SPECIALTY_LABELS[employee.specialty]` para un EMPLEADO (no para asignaciones/contratos) se reemplazan por el nombre del cargo: `EmployeeRecord.tsx`, `Employees.tsx` (columna y filtro de la tabla), `Reports.tsx` (exportación de empleados), `pdf.ts` (dos lugares: contrato de empleado y hoja de vida), `create-memo-dialog.tsx` (placeholder `{{especialidad}}` del texto del memorando pasa a usar el nombre del cargo).
2. **Cargo obligatorio**: en `employee-form-dialog.tsx`, el campo Cargo se vuelve requerido (ya no tiene opción "Sin definir").
3. **Flujo "Crear empleado → Contrato"**:
   - Al guardar un empleado **nuevo** (no al editar uno existente) desde `EmployeeFormDialog`, se cierra el formulario de empleado y se abre automáticamente `EmployeeContractFormDialog` para ese empleado recién creado, con el campo "Cargo" del contrato (`position_title`, que es texto libre) precargado con el nombre del cargo elegido en la tabla maestra.
   - Al editar un empleado existente, el comportamiento no cambia (no se abre el contrato automáticamente).
4. **Mismo encadenamiento al aprobar una entrevista externa**: en `InterviewDetail.tsx`, cuando `handleApprove` crea un nuevo empleado (aspirante externo), en vez de solo navegar a `/empleados/:id`, se abre también el formulario de contrato para ese empleado (mismo componente `EmployeeContractFormDialog`), precargado con el cargo.

## 1. Base de datos
```sql
alter table public.employees drop column specialty;
```
(La columna `employee_specialty` enum sigue existiendo para `assignments.service_type` / `client_contracts.service_type`, no se elimina el tipo, solo la columna en `employees`.)

## 2. Frontend — tipos
**`src/lib/types.ts`**: `Employee` se regenera automáticamente sin `specialty` al correr la migración (tipos de Supabase). No se requiere cambio manual salvo verificar que `EmployeeSpecialty` (usado por `assignments`/`service_type`) siga derivándose de una tabla que aún tenga la columna — se cambia su fuente a `Tables<"assignments">["service_type"]` en vez de `Tables<"employees">["specialty"]`.

## 3. Frontend — formulario de empleados (`employee-form-dialog.tsx`)
- Se quita el campo "Especialidad" del formulario y del schema Zod.
- El campo "Cargo" pasa a `z.string().min(1, "Selecciona el cargo")` (obligatorio) y se quita la opción "Sin definir" de su `<Select>`.
- El payload de insert/update ya no incluye `specialty`.
- `onSubmit`: cuando `!isEdit` (creación) y el guardado es exitoso, en vez de solo cerrar y llamar `onSaved()`, se invoca un nuevo callback `onCreated: (employee: Employee) => void` (prop nueva) para que el componente padre decida abrir el contrato; se mantiene `onSaved()` también para refrescar listas.

## 4. Frontend — página Empleados (`Employees.tsx`)
- Se agrega estado `contractPromptEmployee: Employee | null` y se renderiza `EmployeeContractFormDialog` con ese empleado cuando no es null.
- `EmployeeFormDialog` recibe `onCreated={(emp) => setContractPromptEmployee(emp)}`.
- Se elimina el filtro por "Especialidad" (Select `specialtyFilter`) y la columna "Especialidad" de la tabla, reemplazándola por "Cargo" (usando un mapa `job_positions` cargado igual que otros catálogos) con su propio filtro por cargo.

## 5. Frontend — Ficha del empleado (`EmployeeRecord.tsx`)
- Reemplaza `SPECIALTY_LABELS[employee.specialty]` por el nombre del cargo (`job_position_id` vía mapa de `job_positions`, ya se puede cargar junto con el resto de catálogos de la página).
- El botón "Editar datos" sigue abriendo `EmployeeFormDialog` en modo edición (no dispara el flujo de contrato automático, según lo confirmado).

## 6. Frontend — Detalle de entrevista (`InterviewDetail.tsx`)
- `handleApprove`: cuando crea un nuevo empleado (aspirante externo), en lugar de solo `navigate(...)`, guarda el empleado creado en un nuevo estado `createdEmployeeForContract` y abre `EmployeeContractFormDialog` (importado en esta página) precargado con el cargo; al cerrar ese diálogo (guardado o cancelado) navega a `/empleados/:id`.

## 7. Otros usos de `SPECIALTY_LABELS[employee/…]` a actualizar
- `src/pages/Reports.tsx` (`exportEmployeesList`): columna "Especialidad" → "Cargo", usando el nombre del `job_position_id` (se carga el catálogo `job_positions` igual que otros catálogos de esa página).
- `src/lib/pdf.ts`: en `generateEmployeeContractPdf` y en `drawEmployeeRecordSection`, la fila `["Especialidad", SPECIALTY_LABELS[employee.specialty]]` se reemplaza por `["Cargo", jobPositionsMap.get(employee.job_position_id) ?? "—"]` (se agrega `jobPositionsMap` opcional a `EmployeeFullRecordInput`, y se pasa el nombre del cargo directamente para el contrato ya que no siempre se tendrá el mapa completo ahí).
- `src/components/memos/create-memo-dialog.tsx`: placeholder `{{especialidad}}` en la plantilla de memorando pasa a resolver el nombre del cargo del empleado seleccionado (requiere cargar `job_positions` en `Memos.tsx` y pasarlo como prop, o resolverlo con una consulta puntual en el propio diálogo).

## Archivos a crear/modificar
- Migración SQL: `alter table employees drop column specialty`.
- `src/lib/types.ts` — `EmployeeSpecialty` deriva de `assignments.service_type`.
- `src/components/employees/employee-form-dialog.tsx` — quitar Especialidad, Cargo obligatorio, prop `onCreated`.
- `src/pages/Employees.tsx` — filtro/columna Cargo en vez de Especialidad; encadenar contrato tras crear.
- `src/pages/EmployeeRecord.tsx` — mostrar Cargo en vez de Especialidad.
- `src/pages/InterviewDetail.tsx` — encadenar contrato tras aprobar entrevista externa.
- `src/pages/Reports.tsx` — exportar Cargo en vez de Especialidad.
- `src/lib/pdf.ts` — Cargo en vez de Especialidad en contrato y hoja de vida.
- `src/components/memos/create-memo-dialog.tsx` / `src/pages/Memos.tsx` — placeholder `{{especialidad}}` usa el Cargo.

## Verificación
- Crear un empleado nuevo sin elegir Cargo → debe bloquear el guardado pidiendo seleccionarlo.
- Crear un empleado nuevo con Cargo → al guardar, se abre automáticamente "Nuevo contrato" con el campo Cargo del contrato precargado.
- Editar un empleado existente → NO se abre el contrato automáticamente.
- Aprobar una entrevista de un aspirante externo → se crea el empleado y se abre el formulario de contrato precargado, y al cerrarlo navega a la ficha del empleado.
- Confirmar que la lista de Empleados, la ficha de hoja de vida, el PDF de hoja de vida, el contrato en PDF, el Excel de Reportes y la plantilla de memorandos ya muestran "Cargo" en vez de "Especialidad".
- Confirmar que Programación y Contratos de cliente (que usan "Tipo de servicio") siguen funcionando exactamente igual, sin cambios.
