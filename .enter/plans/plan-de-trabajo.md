# Contrato de empleado: autocargue de cargo y campos salariales desde Tarifas

## Contexto
1. El contrato de empleado (`employee-contract-form-dialog.tsx`) tiene un campo de texto libre "Cargo" (`position_title`) que no se autocompleta desde el empleado.
2. Se piden 4 campos nuevos en el contrato, autocargados desde la tabla maestra **Tarifas** (`wage_rate_parameters`, que ya tiene los códigos `smmlv`, `auxilio_transporte`, `bonificacion`, `auxilio_no_salarial` sembrados):
   - **Salario mínimo legal vigente** (código `smmlv`) — solo lectura, se imprime en el PDF.
   - **Valor auxilio de transporte** (código `auxilio_transporte`) — solo lectura, se imprime en el PDF.
   - **Auxilio no salarial** (código `auxilio_no_salarial`) — autocargado pero **editable**, **no se imprime**.
   - **Bonificación no salarial** (código `bonificacion`) — autocargado pero **editable**, **no se imprime**.
   Los valores se guardan como snapshot en el contrato (igual patrón que `unit_rate` en `client_contract_services`), para no verse afectados si la tarifa maestra cambia después.
3. **Contrato indefinido**: checkbox "Contrato a término indefinido" que al marcarse limpia/oculta la fecha fin.
4. **Empleado**: el campo "Salario base" se renombra a **"Salario estimado"** en toda la interfaz (no se elimina la columna `base_salary` ni su lógica de autocompletado desde costeo del cargo — solo cambia la etiqueta visible, según lo pedido por el usuario).
5. Se elimina de la interfaz del empleado la sección **"Parámetros salariales aplicables"** (la matriz de checkboxes). La tabla maestra `wage_rate_parameters` (Tarifas) permanece intacta. Se borran los datos ya guardados en `employee_wage_selections` (la tabla de selección por empleado), sin eliminar la tabla en sí.

## Backend (migración)
```sql
alter table public.employee_contracts
  add column job_position_id uuid references public.job_positions(id) on delete set null,
  add column minimum_wage_value numeric,
  add column transport_allowance_value numeric,
  add column non_salary_allowance_value numeric,
  add column non_salary_bonus_value numeric,
  add column is_indefinite boolean not null default false;

-- Limpieza pedida: se borran las selecciones de parámetros salariales ya
-- guardadas por empleado. La tabla maestra wage_rate_parameters NO se toca.
delete from public.employee_wage_selections;
```
- `job_position_id`: guarda el cargo autocargado (además de mantener `position_title` como texto para no romper el PDF/impresión existente, que se sigue llenando automáticamente con el nombre del cargo).
- Los 4 valores numéricos son snapshots al momento de crear/guardar el contrato (igual patrón que costeo de servicios).

## Frontend

### `employee-contract-form-dialog.tsx`
- Al abrir el diálogo, cargar `job_positions` (para resolver el nombre) y `wage_rate_parameters` activos (para los 4 autocargues).
- **Cargo**: input deshabilitado (solo lectura) que siempre muestra el nombre del cargo actual del empleado (`employee.job_position_id` → nombre); se guarda tanto `job_position_id` como `position_title` (texto) en el payload.
- Nuevos campos, visibles solo cuando `scope.requires_monthly_rate` (mismo condicional que ya usa "Salario mensual"):
  - "Salario mínimo legal vigente (COP)" — input deshabilitado, autocargado desde `wage_rate_parameters` código `smmlv`.
  - "Auxilio de transporte (COP)" — input deshabilitado, autocargado desde código `auxilio_transporte`.
  - "Auxilio no salarial (COP)" — input editable, precargado desde código `auxilio_no_salarial`; si se edita, prevalece el valor manual al guardar.
  - "Bonificación no salarial (COP)" — input editable, precargado desde código `bonificacion`.
  - Al crear un contrato nuevo, los 4 campos se autocargan desde las tarifas activas; al editar uno existente, se muestran los valores ya guardados (snapshot), sin volver a sobreescribirlos automáticamente.
- **Contrato indefinido**: checkbox "Contrato a término indefinido" junto al campo "Fecha fin"; al marcarlo, el campo fecha fin se deshabilita y se limpia (`end_date: null`, `is_indefinite: true`). Al desmarcarlo, vuelve a ser editable.
- `onSubmit`: agrega `job_position_id`, `minimum_wage_value`, `transport_allowance_value`, `non_salary_allowance_value`, `non_salary_bonus_value`, `is_indefinite` al payload de insert/update.

### `src/lib/pdf.ts` — `generateEmployeeContractPdf`
- En la sección "Condiciones del contrato", agregar dos filas: "Salario mínimo legal vigente" y "Auxilio de transporte" (formateadas como moneda), inmediatamente después de "Salario mensual".
- La vigencia ya usa `contract.end_date ?? "indefinido"`; se ajusta para mostrar "Indefinido" explícitamente cuando `contract.is_indefinite` sea `true` (en vez de depender solo de `end_date` nulo).
- **No se imprime** `non_salary_allowance_value` ni `non_salary_bonus_value` (quedan fuera del PDF, solo visibles/editables en el formulario).

