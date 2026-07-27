# Importar candidato desde entrevista al crear empleado + fecha de contrato desde fecha de ingreso

## Contexto
1. Hoy la única forma de convertir una entrevista en empleado es aprobarla desde `InterviewDetail.tsx` (botón "Aprobar entrevista"), lo que crea el empleado con solo 4 campos (`full_name`, `document_id`, `phone`, `job_position_id`, `base_salary`) sin pasar por el formulario completo. Se pide agregar una segunda vía: desde **Empleados → Nuevo empleado**, poder importar los datos desde una entrevista ya **completada** (`status = 'completada'`) que aún no tenga empleado asociado (`employee_id is null`).
2. Además, en el contrato de empleado, la **Fecha inicio** debe autocargarse desde la **fecha de ingreso** (`hire_date`) definida en la ficha del empleado, permaneciendo editable para ese contrato específico.

## Diseño

### 1. Nuevo diálogo `src/components/employees/import-from-interview-dialog.tsx`
- Lista las entrevistas con `status = 'completada'` y `employee_id is null` (candidatos completados aún no convertidos en empleados), mostrando nombre, documento, cargo aspirado y fecha.
- Buscador simple por nombre/documento (mismo patrón que otros listados).
- Al seleccionar una entrevista, se cierra el diálogo y se invoca un callback `onSelect(interview)` con los datos para precargar el formulario de empleado.
- Reutiliza el tipo `Interview` y `INTERVIEW_STATUS_LABELS` ya existentes; usa el mismo patrón visual de `AlertDialog`/`Dialog` + `Table` que ya usan `Employees.tsx`/`Interviews.tsx`.

### 2. `employee-form-dialog.tsx`
- Nueva prop opcional `prefillFromInterview?: Interview | null`.
- Cuando se abre con `prefillFromInterview` (y no es edición), los `values` del formulario se precargan con: `full_name` (candidate_name), `document_id` (candidate_document), `phone` (candidate_phone), `job_position_id` (job_position_id de la entrevista, si existe), `base_salary` (salary_expectation) — mismo mapeo que ya usa `handleApprove` en `InterviewDetail.tsx`, pero ahora pasando por el formulario completo (con validación, foto, EPS/ARL/fondos, fecha de ingreso, etc. en vez de un insert directo).
- Al guardar exitosamente un empleado creado desde una entrevista, además de `onCreated`, se actualiza esa entrevista (`employee_id = nuevoEmpleado.id`) para que quede vinculada y no vuelva a aparecer como "pendiente de importar" (evita duplicados). Esto se hace en el componente padre (`Employees.tsx`) vía el callback `onCreated`, no dentro del propio diálogo de empleado (mantiene el diálogo desacoplado de la lógica de entrevistas).

### 3. `Employees.tsx`
- Nuevo botón "Importar desde entrevista" junto a "Nuevo empleado" (mismo `canManage`), ícono `ClipboardCheck` o `UserCheck`.
- Estado `importInterviewOpen` para el nuevo diálogo, y `selectedInterview: Interview | null` para pasar al `EmployeeFormDialog` vía `prefillFromInterview`.
- Al seleccionar una entrevista en el diálogo de importación → se abre `EmployeeFormDialog` (modo creación) con `prefillFromInterview={selectedInterview}`.
- En el `onCreated` del `EmployeeFormDialog` (que ya existe y hoy abre el prompt de contrato `contractPromptEmployee`), si había una `selectedInterview`, además se hace `supabase.from("interviews").update({ employee_id: nuevoEmpleado.id }).eq("id", selectedInterview.id)` y se limpia el estado.

### 4. `employee-contract-form-dialog.tsx` — Fecha inicio autocargada desde fecha de ingreso
- Al crear un contrato nuevo (no en edición), si `employee.hire_date` existe, se usa como valor inicial de `start_date` (en vez de quedar vacío). El campo permanece editable (input de fecha normal, sin `disabled`), confirmado con el usuario.
- Se implementa igual que el patrón ya usado para `position_title`/autocargue de cargo: en los `values` del `useForm` (`start_date: contract?.start_date ?? employee?.hire_date ?? ""`), sin necesidad de un `useEffect` adicional ya que `values` ya reacciona a cambios del prop `employee`.

## Archivos a crear
- `src/components/employees/import-from-interview-dialog.tsx`

## Archivos a editar
- `src/components/employees/employee-form-dialog.tsx` (prop `prefillFromInterview`, precarga de valores)
- `src/pages/Employees.tsx` (botón, diálogo, vínculo `interview.employee_id` tras crear)
- `src/components/employees/employee-contract-form-dialog.tsx` (fecha inicio autocargada desde `employee.hire_date`)

## Fuera de alcance
- No se modifica el flujo existente de aprobación directa desde `InterviewDetail.tsx` (sigue funcionando igual, como atajo rápido).
- No se agrega un botón de importar en `InterviewDetail.tsx`; el nuevo flujo vive únicamente en `Employees.tsx`, según lo solicitado.

## Implementation checklist
- [passed] Crear `import-from-interview-dialog.tsx`: lista entrevistas `completada` + `employee_id is null`, buscador, selección con callback.
- [passed] `employee-form-dialog.tsx`: prop `prefillFromInterview`, precarga de `full_name`, `document_id`, `phone`, `job_position_id`, `base_salary` al crear.
- [passed] `Employees.tsx`: botón "Importar desde entrevista", estados del diálogo y de la entrevista seleccionada, actualización de `interviews.employee_id` tras crear el empleado.
- [passed] `employee-contract-form-dialog.tsx`: `start_date` se precarga desde `employee.hire_date` al crear un contrato nuevo, permaneciendo editable.

## Verification checklist
- [manual-required] Con una entrevista en estado "Completada" y sin empleado asociado → aparece en la lista de importación.
- [manual-required] Una entrevista "En progreso" o ya vinculada a un empleado → NO aparece en la lista.
- [manual-required] Importar una entrevista → el formulario de "Nuevo empleado" abre con nombre, documento, teléfono, cargo y salario estimado precargados; el usuario puede completar el resto (foto, EPS/ARL, fecha de ingreso) antes de guardar.
- [manual-required] Tras guardar, la entrevista importada queda con `employee_id` asignado y desaparece de la lista de pendientes por importar.
- [manual-required] Crear un contrato nuevo para un empleado con fecha de ingreso definida → "Fecha inicio" aparece precargada con esa fecha y se puede modificar antes de guardar.
- [manual-required] Build/lint del proyecto sin errores tras los cambios.
