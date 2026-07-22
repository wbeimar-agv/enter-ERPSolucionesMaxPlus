# Plan: Horario y días de la semana por línea de servicio contratado (no a nivel de todo el contrato)

## Alcance confirmado
1. **`shift_start_time`, `shift_end_time`, `days_of_week`** se eliminan de `client_contracts` (nivel contrato) y pasan a vivir en `client_contract_services` (nivel de cada línea de servicio contratado), porque distintos tipos de servicio dentro del mismo contrato pueden ejecutarse en horarios/días distintos.
2. Los interruptores del tipo de contrato "Horario" (`requires_shift_times`) y "Días de la semana" (`requires_days_of_week`) siguen controlando si esos campos aparecen, pero ahora aplican **dentro de cada línea de servicio** en vez de a nivel de contrato completo.
3. Al crear una asignación de personal, se **deja de sugerir automáticamente** horario/días desde el contrato del cliente (ya no hay un horario único de contrato); solo se sigue sugiriendo el tipo de servicio si aplica. El usuario digita horario/días manualmente en la asignación, como hoy hace con cualquier otro campo editable.

## 1. Base de datos
```sql
alter table public.client_contract_services
  add column shift_start_time time,
  add column shift_end_time time,
  add column days_of_week text[] not null default '{}'::text[];

alter table public.client_contracts
  drop column shift_start_time,
  drop column shift_end_time,
  drop column days_of_week;
```

## 2. Frontend — tipos
**`src/lib/types.ts`**: `ClientContract` y `ClientContractService` se regeneran automáticamente desde Supabase tras la migración (ya no hace falta tocar tipos manuales).

## 3. Frontend — `src/components/clients/contract-form-dialog.tsx`
- Se elimina el bloque de nivel-contrato "Hora inicio turno" / "Hora fin turno" (inputs `shift_start_time`/`shift_end_time`) y el bloque "Días de la semana pactados" (checkboxes `selectedDays` a nivel de contrato) — junto con sus campos en el schema Zod, sus `useState`/`useEffect` de sincronización, y su lógica en `onSubmit`.
- La interfaz `ServiceLine` gana `shift_start_time: string`, `shift_end_time: string`, `days_of_week: string[]`.
- Dentro de cada fila de "Servicios contratados": si `scope.requires_shift_times`, se agregan dos inputs `time` (inicio/fin turno) en esa fila; si `scope.requires_days_of_week`, se agrega un selector compacto de días (checkboxes pequeños, mismo `DAYS_OF_WEEK`) en esa fila. Ambos bloques respetan el mismo `scope` ya calculado desde el tipo de contrato seleccionado.
- Al cargar un contrato existente, las filas (`serviceLines`) leen también `shift_start_time`/`shift_end_time`/`days_of_week` desde `client_contract_services`.
- Al guardar (`onSubmit`), el insert de `client_contract_services` incluye `shift_start_time`, `shift_end_time`, `days_of_week` de cada línea; el payload de `client_contracts` ya no incluye esos 3 campos.

## 4. Frontend — `src/lib/pdf.ts` (`generateContractPdf`)
- Se quita la fila "Horario" y "Días pactados" de la matriz de "Condiciones del contrato" (ya no existen a nivel de contrato).
- La tabla "Servicios contratados" del PDF gana columnas "Horario" y "Días" por cada línea (cuando el contrato tenga filas), mostrando el horario/días específico de cada servicio.
- `generateAllContractsPdf`/`Reports.tsx`: no usan estos campos directamente hoy (según lo investigado), no requieren cambios adicionales.

## 5. Frontend — `src/components/assignments/assignment-form-dialog.tsx`
- Se elimina el `useEffect` que auto-sugiere `shift_start_time`/`shift_end_time`/`days_of_week` desde `client_contracts` (ya no existen esas columnas ahí). Se conserva (si se desea mantener alguna sugerencia) solo la idea de tipo de servicio — pero como el tipo de servicio de Asignaciones es el catálogo fijo (`employee_specialty`) y no coincide 1:1 con las nuevas líneas de servicio del contrato, y para no generar falsas coincidencias, se elimina también la sugerencia de `service_type` asociada a esta consulta (queda el campo tal cual, el usuario lo selecciona manualmente). Se remueve la consulta a `client_contracts` para defaults y el toast informativo asociado.

## Archivos a crear/modificar
- Migración SQL: mover columnas de `client_contracts` a `client_contract_services`.
- `src/components/clients/contract-form-dialog.tsx` — mover horario/días a nivel de línea de servicio.
- `src/lib/pdf.ts` — ajustar `generateContractPdf` (quitar horario/días de nivel contrato, agregarlos a la tabla de servicios).
- `src/components/assignments/assignment-form-dialog.tsx` — quitar sugerencia automática basada en el contrato del cliente.

## Verificación
- Crear un contrato con dos líneas de servicio (ej. Aseo con turno 6:00-14:00 lunes a viernes, y Jardinería con turno 8:00-12:00 solo martes y jueves) y confirmar que cada línea guarda su propio horario/días.
- Confirmar que el tipo de contrato con "Horario" desactivado oculta los inputs de horario en cada línea, y lo mismo para "Días de la semana".
- Descargar el PDF del contrato y confirmar que la tabla de servicios muestra el horario y los días de cada línea.
- Crear una nueva asignación de personal y confirmar que ya no aparece el toast de "se sugirieron horario y servicio" ni se autocompletan esos campos; el usuario los digita manualmente sin problema.
