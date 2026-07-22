# Plan: Comentarios del entrevistador + Aprobación de entrevista → alta de empleado + registro en hoja de vida

## Alcance confirmado
1. **Comentarios del entrevistador**: un solo campo de texto general ("Comentarios / recomendación del entrevistador"), usando la columna `interviews.notes` que ya existe en la base de datos pero no se muestra en pantalla.
2. **Botón "Aprobar entrevista"**: visible solo para Admin, Director Operativo, Coordinador RRHH (mismos roles que ya gestionan entrevistas); habilitado solo cuando la entrevista está en estado "Completada" y aún no ha sido aprobada.
3. **Al aprobar**:
   - Si la entrevista **ya estaba vinculada a un empleado activo** (aspirante interno) → solo se registra la aprobación (usuario que aprueba + fecha/hora), sin crear un empleado duplicado.
   - Si la entrevista es de un **aspirante externo** (sin empleado vinculado) → se crea un nuevo registro en `employees` con los datos ya capturados en la entrevista (nombre, documento, teléfono, cargo, aspiración salarial como salario base sugerido), se vincula `interviews.employee_id` al nuevo empleado, se registra la aprobación, y se navega a la ficha del empleado (`/empleados/:id`) para completar el resto de datos (EPS/ARL/fondos, especialidad, etc.) y proceder con el proceso contractual (ya existente en esa página).
4. **Registro de quién aprobó**: nuevas columnas `interviews.approved_by` (usuario) y `interviews.approved_at` (fecha/hora), visibles en el detalle de la entrevista.
5. **Visible en la hoja de vida del empleado**: nueva pestaña "Entrevistas" en `EmployeeRecord.tsx` listando las entrevistas vinculadas a ese empleado (fecha, cargo, puntaje, estado, quién y cuándo se aprobó), y una nueva sección en el PDF de hoja de vida (`generateEmployeeFullRecordPdf` / `generateEmployeeRecordsBatchPdf`) con el mismo resumen.
6. Adicional necesario para "completar datos del empleado": se agrega un botón **"Editar datos"** en `EmployeeRecord.tsx` que abre el mismo `EmployeeFormDialog` ya usado en la lista de Empleados, para poder completar la ficha sin volver a la lista.

## 1. Base de datos
```sql
alter table public.interviews
  add column approved_by uuid references public.profiles(id) on delete set null,
  add column approved_at timestamptz;
```
No se requiere tocar RLS: las políticas de escritura de `interviews` (`interviews_write_admin_do_rrhh`) y de inserción en `employees` (`employees_write_admin_rrhh`) ya cubren estas operaciones para los roles indicados. No se agrega un nuevo estado de entrevista (se mantiene `en_progreso`/`completada`); "aprobada" se representa con `approved_at IS NOT NULL`.

## 2. Frontend — Detalle de entrevista (`src/pages/InterviewDetail.tsx`)
- Se carga además el mapa de nombres de perfiles (`profiles`) para mostrar quién entrevistó y quién aprobó.
- Nueva tarjeta/sección "Comentarios del entrevistador": `Textarea` controlada vinculada a `interview.notes`, con botón "Guardar comentarios" (update simple a `interviews.notes`).
- Nueva sección "Aprobación":
  - Si `approved_at` existe → Badge "Aprobada por {nombre} el {fecha}".
  - Si no existe y `canManage && status === 'completada'` → botón "Aprobar entrevista" (ícono `CheckCheck` o similar):
    - Si `interview.employee_id` ya existe → `update interviews set approved_by, approved_at`.
    - Si no existe → valida que `candidate_document` no esté vacío (si falta, muestra error pidiendo completarlo antes de aprobar); inserta en `employees` (`full_name`, `document_id`, `phone`, `job_position_id`, `base_salary: salary_expectation`, `status: 'activo'`, `specialty: 'otro'` por defecto); si falla por documento duplicado u otro error, muestra el mensaje y no aprueba; si tiene éxito, actualiza `interviews.employee_id/approved_by/approved_at` y navega a `/empleados/{nuevoId}`.
  - Si `status !== 'completada'` y no aprobada → texto informativo "Completa todas las preguntas para poder aprobar".

## 3. Frontend — Ficha del empleado (`src/pages/EmployeeRecord.tsx`)
- Se agrega carga de `interviews` (`eq("employee_id", id)`) y del mapa de perfiles para mostrar quién aprobó.
- Nueva pestaña "Entrevistas" en el `Tabs` existente: tabla con Fecha, Cargo aspirado, Puntaje, Estado, Aprobada por/fecha, y botón "Ver detalle" que navega a `/entrevistas/:id`.
- Nuevo botón "Editar datos" (ícono `Pencil`) junto a "Descargar hoja de vida (PDF)", que abre `EmployeeFormDialog` (mismo componente reutilizado) para esa ficha, con `onSaved` recargando la página.

## 4. PDF (`src/lib/pdf.ts`)
- `EmployeeFullRecordInput`: se agrega `interviews: Interview[]` y `approvedByMap: Map<string, string>` (opcional con default vacío).
- `drawEmployeeRecordSection`: nueva sección "Proceso de selección (entrevistas)" (mismo estilo de tabla que las demás secciones) con columnas Fecha, Cargo aspirado, Puntaje, Estado, Aprobada por.
- `Employees.tsx` (impresión agrupada) y `EmployeeRecord.tsx` (descarga individual) pasan `interviews`/`approvedByMap` obtenidos con una consulta adicional (`interviews` por `employee_id`, `profiles` para nombres).

## Archivos a crear/modificar
- Migración SQL: `approved_by`, `approved_at` en `interviews`.
- `src/pages/InterviewDetail.tsx` — comentarios + aprobación.
- `src/pages/EmployeeRecord.tsx` — tab Entrevistas + botón Editar datos.
- `src/pages/Employees.tsx` — incluir entrevistas/aprobadores al generar el PDF agrupado.
- `src/lib/pdf.ts` — nueva sección de entrevistas en la hoja de vida.

## Verificación
- Completar una entrevista de un aspirante externo, agregar comentarios del entrevistador, y aprobarla: confirmar que se crea el empleado, la entrevista queda vinculada y marcada como aprobada con usuario/fecha.
- Ir a la ficha del nuevo empleado, usar "Editar datos" para completar EPS/ARL/etc., y crear su contrato desde la pestaña Contratos ya existente.
- Confirmar que la pestaña "Entrevistas" de esa ficha muestra la entrevista aprobada.
- Descargar la hoja de vida en PDF y confirmar que aparece la sección de la entrevista con quién la aprobó.
- Aprobar una entrevista que ya estaba vinculada a un empleado activo y confirmar que NO se crea un empleado duplicado, solo se registra la aprobación.
