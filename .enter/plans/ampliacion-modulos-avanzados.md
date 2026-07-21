# Plan: Ampliación mayor — Tablas maestras, Dotación, Memorandos, Calendario, Contratos, Multiempresa

## Contexto
Sobre el sistema de gestión de personal en misión ya construido (empleados, clientes, programación, novedades, roles), se agregan 6 capacidades nuevas solicitadas por el usuario. Decisiones ya confirmadas con el usuario:
- **Multiempresa**: una sola base de datos, aislada por `company_id` (más simple).
- **Notificaciones**: solo correo electrónico en esta versión (vía Resend, se pedirá API key cuando se llegue a esa parte). WhatsApp queda para una fase futura (se deja el campo en BD listo, pero sin envío real).
- **Contrato de cliente**: solo sugiere valores por defecto a la programación; no bloquea nada.
- **Color**: se mantiene el verde institucional actual en toda la app; se agrega una paleta azul pastel **solo** como acento en los 3 módulos nuevos (Dotación, Memorandos, Calendario) para diferenciarlos visualmente, usando tokens del sistema de diseño (no colores sueltos).

## 1. Multiempresa (company_id)
- Nueva tabla `companies` (id, name, nit, city, status, created_at).
- Se agrega `company_id` (uuid, FK a `companies`, not null) a **todas** las tablas existentes (`profiles`, `employees`, `clients`, `client_sites`, `assignments`, `payroll_events`) y a todas las tablas nuevas.
- Función helper `get_current_company_id(uid)` + trigger genérico `set_company_id_from_profile()` (BEFORE INSERT) que autocompleta `company_id` del registro nuevo a partir del perfil del usuario autenticado, para que el frontend no tenga que enviarlo manualmente.
- Se reescriben todas las políticas RLS existentes agregando `company_id = get_current_company_id(auth.uid())` a cada condición, para que cada empresa solo vea sus propios datos.
- Se crea una empresa "Empresa Demo" y se asigna a los datos ya existentes (admin y datos de prueba) para no romper nada.
- **Alta de nuevas empresas**: se rediseña `Login.tsx` con dos flujos:
  - "Iniciar sesión" (sin cambios).
  - "Registrar mi empresa" (antes era el bootstrap de un solo admin global): cualquiera puede crear una empresa nueva ingresando nombre de la empresa + datos del administrador; el trigger `handle_new_user()` crea la fila en `companies` y el primer perfil `admin` de esa empresa.
  - Los usuarios invitados (empleados, staff) se siguen creando vía la función `create-employee-user`, que ahora además toma el `company_id` de quien invita y lo asigna al nuevo usuario, quedando en la misma empresa.

## 2. Tablas maestras
Un apartado **"Tablas maestras"** (ruta `/tablas-maestras`, solo Admin y Coordinador RRHH) con pestañas para 5 catálogos, cada uno como tabla independiente (mejor integridad referencial que un catálogo genérico):
- `eps_providers` (EPS)
- `pension_funds` (Fondo de pensión)
- `arl_providers` (ARL)
- `severance_funds` (Fondo de cesantías)
- `wellness_funds` (Fondo de bienestar)

Cada una: `id, company_id, name, code, status(activo/inactivo), created_at`. Un solo componente reutilizable `MasterCatalogPanel` (parametrizado por tabla/etiqueta) evita duplicar código de CRUD en las 5 pestañas.

**Empleados**: se reemplazan los campos de texto libre `eps` y `arl` por selects (`eps_id`, `arl_id`) y se agregan `pension_fund_id`, `severance_fund_id`, `wellness_fund_id`, todos como `<Select>` alimentados desde las tablas maestras en `employee-form-dialog.tsx`.

## 3. Dotación (uniformes/EPP) — programación cuatrimestral + firma + hoja de vida
- Tabla `uniform_deliveries` (id, company_id, employee_id, period_label, scheduled_date, delivered_date, items_description, status: pendiente/entregada, signature_data (PNG base64), signed_by_name, signed_at, created_by, created_at).
- Página `/dotacion`:
  - Vista staff (admin/coordinador_rrhh/supervisor): listado con filtro por periodo/estado, botón **"Generar programación del año"** que crea automáticamente 3 registros por empleado activo (cuatrimestres: ene-abr, may-ago, sep-dic) con fecha sugerida de entrega, evitando duplicar periodos ya generados.
  - Vista empleado: ve sus propias entregas pendientes/entregadas y puede **firmar el recibido** desde un panel de firma.
- Componente reutilizable **`SignaturePad`** (canvas HTML, sin librería externa): captura firma dibujada + nombre + timestamp, se guarda como imagen base64.
- **Hoja de vida (histórico del empleado)**: nueva página `/empleados/:id` con pestañas — Datos generales, Asignaciones, Novedades, Dotación, Memorandos — mostrando el registro cronológico completo de cada empleado (accesible desde el listado de Empleados con la acción "Ver hoja de vida").

## 4. Memorandos (llamados de atención + hoja de descargos)
- Tabla maestra `memo_types` (id, company_id, name, description, legal_basis, requires_descargos boolean, body_template text, status). Se administra dentro de la propia página de Memorandos (pestaña "Tipos de memorando", solo Admin/RRHH), no en Tablas maestras genéricas, porque tiene campos propios (plantilla, base legal).
  - Se sembrarán 3-4 tipos de ejemplo con redacción basada en normatividad colombiana (Código Sustantivo del Trabajo: obligaciones y prohibiciones del trabajador, procedimiento de descargos) como plantilla de partida, editable por el cliente.
