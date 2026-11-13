# Módulo: Control de Ingreso, Permanencia y Salida — Fase 1

## Resumen

Se extiende el sistema actual para verificar en tiempo real que cada empleado llega, permanece y sale de su puesto en el cliente. La Fase 1 entrega **solo los cimientos**: el modelo de datos completo, las sedes con geocerca en un mapa, la generación e impresión de QR por sede, y el registro del celular del empleado con consentimiento de datos. La marcación (entrada/salida), el motor de alertas, el monitoreo en vivo y los informes quedan para fases posteriores, ya aprobadas por separado.

No se rehace nada existente: se reutilizan las tablas maestras y operativas actuales (Clientes, Empleados, Cargos, Contratos, Planes de trabajo, Turnos y Programación de turnos) y se **extienden** las tablas de asistencia que ya existen, agregando campos sin romper los datos vigentes.

---

## Validación del modelo actual (lo que pediste revisar)

**Horario de ingreso y salida + días de trabajo:** ya están bien ubicados en varias tablas maestras y sirven como insumo directo, sin crear campos nuevos de horario:

- `shift_types` (tipo de turno): tiene `start_time`, `end_time` y banderas de recargo nocturno/dominical/extra. Es la base del **Turno_Plantilla**.
- `shift_schedule_templates` + `shift_schedule_template_entries`: plantilla de turno por **cargo** (día de la semana → tipo de turno). Es el vínculo cargo → horario.
- `monthly_shift_schedules` + `monthly_shift_entries`: la **programación mensual de turnos** por empleado (354 programaciones, 10.130 entradas vigentes). Es la base del **Asignacion_Turno** (calendario).
- `assignments`, `employee_contracts`, `client_contract_services` y `work_plan_activities`: todas tienen `shift_start_time`/`shift_end_time` y `days_of_week`.

Conclusión: **no se necesitan tablas nuevas de horario**. El Turno_Plantilla = `shift_types` + `shift_schedule_templates`; el Asignacion_Turno = `monthly_shift_schedules` + `monthly_shift_entries` (+ la sede que ya viene en `assignments`/`client_sites`).

**Calendario de festivos de Colombia por vigencia:** ya existe el cálculo oficial de los 18 festivos (fijos, trasladables a lunes y pascuales) en código, válido para cualquier año —incluidos 2026 y 2027— sin depender de una tabla. Se reutiliza tal cual; **no se crea la tabla `Festivo`** que mencionaba el borrador, porque el cálculo existente es más exacto y no requiere mantenimiento ni carga manual por vigencia.

---

## (1) Tablas que reutilizamos sin modificar

`clients`, `employees`, `job_positions`, `client_contracts`, `employee_contracts`, `work_plans`, `work_plan_activities`, `shift_schedule_templates`, `shift_schedule_template_entries`, `monthly_shift_schedules`, `audit_logs` (para auditoría) y el cálculo de festivos en código. Toda la información de clientes, empleados, cargos, contratos, planes de trabajo y turnos programados se aprovecha intacta.

## (2) Tablas que extendemos (campos nuevos, sin tocar datos existentes)

Todas las extensiones son **aditivas** (columnas nuevas nulables o con valor por defecto); los 50 QR, las 10.130 entradas de turnos y los demás registros vigentes siguen funcionando.

- **`client_sites` (Sede_Cliente):** agregar `latitude`, `longitude`, `geofence_radius_m` (por defecto 100), `contact_name`, `contact_email`, `contact_whatsapp`, `alerts_on_absence` (bool), `requires_selfie` (bool, por defecto true), `active` (bool). Hoy tiene 2 sedes; quedan como base.
- **`attendance_checkpoints` (QR_Sede):** ya tiene `site_id`, `qr_token` y `status` (50 QR vigentes). Agregar `token_version`, `token_generated_at` y un campo `signed_token` para soportar el token firmado HMAC-SHA256 y la regeneración (que invalida el anterior). El QR viejo sigue siendo válido durante la transición.
- **`shift_types` (Turno_Plantilla):** agregar `crosses_midnight`, `lunch_break_minutes`, `lunch_deducts_hours`, `early_arrival_minutes` (10), `entry_tolerance_minutes` (10), `no_arrival_after_minutes` (60), `exit_window_minutes` (15), `requires_handover` (bool).
- **`monthly_shift_entries` (Asignacion_Turno):** agregar `site_id` (nulable; por defecto la sede de la asignación del empleado), `attendance_status` (PROGRAMADO / EN_CURSO / CUMPLIDO / NO_LLEGÓ / EXCEPCIÓN, por defecto PROGRAMADO), `is_replacement` (bool), `replaced_employee_id` (nulable).
- **`attendance_records` (Marcacion):** ya tiene `employee_id`, `checkpoint_id`, `client_id`, `type`, `marked_at`, `marked_date`. Agregar `site_id`, `zone_id`, `device_timestamp`, `latitude`, `longitude`, `gps_accuracy_m`, `distance_to_site_m`, `inside_geofence`, `selfie_url`, `method` (dispositivo registrado / plan b cédula / supervisor / sin conexión), `result` (válida / pendiente / rechazada), `result_reason`, `ip`, `device_id`, `idempotency_key`.

## (3) Tablas nuevas (no existen hoy; todas con `company_id` y seguridad por filas RLS)

