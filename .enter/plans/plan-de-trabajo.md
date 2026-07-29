# Recargos configurables por tipo de turno + corrección de recargo dominical

## Contexto

Hoy `shift_types` solo tiene una bandera `counts_as_work` (cuenta o no como
tiempo trabajado). El motor de liquidación (`classifyDay` en
`payroll-engine.ts`) aplica los recargos (nocturno, extra, dominical/festivo)
de forma **global e incondicional** a cualquier turno que cuente como
trabajo, sin poder desactivarlos por tipo de turno. El usuario necesita casos
como "un turno que se paga en domingo pero sin el recargo dominical" — hoy
imposible de modelar.

Además se detectó y se corrige una inconsistencia real: la vista previa en
**Nómina → Turnos** ya aplica el recargo dominical/festivo en domingos
comunes, pero la **liquidación real** (`buildPayrollRunLine`) solo lo aplica
en festivos oficiales/días especiales, nunca en domingos. Se alinean ambas
para que domingos SIEMPRE reciban recargo dominical (salvo que el turno lo
desactive con la nueva bandera).

## Diseño

Se agregan 3 banderas booleanas a `shift_types`, todas `true` por defecto
(preservando el comportamiento actual para turnos existentes):
- `applies_night_surcharge`: si el turno aplica recargo nocturno/extra
  nocturna en horas nocturnas trabajadas.
- `applies_sunday_holiday_surcharge`: si el turno aplica recargo
  dominical/festivo cuando el día cae en domingo o festivo. Si es `false`,
  esas horas se liquidan como si fueran un día normal (ordinaria/nocturna
  según corresponda, con o sin recargo nocturno según la bandera anterior).
- `applies_overtime_surcharge`: si el turno aplica el recargo de horas
  extra (diurna/nocturna, incluida la extra dominical/festiva) cuando se
  superan las horas de la jornada máxima diaria. Si es `false`, las horas
  que excedan el umbral se pagan a la tarifa base (sin el recargo de
  extra), pero conservando el recargo nocturno/dominical si aplica.

## Cambios en el motor (`src/lib/payroll-engine.ts`)

- `EngineShiftType`: se agregan los 3 campos booleanos.
- `classifyDay` gana un 4º parámetro `surcharges: { night: boolean; sundayHoliday: boolean; overtime: boolean }`:
  - Si `!sundayHoliday`, se ignora el flag `isHoliday` recibido (se trata el
    día como no festivo) → las horas van a `ordinary_day`/`recargo_nocturno`/
    `extra_diurna`/`extra_nocturna` en vez de a las columnas dominicales.
  - Si `!night`, las horas nocturnas ordinarias no reciben recargo (se
    calculan aparte con recargo 0%, se sigue reportando `recargo_nocturno`
    como horas pero su % de recargo aplicado es 0 en el cálculo de pago,
    ver siguiente punto).
  - Si `!overtime`, las horas que excedan el umbral se reclasifican como
    ordinarias/recargo-nocturno (no como extra), preservando solo el
    recargo nocturno/dominical si aplican.
- Como el recargo real ya no depende solo de la categoría sino también de
  las banderas del turno, `buildPayrollRunLine` deja de usar los porcentajes
  fijos por categoría (`recargo_nocturno`, `hora_extra_diurna`, etc.)
  incondicionalmente: aplica el % correspondiente solo si la bandera del
  turno lo permite; si no, aplica 0% para ese componente mientras conserva
  las horas en la categoría para trazabilidad, o se reclasifica (para
  overtime) según arriba. Esto se centraliza con un pequeño refactor de
  `classifyDay` para que reciba las banderas y devuelva, junto a las horas,
  los recargos aplicables ya resueltos por categoría (evita duplicar la
  lógica condicional en cada punto de multiplicación).
- **Corrección del recargo dominical**: `buildPayrollRunLine` pasa a
  `classifyDay` `holiday || isSunday(dateIso)` en vez de solo `holiday`,
  igual que ya hace `ShiftSchedule.tsx`. Esto es lo que estaba desalineado.

## Migración de base de datos

`alter table public.shift_types add column applies_night_surcharge boolean not null default true`,
igual para `applies_sunday_holiday_surcharge` y `applies_overtime_surcharge`
(todas `default true`, sin necesidad de backfill porque el default ya
preserva el comportamiento actual de todos los turnos existentes). RLS ya
existente en la tabla cubre las nuevas columnas sin cambios adicionales.

## UI: `src/components/master-data/shift-types-panel.tsx`