- Tabla `memos` (id, company_id, employee_id, memo_type_id, subject, body, issued_by, issued_at, requires_descargos, descargos_text, descargos_submitted_at, status: borrador/enviado/firmado/con_descargos/cerrado, signature_data, signed_by_name, signed_at, email_sent_at, whatsapp_sent_at [reservado, sin envío real por ahora]).
- Página `/memorandos`:
  - Vista staff: crear memorando (elige tipo → autocompleta redacción base editable, elige empleado), listado con estado y seguimiento (firmado/pendiente, correo enviado).
  - Vista empleado: ve sus memorandos, puede leer el contenido completo, **firmar acuso de recibido** (mismo `SignaturePad`) y, si el tipo lo requiere, diligenciar su **hoja de descargos** (respuesta escrita).
- **Notificación por correo**: función de backend (`send-memo-email`) que envía el memorando firmado por correo vía Resend al guardar la firma; se pedirá la API key de Resend al usuario en el momento de implementar esta parte. Se deja preparado (pero deshabilitado) el campo para WhatsApp a futuro.

## 5. Calendario de programación (vista mensual, auto-actualizado)
- En `/programacion` se agrega un selector de vista **Lista / Calendario**.
- Nuevo componente `MonthCalendar`: grilla del mes, cada día muestra qué empleados tienen turno ese día (según `days_of_week` + vigencia de la asignación) **excluyendo automáticamente** los días donde el empleado tiene una novedad aprobada (incapacidad, vacaciones, permiso, ausencia) ese día — se calcula en vivo cruzando `assignments` + `payroll_events` aprobados, así que cualquier novedad aprobada se refleja de inmediato sin pasos manuales adicionales. Se añade una suscripción realtime a cambios en `payroll_events`/`assignments` para refrescar el calendario automáticamente si algo cambia mientras está abierto.

## 6. Proforma de contrato en Clientes
- Tabla `client_contracts` (id, company_id, client_id, contract_number, service_type, start_date, end_date, staff_count, shift_start_time, shift_end_time, days_of_week, monthly_rate, billing_terms, status: vigente/vencido/terminado, notes).
- En Clientes: nueva acción "Contrato" por cliente para crear/editar la proforma.
- En Programación: al crear una asignación nueva y seleccionar el cliente, si existe un contrato vigente, se **autocompletan como sugerencia** (editable) el tipo de servicio, horario y días de la semana definidos en el contrato — sin bloquear ni validar límites, tal como se acordó.

## 7. Paleta azul pastel (solo módulos nuevos)
- Se agregan tokens nuevos en `index.css`/`tailwind.config.ts` (ej. `--module-accent`, `--module-accent-foreground`, `--module-accent-soft`) en tono azul pastel, usados únicamente en encabezados, iconos y badges de Dotación, Memorandos y Calendario. El resto de la aplicación conserva el verde institucional actual.

## Archivos clave a crear/modificar
- **Migraciones SQL**: una migración grande para multiempresa (companies + company_id + RLS regenerada) y otra para las tablas nuevas (catálogos, dotación, memorandos, contratos) con sus políticas RLS.
- `src/pages/Login.tsx` — flujo dual login/registro de empresa.
- `supabase/functions/create-employee-user/index.ts` — incluir `company_id`.
- `src/lib/types.ts` — nuevos tipos/labels/permisos.
- `src/pages/MasterData.tsx` + `src/components/master-data/master-catalog-panel.tsx`
- `src/pages/EmployeeRecord.tsx` (hoja de vida) + ruta `/empleados/:id`
- `src/pages/UniformDelivery.tsx` + `src/components/uniform/*`
- `src/pages/Memos.tsx` + `src/components/memos/*`
- `src/components/shared/signature-pad.tsx`
- `src/components/assignments/month-calendar.tsx` + ajustes en `Assignments.tsx`
- `src/components/clients/contract-form-dialog.tsx` + ajustes en `Clients.tsx`
- `src/components/layout/app-layout.tsx` y `src/router.tsx` — nuevas rutas y navegación por rol
- `src/index.css`, `tailwind.config.ts` — tokens azul pastel para módulos nuevos
- `supabase_add_secret` para `RESEND_API_KEY` cuando se implemente el envío de correo

## Verificación
- Crear una segunda empresa desde "Registrar mi empresa" y confirmar que sus datos (empleados, clientes) no se cruzan con la primera.
- Cargar registros en las 5 tablas maestras y verificar que aparecen en los selects del formulario de empleados.
- Generar la programación cuatrimestral de dotación y firmar una entrega como empleado; verificar que aparece en su hoja de vida.
- Crear un memorando, firmarlo como empleado, diligenciar descargos si aplica, y confirmar el envío de correo (tras configurar la API key de Resend).
- Ver la programación en modo calendario, aprobar una novedad y confirmar que el día correspondiente se actualiza.
- Crear un contrato para un cliente y verificar que una nueva asignación para ese cliente sugiere los valores del contrato.
- Revisar que el resto de la app sigue en verde y que los 3 módulos nuevos usan el acento azul pastel.