### `employee-form-dialog.tsx`
- Renombrar la etiqueta del campo `base_salary` de "Salario base (COP)" a **"Salario estimado (COP)"** (sin tocar la columna ni la lógica de autocompletado por costeo).
- Eliminar por completo el bloque "Parámetros salariales aplicables" (estado `wageRates`, `wageSelections`, `toggleWageParameter`, `setWageQuantity`, `estimatedTotal`, el JSX de la matriz, la carga de `employee_wage_selections` en el `useEffect`, y el bloque de sincronización delete/insert en `onSubmit`).
- Ajustar el texto de ayuda del total estimado, si aplica, ya que desaparece el bloque de parámetros (el campo de salario estimado queda solo, sin el resumen combinado).

### Otras referencias a renombrar (mismo texto visible, sin tocar nombres de columna/clave internos)
- `src/lib/pdf.ts` (`generateEmployeeFullRecordPdf`): etiqueta "Salario base" → "Salario estimado" en la matriz de datos generales.
- Cualquier otra etiqueta visible "Salario base" encontrada en `Employees.tsx` / `Reports.tsx` (solo el texto de la columna visible al usuario, no la clave interna `base_salary`/`salario_base`).

## Archivos a editar
- Migración nueva (columnas en `employee_contracts`, limpieza de `employee_wage_selections`).
- `src/components/employees/employee-contract-form-dialog.tsx`
- `src/components/employees/employee-form-dialog.tsx`
- `src/lib/pdf.ts` (`generateEmployeeContractPdf`, `generateEmployeeFullRecordPdf`)
- `src/pages/Employees.tsx` / `src/pages/Reports.tsx` (solo si tienen la etiqueta visible "Salario base")

## Fuera de alcance
- No se elimina la columna `base_salary` de `employees` ni su uso en entrevistas/reportes/PDF (solo cambia la etiqueta visible a "Salario estimado", según lo pedido).
- No se elimina la tabla `wage_rate_parameters` (Tarifas) ni su panel de gestión — sigue siendo la fuente de los autocargues.
- No se elimina la tabla `employee_wage_selections`; solo se borran sus filas actuales y se retira la funcionalidad de la interfaz de empleado.

## Implementation checklist
- [passed] Migración: `employee_contracts` gana `job_position_id`, `minimum_wage_value`, `transport_allowance_value`, `non_salary_allowance_value`, `non_salary_bonus_value`, `is_indefinite`; se borran las filas de `employee_wage_selections`.
- [passed] `employee-contract-form-dialog.tsx`: cargo autocargado y de solo lectura desde `employee.job_position_id`; 4 campos salariales autocargados desde `wage_rate_parameters` (2 solo lectura, 2 editables); checkbox de contrato indefinido que limpia/deshabilita la fecha fin.
- [passed] `generateEmployeeContractPdf`: imprime "Salario mínimo legal vigente" y "Auxilio de transporte"; muestra "Indefinido" cuando `is_indefinite`; nunca imprime los dos campos no salariales.
- [passed] `employee-form-dialog.tsx`: etiqueta renombrada a "Salario estimado"; bloque completo de "Parámetros salariales aplicables" eliminado (estado, efectos y JSX).
- [passed] Etiquetas visibles "Salario base" renombradas a "Salario estimado" en `generateEmployeeFullRecordPdf` y en cualquier columna visible de `Employees.tsx`/`Reports.tsx`.

## Verification checklist
- [manual-required] Crear un contrato nuevo para un empleado con cargo asignado → el campo Cargo muestra el cargo actual, deshabilitado, y coincide con la ficha del empleado.
- [manual-required] Al crear el contrato, los 4 campos salariales se autocargan con los valores vigentes de Tarifas (`smmlv`, `auxilio_transporte`, `auxilio_no_salarial`, `bonificacion`).
- [manual-required] Editar manualmente "Auxilio no salarial" y "Bonificación no salarial" antes de guardar → el valor editado persiste tras guardar y al reabrir el contrato.
- [manual-required] Marcar "Contrato a término indefinido" → el campo fecha fin se deshabilita/limpia; al guardar, el PDF muestra "Indefinido".
- [manual-required] Descargar el PDF del contrato → aparecen "Salario mínimo legal vigente" y "Auxilio de transporte"; NO aparecen "Auxilio no salarial" ni "Bonificación no salarial".
- [manual-required] En el formulario de empleado, el campo se ve como "Salario estimado" y la sección "Parámetros salariales aplicables" ya no existe.
- [manual-required] Un empleado que antes tenía parámetros salariales seleccionados ya no los tiene (datos borrados) sin errores al abrir su ficha.
- [passed] Build/lint del proyecto sin errores tras los cambios.
