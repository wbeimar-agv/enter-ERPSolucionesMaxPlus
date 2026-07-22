# Plan: Módulo de Cotizaciones (cliente + servicios + valores agregados + firma pública + conversión a contrato + hoja de vida del cliente)

## Contexto
Se requiere un módulo nuevo "Cotizaciones" que reutiliza el mismo patrón ya construido para Contratos de cliente (líneas de servicio con costeo, valores agregados, condiciones de facturación, cláusulas particulares, notas), pero agrega: firma electrónica y foto del cliente vía un enlace público (sin login), aprobación, botón "Generar contrato" que clona los datos a un contrato real, envío por correo de cotización+contrato firmados, y una "hoja de vida" del cliente (como la de empleados) que muestra sus cotizaciones y contratos.

## 1. Base de datos

**Tiempo de asignación de valores agregados** (nueva tabla maestra, catálogo simple):
```sql
create table addon_durations (id uuid pk, company_id uuid, name text, status employee_status, created_at);
-- ej: "1 mes", "3 meses", "6 meses", "12 meses", "Indefinido"
alter table contract_addon_options add column duration_id uuid references addon_durations(id) on delete set null;
```
RLS igual patrón que `contract_addon_options` (lectura por company_id, escritura `CAN_MANAGE_CONTRACTS`).

**Cotizaciones** (mismo patrón que `client_contracts` + `client_contract_services` + `contract_addons`):
```sql
create table quotes (
  id uuid pk, company_id uuid, client_id uuid references clients,
  quote_number text, -- autogenerado igual que contract_number (prefijo "CT")
  issue_date date, valid_until date,
  status text default 'borrador', -- borrador | enviada | aprobada | rechazada | convertida
  monthly_rate numeric, staff_count integer,
  billing_terms text, custom_clause_text text, notes text,
  public_token uuid unique default gen_random_uuid(),
  client_signature_data text, client_signed_by_name text, client_signed_at timestamptz,
  client_photo_url text, approved_at timestamptz,
  contract_id uuid references client_contracts on delete set null,
  created_at timestamptz
);
create table quote_services (id uuid pk, quote_id uuid references quotes on delete cascade,
  service_type_id uuid references service_types, staff_count integer, unit_rate numeric,
  shift_start_time time, shift_end_time time, days_of_week text[] default '{}');
create table quote_addons (quote_id uuid references quotes on delete cascade, addon_id uuid references contract_addon_options);
```
- Se extiende la función `generate_contract_number`/tabla `contract_sequence_counters` (ya existente) para aceptar el prefijo `'CT'` además de `'CL'`/`'EM'`, y un trigger `before insert` en `quotes` que la usa igual que en `client_contracts`.
- RLS de las 3 tablas: lectura/escritura para `admin`, `director_operativo`, `coordinador_rrhh` (mismo grupo que `CAN_MANAGE_CONTRACTS`), filtrado por `company_id`. **No se agregan políticas anónimas** — el acceso público se maneja completamente a través de Edge Functions con `service role` (más seguro, mismo patrón ya usado en `create-employee-user`/`manage-user`).

**Storage**: nuevo bucket público `quote-evidence` (para la foto del cliente), mismo patrón que `interview-evidence`.

## 2. Edge Functions (nuevas)
- **`get-public-quote`**: recibe `{ token }`, sin autenticación de usuario; usa `service role` para buscar la cotización por `public_token`, y devuelve cotización + cliente + líneas de servicio + addons (con nombre y duración) + perfil de la empresa. Si no existe o ya fue convertida, error controlado.
- **`sign-public-quote`**: recibe `{ token, signature_data, signed_by_name, photo_base64 }`; valida el token, sube la foto (si viene) al bucket `quote-evidence` vía `service role`, actualiza `quotes` con firma/foto/`approved_at`/`status='aprobada'`.
- **`send-contract-copy-email`**: recibe `{ contract_id, quote_pdf_base64, contract_pdf_base64 }` (llamada autenticada desde la app); igual patrón que `send-memo-email` (Resend), pero agrega `attachments: [{ filename, content }]` con ambos PDFs en base64, enviados al correo del cliente (`clients.contact_email`).

## 3. Frontend — tipos y catálogo
`src/lib/types.ts`: `AddonDuration`, `Quote`, `QuoteService`, `QuoteAddon`, `QuoteStatus`, `QUOTE_STATUS_LABELS`, `CAN_MANAGE_QUOTES = CAN_MANAGE_CONTRACTS`.

## 4. Frontend — Valores agregados con duración
Se reemplaza el uso genérico de `MasterCatalogPanel table="contract_addon_options"` por un panel dedicado **`addon-options-panel.tsx`** (mismo patrón que `contract-types-panel.tsx`): formulario con nombre + selector de "Tiempo de asignación" (`addon_durations`). Nueva pestaña "Tiempo de asignación" en Tablas maestras → Contratos (catálogo simple vía `MasterCatalogPanel table="addon_durations"`).

`contract-form-dialog.tsx` y el nuevo `quote-form-dialog.tsx`: al listar los valores agregados seleccionables, se muestra junto a cada nombre su duración parametrizada (solo lectura, ej. "Supervisión nocturna (6 meses)").

