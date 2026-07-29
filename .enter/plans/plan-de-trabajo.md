# Módulo "Marcaciones" (control de asistencia con QR) dentro de Empleados

## Contexto

Se pide un submódulo de marcación de tarjeta digital: el empleado escanea un
QR fijo pegado en la sede del cliente para marcar ingreso/salida, el sistema
calcula horas trabajadas por día y las compara contra lo programado en
**Nómina → Turnos** (`monthly_shift_schedules`/`monthly_shift_entries`), y
genera alertas descargables cuando alguien no marcó ingreso según su turno.

Decisiones confirmadas con el usuario:
1. El QR es **fijo por sede/cliente** (se imprime y pega en la entrada). El
   empleado ya tiene sesión iniciada en su celular; el QR solo identifica
   **dónde** está marcando. Cédula, nombre, cargo y cliente se resuelven
   automáticamente cruzando el empleado autenticado con la base de datos, no
   se codifican en el QR.
2. Para aceptar una marcación, debe existir una **asignación activa**
   (`assignments`) del empleado con el cliente del punto de marcación; si no,
   se rechaza. Esto se aplica en la política RLS de inserción (no es una
   decisión de privilegio hecha en el cliente).
3. La alerta de "no marcó ingreso" usa un **umbral en minutos configurable**
   en Tarifas (nuevo parámetro `tolerancia_marcacion_minutos`, default 15).