- **`employee_devices` (Dispositivo_Empleado):** `employee_id`, `device_token_hash` (solo el hash, nunca el token), `user_agent`, `registered_at`, `registered_by`, `active`. Un dispositivo activo por empleado; el cambio de celular lo aprueba un supervisor.
- **`data_consents` (Consentimiento_Datos):** `employee_id`, `consented_at`, `policy_version`, `accepted`, `method` (audio + toque).
- **`legal_parameters` (Regla_Legal):** `key`, `value`, `unit`, `effective_from`, `description`. Valores iniciales: inicio jornada diurna 06:00, inicio nocturna 19:00, recargo nocturno 35 %, recargo dominical/festivo 90 % (100 % desde 2027-07-01), máx. horas día 8, semana 42, extra día 2. Editable por administrador.
- **`attendance_novelties` (Novedad):** `shift_entry_id`, `type` (tardanza, no_llegada, ingreso_no_marcado, salida_no_marcada, salida_anticipada, ingreso_anticipado, fuera_de_geocerca, sin_respuesta_presencia, horas_extra, permiso, enfermedad, reemplazo, puesto_sin_cubrir), `minutes`, `status` (abierta/justificada/aprobada/rechazada/cerrada), `notes`, `attachment_url`, `registered_by`, `approved_by`. Se crea en la Fase 1 pero su bandeja y motor de reglas se entregan en Fase 3.
- **`attendance_pings` (Ubicacion_Ping):** `employee_id`, `shift_entry_id`, `latitude`, `longitude`, `accuracy`, `pinged_at`. Se crea en la Fase 1; su uso durante el turno es Fase 2/3.

Índices sugeridos: `(employee_id, date)`, `(site_id, date)`, `(attendance_status, date)`, `(type, marked_at)`.

---

## (3) Plan de la Fase 1 — qué se entrega

1. **Migración del modelo completo:** una sola migración crea las 5 tablas nuevas, extiende las 5 tablas existentes (todas aditivas) y precarga los `legal_parameters` iniciales. Cada tabla nueva queda con seguridad por filas (RLS) scoped por empresa, igual que el resto del sistema. No se borra ni se reconstruye ningún dato existente.
2. **Sedes con geocerca en el mapa:** en la gestión de sedes del cliente, un mapa (Leaflet + OpenStreetMap, sin costo ni API key) permite fijar el punto por clic o búsqueda de dirección y ajustar el radio de la geocerca. Se guardan latitud, longitud y radio en `client_sites`.
3. **Generación e impresión de QR de sede:** botón "Generar QR de sede" por sede que produce un PDF imprimible tamaño carta con logo, nombre del cliente y la sede, el QR grande y pictogramas de instrucción. Opción de imprimir los QR de todas las sedes de un cliente de una vez. El QR codifica la URL pública `https://<dominio>/m/<token>` con el token firmado; regenerar invalida el anterior. Se extiende el flujo de QR que ya existe para puntos de marcación.
4. **Registro del celular con consentimiento:** en la ficha del empleado, el supervisor pulsa "Registrar celular" y se genera un enlace/QR de un solo uso que vence en 30 min. El empleado lo abre en su celular, escucha el audio de autorización de tratamiento de datos, toca "Acepto", se toma una foto de referencia y el sistema crea el token del dispositivo (cookie HttpOnly, Secure, SameSite=Lax, 2 años; respaldo en localStorage). Pantalla final con confirmación y voz. El consentimiento queda registrado en `data_consents` y el dispositivo en `employee_devices`.
5. **Pantalla de parámetros legales:** edición de los `legal_parameters` (tolerancias, recargos, máx. horas, vigencias), exclusiva para administrador.

### Reglas y permisos (Fase 1)
- Roles existentes ya cubren los del módulo: Administrador = `admin`; Gerencia / Dirección de Operaciones = `director_operativo`; Coordinador RRHH = `coordinador_rrhh`; Auxiliar de supervisión = `supervisor`. El cliente y el empleado no inician sesión en la herramienta interna (el cliente usará un portal público de solo lectura en fases posteriores; el empleado solo escanea QR).
- Zona horaria America/Bogotá en toda la lógica; la hora válida es la del servidor.
- El token firmado del QR y el token del dispositivo requieren una clave secreta del lado del servidor, que se almacena de forma segura (no en el código ni en el chat).

### Supuestos no bloqueantes
- Proveedor de mapas: Leaflet + OpenStreetMap (gratuito). Si más adelante se prefiere Google Maps, se necesita una API key del cliente.
- La página pública de marcación `/m/:token` y el modo sin conexión son Fase 2; el QR generado en Fase 1 ya apunta a esa URL para quedar listo.
- Los envíos por WhatsApp/SMS se definen en Fase 3 (motor de alertas); Fase 1 no envía mensajes al empleado más allá del mensaje de bienvenida opcional.

### Fases siguientes (se aprueban por separado, no se construyen ahora)
- Fase 2: página de marcación de entrada/salida (Plan B, salida bloqueada, relevo, sin conexión).
- Fase 3: motor automático de reglas, alertas y bandeja de novedades con reemplazos.
- Fase 4: centro de monitoreo en tiempo real (mapa general + seguimiento individual + modo TV).
- Fase 5: informes, prenómina, envíos programados y portal del cliente.
- Fase 6: etapa "durante el turno" (QR por zona, checklist con íconos, verificación aleatoria).