## 5. Frontend — Módulo Cotizaciones
- **`src/pages/Quotes.tsx`** (lista): mismo patrón que `Clients.tsx`/`Interviews.tsx` — tabla con cliente, número, fecha, estado (badge), tarifa mensual; botón "Nueva cotización"; botón "Copiar enlace" y "Ver" por fila.
- **`src/components/clients/quote-form-dialog.tsx`**: clon casi exacto de `contract-form-dialog.tsx` — selección de Cliente (nuevo, ya que el contrato lo recibe como prop fijo), sección "Servicios contratados" (idéntica: tipo de servicio + cantidad + horario + días + tarifa desde Costeo), "Valores agregados" (con duración visible), "Condiciones de facturación", "Cláusulas particulares/texto parametrizado", "Notas". Número de cotización de solo lectura (autogenerado). Sin firmas internas (esas se hacen por el enlace público).
- **`src/pages/QuoteDetail.tsx`**: datos generales, botón "Descargar PDF", botón "Copiar enlace de firma" (`/cotizacion/{public_token}`), estado de firma (si `approved_at` existe, muestra firma/foto/fecha), y si está aprobada y no convertida: botón **"Generar contrato"**.
  - "Generar contrato": inserta en `client_contracts` (copiando fechas, tarifa, notas, condiciones, cláusulas) + `client_contract_services` (clonado de `quote_services`) + `contract_addons` (clonado de `quote_addons`), marca la cotización `status='convertida'` y `contract_id`, y navega a la ficha del cliente en la pestaña Contratos para firmarlo con `SignContractDialog` (ya existente, sin cambios).
  - Tras firmar el contrato (`onSigned` de `SignContractDialog`), aparece un botón adicional **"Enviar copia al cliente por correo"**: genera ambos PDFs en el navegador (cotización + contrato) vía funciones ya existentes/nuevas en `pdf.ts`, los convierte a base64 (`doc.output("datauristring")`), e invoca `send-contract-copy-email`.
- **`src/pages/PublicQuoteSign.tsx`** (ruta pública `/cotizacion/:token`, **fuera** de `<AppLayout />` en `router.tsx`, sin `RoleGuard`): llama a `get-public-quote`, muestra resumen de la cotización (cliente, servicios, valores agregados, tarifa total, condiciones), botón "Descargar PDF", `<SignaturePad />` (reutilizado) + input de foto (reutilizando el patrón de `sign-delivery-dialog.tsx`), botón "Firmar y aceptar cotización" que sube la foto y llama `sign-public-quote`.

## 6. PDF (`src/lib/pdf.ts`)
Nueva función `generateQuotePdf(quote, client, serviceLines, addonNames, company)` — mismo diseño que `generateContractPdf` (matriz de datos, tabla de servicios con horario/días, valores agregados con duración), agregando sección de firma del cliente si existe.

## 7. Navegación y rutas
- `app-layout.tsx`: nuevo ítem "Cotizaciones" dentro del grupo "Negocios" (`moduleKey: "negocios"`), junto a "Clientes".
- `router.tsx`: `/cotizaciones` (lista), `/cotizaciones/:id` (detalle) protegidas con `RoleGuard allow={CAN_MANAGE_CONTRACTS} moduleKey="negocios"`; `/cotizacion/:token` **pública**, agregada como ruta hermana de `/login` (fuera de `AppLayout`).

## 8. Hoja de vida del cliente
**`src/pages/ClientRecord.tsx`** (nuevo, mismo patrón que `EmployeeRecord.tsx`) + ruta `/clientes/:id`: tarjeta con datos generales del cliente, tabs "Sedes", "Cotizaciones" (lista de las suyas con estado) y "Contratos" (lista existente, reutilizando lógica ya en `Clients.tsx`). Se enlaza desde la fila de cada cliente en `Clients.tsx` (nuevo botón "Ver hoja de vida", mismo ícono/patrón que en `Employees.tsx`).

## Archivos a crear
- Migraciones SQL (addon_durations, quotes, quote_services, quote_addons, extensión de prefijo CT, bucket `quote-evidence`).
- `supabase/functions/get-public-quote/index.ts`, `supabase/functions/sign-public-quote/index.ts`, `supabase/functions/send-contract-copy-email/index.ts`.
- `src/components/master-data/addon-options-panel.tsx` (nuevo, reemplaza uso genérico).
- `src/components/clients/quote-form-dialog.tsx`.
- `src/pages/Quotes.tsx`, `src/pages/QuoteDetail.tsx`, `src/pages/PublicQuoteSign.tsx`, `src/pages/ClientRecord.tsx`.

## Archivos a modificar
- `src/lib/types.ts`, `src/lib/pdf.ts`, `src/pages/MasterData.tsx` (nueva pestaña "Tiempo de asignación" + reemplazo del panel de valores agregados), `src/components/clients/contract-form-dialog.tsx` (mostrar duración de addons), `src/components/layout/app-layout.tsx`, `src/router.tsx`, `src/pages/Clients.tsx` (botón "Ver hoja de vida").

## Verificación
- Crear un tiempo de asignación ("6 meses") y un valor agregado con esa duración; confirmar que aparece en Cotizaciones y Contratos.
- Crear una cotización con 2 servicios y 1 valor agregado; confirmar tarifa mensual y personal autocalculados igual que en contratos.
- Copiar el enlace público, abrirlo sin sesión iniciada, firmar y tomar foto; confirmar que la cotización pasa a "Aprobada".
- Desde la cotización aprobada, generar el contrato; confirmar que los datos se clonan correctamente y se puede firmar con el flujo interno existente.
- Tras firmar el contrato, enviar copia por correo y confirmar que el cliente recibe ambos PDFs adjuntos.
- Abrir la hoja de vida del cliente y confirmar que lista sus cotizaciones y contratos.