**Simplificación explícita**: no existe infraestructura de notificaciones
push/cron en este proyecto. Las "alertas" son un panel en vivo dentro del
módulo + reportes descargables (Excel/PDF) bajo demanda, tal como pidió el
usuario ("la notificación puede ser un archivo de excel y un pdf que se
pueda descargar"), no un envío automático.

## Modelo de datos (nuevas migraciones)

**1. `wage_rate_parameters`**: agregar valor de enum `minuto` a `wage_unit`
(migración separada, igual patrón que se usó para `hora`). Sembrar
`tolerancia_marcacion_minutos` (15, unidad `minuto`) por empresa/vigencia,
igual patrón `insert ... cross join companies where not exists`.

**2. `attendance_checkpoints`** (puntos de marcación, uno por sede/cliente):
`id, company_id, client_id (fk clients), site_id (fk client_sites, nullable),
name, qr_token uuid unique default gen_random_uuid(), status, created_at`.
RLS: select por compañía (todos los roles autenticados, porque el empleado
necesita resolver el token al escanear); insert/update/delete restringido a
`CAN_MANAGE_ATTENDANCE_CHECKPOINTS` (nuevo, `["admin","coordinador_rrhh"]`).
`trg_set_company_id` + `trg_audit_log` (tiene `company_id`, no repite el bug
de tablas hijas ya corregido antes).

**3. `attendance_records`** (eventos de marcación, log crudo):
`id, company_id, employee_id (fk employees), checkpoint_id (fk
attendance_checkpoints), client_id (fk clients, snapshot al momento de
marcar), type text check in ('ingreso','salida'), marked_at timestamptz not
null default now() (servidor, no editable por el cliente), marked_date date
not null (fecha local calculada por el cliente al momento de marcar, mismo
patrón que `scheduled_date` en otros módulos), created_by, created_at`.
RLS:
- select: compañía + (`is_staff` o `employee_id = get_current_employee_id`).
- insert: compañía + (`employee_id = get_current_employee_id(auth.uid())`
  AND `exists(select 1 from assignments a where a.employee_id =
  attendance_records.employee_id and a.client_id = attendance_records.client_id
  and a.status='activa')`) **OR** `is_staff(auth.uid())` (para que un
  supervisor pueda marcar/corregir en nombre de un empleado). Esta condición
  de asignación activa es la regla de negocio pedida por el usuario,
  aplicada en RLS, no en el cliente.
- update/delete: solo `CAN_DELETE_RECORDS` (admin), para correcciones.
`trg_set_company_id` + `trg_audit_log`.

## Dependencia nueva

`jsqr` (decodificador QR puro, sin UI) — se agrega con `add_dependency`. La
librería `qrcode` (generación) ya está instalada y ya se usa en
`company-profile-panel.tsx`.

## Componentes nuevos

- **`src/components/shared/qr-scan-button.tsx`**: replica el patrón de
  `camera-capture-button.tsx` (getUserMedia, manejo de permisos/errores) pero
  en vez de capturar una foto, muestrea frames del video cada ~300ms con
  `jsQR` hasta decodificar un valor, y lo devuelve por `onScan(value)`.
- **`src/components/attendance/attendance-checkpoint-form-dialog.tsx`**: CRUD
  de puntos de marcación (cliente, sede opcional, nombre), mismo patrón que
  `shift-types-panel.tsx`. Incluye botón "Descargar QR" que genera un PDF con
  el QR (vía `QRCode.toDataURL`, igual que `company-profile-panel.tsx`) +
  nombre del punto/cliente/dirección, listo para imprimir y pegar en el sitio.

## Página nueva: `src/pages/Attendance.tsx` ("Marcaciones")

Pestañas según rol:
- **"Escanear"** (todos los roles): botón grande que abre `QrScanButton`;
  al decodificar, resuelve el `checkpoint` por `qr_token`, valida sesión
  (`profile.employee_id`), inserta el evento `ingreso` o `salida` (se decide
  automáticamente: si el último evento del día es `ingreso` sin `salida`
  posterior, el próximo escaneo en ese punto registra `salida`; si no, registra
  `ingreso`). Muestra confirmación con nombre del punto, cliente y hora.
  Si el insert falla por RLS (sin asignación activa), muestra el mensaje de
  error claro devuelto por Enter Cloud.
- **"Mis marcaciones"** (todos los roles): tabla simple de sus propios
  eventos del mes (fecha, tipo, hora, punto/cliente).
- **"Reporte"** (staff: admin, director_operativo, coordinador_rrhh,
  supervisor): matriz mensual tipo `ShiftSchedule.tsx` (filtros por área,
  cargo, cliente, empleado; columnas = días del mes). Por cada empleado, 3
  filas: **Marcado** (horas trabajadas, emparejando cronológicamente cada
  `ingreso` con el siguiente `salida`, asignando la sesión al día del
  `ingreso` — soporta turnos que cruzan medianoche), **Programado** (horas
  del turno de `monthly_shift_entries`/`shift_types` de ese día, mismo cálculo
  simple de duración ya usado en `ShiftSchedule.tsx`/`pdf.ts`), y
  **Diferencia** (marcado − programado). Columna "Total mes" al final de
  cada fila. Exportación a Excel y PDF con 3 alcances: por empleado, por
  cliente, todos los empleados.
- **"Alertas"** (mismo staff): para el día seleccionado (default: hoy), lista
  empleados con turno programado (`counts_as_work` + `start_time`) cuya hora
  de inicio + `tolerancia_marcacion_minutos` ya pasó y que no tienen evento
  `ingreso` ese día. Columnas: empleado, documento, cargo, cliente/sede
  esperado, hora de ingreso programada, minutos de retraso. Exportable a
  Excel y PDF.
- **"Puntos de marcación"** (solo `CAN_MANAGE_ATTENDANCE_CHECKPOINTS`): CRUD
  de `attendance_checkpoints` + descarga de QR por punto.

## PDF/Excel (`src/lib/pdf.ts`, `src/lib/excel.ts`)

- `generateAttendanceReportPdf` (rejilla mensual landscape, mismo estilo que
  `generateMonthlyShiftSchedulePdf`: filas Marcado/Programado/Diferencia por
  empleado, con leyenda).
- `generateAttendanceAlertsPdf` (tabla simple de alertas).
- `generateCheckpointQrPdf` (QR + datos del punto para imprimir).
- Exportaciones Excel de reporte y alertas construidas inline con
  `exportToExcel` (mismo patrón ya usado en `Reports.tsx`), sin necesidad de
  nuevas funciones en `excel.ts` salvo que se quiera encapsular.

## Navegación y rutas

`app-layout.tsx`: nuevo ítem "Marcaciones" (ícono `ScanLine` o `Fingerprint`)
dentro del grupo **Personal**, ubicado después de "Programación". Ruta
`/marcaciones`, `moduleKey="personal"`, `allow` con los 5 roles (todos pueden
escanear; el componente adapta las pestañas visibles según rol).

## Roles nuevos en `src/lib/types.ts`

`CAN_MANAGE_ATTENDANCE_CHECKPOINTS: AppRole[] = ["admin", "coordinador_rrhh"]`
`CAN_VIEW_ATTENDANCE_REPORT: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh", "supervisor"]`
Tipos: `AttendanceCheckpoint`, `AttendanceRecord`, `AttendanceRecordType`.
`AUDIT_TABLE_LABELS` gana `attendance_checkpoints` y `attendance_records`
(módulo "Personal").

## Implementation checklist
- [passed] Migración: `wage_unit` agrega valor `minuto` (transacción separada).
- [passed] Migración: seed `tolerancia_marcacion_minutos` (15, `minuto`) por
      empresa/vigencia en `wage_rate_parameters`.
- [passed] Migración: `attendance_checkpoints` (tabla + RLS + auditoría).
- [passed] Migración: `attendance_records` (tabla + RLS con validación de
      asignación activa en el insert + auditoría).
- [passed] Dependencia `jsqr` agregada.
- [passed] `src/components/shared/qr-scan-button.tsx`: escaneo continuo vía
      getUserMedia + jsQR, manejo de permisos/errores igual que
      `camera-capture-button.tsx`.
- [passed] `attendance-checkpoint-form-dialog.tsx` + descarga de QR imprimible.
- [passed] `src/pages/Attendance.tsx`: pestaña "Escanear" con lógica
      ingreso/salida automática y manejo de error de RLS.
- [passed] Pestaña "Mis marcaciones" (todos los roles).
- [passed] Pestaña "Reporte": matriz Marcado/Programado/Diferencia con
      emparejamiento cronológico ingreso→salida (soporta turnos nocturnos
      que cruzan medianoche).
- [passed] Pestaña "Alertas": empleados sin ingreso tras el umbral de tolerancia.
- [passed] Pestaña "Puntos de marcación" (CRUD + QR) restringida por rol.
- [passed] `generateAttendanceReportPdf`, `generateAttendanceAlertsPdf`,
      `generateCheckpointQrPdf` en `pdf.ts`.
- [passed] Exportación Excel de reporte y alertas (por empleado, por cliente,
      todos) usando `exportToExcel`.
- [passed] Nav: "Marcaciones" en grupo Personal + ruta `/marcaciones`.
- [passed] `CAN_MANAGE_ATTENDANCE_CHECKPOINTS`, `CAN_VIEW_ATTENDANCE_REPORT`,
      tipos y `AUDIT_TABLE_LABELS` en `src/lib/types.ts`.

## Verification checklist
- [manual-required] Crear un punto de marcación para un cliente y descargar su QR en PDF.
- [manual-required] Con un empleado que SÍ tiene asignación activa con ese cliente: escanear
      el QR marca "ingreso"; escanear de nuevo el mismo día marca "salida".
- [manual-required] Con un empleado SIN asignación activa con ese cliente: el escaneo se
      rechaza con mensaje claro (verifica la política RLS, no solo el
      cliente).
- [manual-required] Turno nocturno que cruza medianoche: la sesión ingreso(día D, 22:00) →
      salida(día D+1, 06:00) se contabiliza como 8h en el día D, no se pierde
      ni se duplica.
- [manual-required] Reporte del mes muestra correctamente Marcado/Programado/Diferencia
      por empleado y el total mensual, filtrable por cliente y por empleado.
- [manual-required] Exportar el reporte a Excel y PDF en los 3 alcances (empleado, cliente,
      todos).
- [manual-required] Alertas del día muestra solo empleados con turno vencido + tolerancia
      sin marcar ingreso, y desaparecen de la lista al marcar.
- [manual-required] Exportar alertas a Excel y PDF.
- [manual-required] `pnpm lint` y build sin errores.