- 3 nuevos checkboxes en el formulario (crear/editar), agrupados bajo un
  encabezado "Recargos aplicables" junto al ya existente "Cuenta como
  tiempo trabajado":
  - "Aplica recargo nocturno"
  - "Aplica recargo dominical/festivo"
  - "Aplica recargo de horas extra"
- 3 columnas nuevas en la tabla de listado (con `<Checkbox disabled>`, mismo
  patrón que la columna "Cuenta" ya existente).
- Texto de ayuda actualizado explicando el caso de uso (ej. "desactiva el
  recargo dominical para turnos que se pagan en domingo sin ese recargo").

## Propagación a los consumidores existentes

- `src/pages/ShiftSchedule.tsx` (`computeShiftValueInfo`): al construir el
  `EngineShiftType` desde el `ShiftType` de Supabase, se agregan los 3
  campos nuevos; se pasa el objeto de banderas a `classifyDay` igual que el
  motor real, para que la vista previa siga siendo un espejo exacto de la
  liquidación.
- `src/pages/PayrollRuns.tsx` (`handleLiquidate`): al mapear `shiftRes.data`
  a `EngineShiftType`, se agregan los 3 campos nuevos desde la fila de
  `shift_types`.
- `src/lib/types.ts`: `ShiftType` es un alias de `Tables<"shift_types">`, se
  actualiza automáticamente al regenerarse los tipos tras la migración; no
  requiere cambio manual.

## Implementation checklist
- [passed] Migración: `shift_types` gana `applies_night_surcharge`,
      `applies_sunday_holiday_surcharge`, `applies_overtime_surcharge`
      (todas `boolean not null default true`).
- [passed] `EngineShiftType` en `payroll-engine.ts` incluye las 3 banderas.
- [passed] `classifyDay` recibe las banderas y respeta cada una: nocturno,
      dominical/festivo (incluye domingos), horas extra.
- [passed] `buildPayrollRunLine` pasa `holiday || isSunday(dateIso)` a
      `classifyDay` (corrige la inconsistencia de recargo dominical en
      domingos) y pasa las banderas del turno del día.
- [passed] `buildPayrollRunLine` aplica el % de recargo por categoría solo si la
      bandera del turno lo permite (0% si está desactivada), sin romper la
      trazabilidad de horas por categoría en `detail`.
- [passed] `shift-types-panel.tsx`: 3 checkboxes nuevos en el formulario + 3
      columnas nuevas en la tabla + payload de insert/update actualizado.
- [passed] `ShiftSchedule.tsx` (`computeShiftValueInfo`): construye
      `EngineShiftType` con las 3 banderas y pasa `isHoliday || isSunday` +
      banderas a `classifyDay`, igual que el motor real.
- [passed] `PayrollRuns.tsx` (`handleLiquidate`): mapea las 3 banderas al
      construir `EngineShiftType` desde `shift_types`.
- [passed] Turnos existentes (Mañana, Tarde, Noche, Turno 12h, Turno 24h,
      Descanso, Vacaciones, Incapacidad, Ausencia) conservan comportamiento
      idéntico tras la migración (todas las banderas en `true` por defecto).

## Verification checklist
- [manual-required] Crear un tipo de turno nuevo con "Aplica recargo dominical/festivo"
      desmarcado; asignarlo a un empleado en un domingo; confirmar en la
      vista previa de Turnos y en la Liquidación que esas horas se pagan
      como ordinarias/nocturnas sin el recargo del 75%, con el mismo valor
      en ambas pantallas.
    - [manual-required] Repetir con "Aplica recargo nocturno" desmarcado en un turno
      nocturno: confirmar que las horas nocturnas se pagan a la tarifa
      base sin el 35%.
    - [manual-required] Repetir con "Aplica recargo de horas extra" desmarcado en un
      turno de 12h: confirmar que las horas que exceden la jornada máxima
      diaria se pagan a tarifa base (ordinaria) en vez de extra.
    - [manual-required] Confirmar que un turno normal (todas las banderas en `true`,
      comportamiento por defecto) da el mismo resultado que antes de este
      cambio, en un día festivo, un domingo y un día normal con horas
      extra.
    - [manual-required] Confirmar que un turno "Descanso" (no cuenta como tiempo
      trabajado) sigue sin generar ningún valor, sin verse afectado por las
      nuevas banderas.
    - [manual-required] Liquidar un mes con turnos en domingo (sin festivo oficial) y
      confirmar que ahora sí aplican el recargo dominical del 75% (antes no
      lo aplicaba), verificando que coincide con lo que ya mostraba la
      vista previa de Turnos.
    - [passed] `pnpm lint` y build sin errores.
