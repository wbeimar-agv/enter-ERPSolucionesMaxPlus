# Plan: Tipo de empresa, PDFs matriciales, foto en dotación, reportes Excel, tarifas laborales, configuración de empresa

## Contexto
Sexta ronda de ampliación sobre el sistema ya construido. Decisiones confirmadas:
- El checklist salarial en Empleado es de **parámetros aplicables** (no control de horas real): el usuario marca qué conceptos aplican (auxilio transporte, cuántas horas extra diurnas/nocturnas al mes, etc.) y el sistema **suma** los valores param�étricos vigentes para mostrar un "valor estimado a cancelar" — no es un módulo de nómina/liquidación exacta.
- "Configurar Empresa" es la **empresa cliente que usa el software** (ej. "Servicios Generales S.A.S."), para poblar logo/firmas/bancos en los PDFs generados.
- Reportes Excel: archivos **.xlsx reales** (se agrega librería `exceljs` o `xlsx`, cliente-side, mismo enfoque que la descarga PDF/CSV ya usada, sin backend).

## 1. Tabla maestra "Tipo de empresa" + selección en Cliente
- Nueva tabla `client_business_types` (id, company_id, name, status) — mismo patrón que `contract_addon_options`, administrado con `MasterCatalogPanel` (reutilizable, sin campo `code`).
- `clients` agrega columna `business_type_id` FK nullable.
- Se agrega pestaña "Tipo de empresa" en Tablas Maestras (dentro de una nueva sección o junto a "Contratos").
- `client-form-dialog.tsx`: nuevo `<Select>` "Categoría / tipo de empresa" alimentado desde esa tabla.

## 2. Formato matricial y visual para todos los PDFs (`src/lib/pdf.ts`)
Se rediseña el helper compartido para que todos los PDFs (contrato, dotación, programación, novedades) usen una presentación de **tabla matricial con rejilla completa** (bordes en todas las celdas, encabezados con fondo de color, zebra-striping en filas), en vez del `theme: "plain"` actual (pares clave-valor sueltos). Cambios:
- Nuevo helper `addSectionTitle(doc, text, y)` y `addFooter(doc)` (numeración de página + fecha de generación) para consistencia.
- Las tablas de datos-clave (contrato, dotación) pasan de `theme: "plain"` a `theme: "grid"` con `headStyles`/`alternateRowStyles`, agrupando los datos en 2 columnas (parejas campo-valor) para que se vea como una matriz prolija, no una lista.
- Tablas de listado (programación, novedades) ya usan `head`/`body` con autoTable; se les agrega `alternateRowStyles` (zebra) y bordes explícitos para que luzcan más "bonitas" y fáciles de leer.
- Se agrega un bloque de encabezado con los datos de la empresa (logo si existe, nombre, NIT, contacto) leídos de la nueva tabla `company_profile` (ver punto 6), reemplazando el encabezado genérico actual.

## 3. Foto de entrega visible en el PDF de dotación
- `generateDeliveryPdf` deja de mostrar el texto "Foto disponible en el sistema" y en su lugar:
  - Cuando `photo_url` existe, descarga la imagen (fetch + conversión a base64) y la inserta con `doc.addImage(...)` junto a la firma, en una cuadrícula de 2 columnas (Firma | Foto de la entrega).
  - Si falla la carga de la imagen (CORS/red), cae de nuevo al texto informativo como respaldo, sin romper la generación del PDF.

## 4. Reportes exportables a Excel (botón Reportes)
Se añade la librería `exceljs` (permite estilos de encabezado, anchos de columna — más "bonito" que `xlsx` plano) y un helper compartido `src/lib/excel.ts` con una función genérica `exportToExcel(sheetName, columns, rows, fileName)` que aplica encabezado con negrita/color y autoancho de columnas.

Se rediseña `Reports.tsx` con secciones y botón de descarga por cada una:
- **Novedades por empleado**: agrupa `payroll_events` por empleado con conteo total y desglose por tipo → Excel.
- **Novedades por tipo**: conteo y listado detallado por `payroll_event_type` → Excel.
- **Contratos por tipo de servicio y por municipio (ciudad)**: cruza `client_contracts` con `clients.city_id`/`cities` → tabla + Excel.
- **Dotación pendiente**: listado de `uniform_deliveries` con `status = pendiente`, empleado, periodo, fecha programada, días de atraso → tabla + Excel.
- **Dashboard de vencimientos de dotación**: tarjetas KPI (vencidas, por vencer en 15 días, al día) calculadas comparando `scheduled_date` con hoy, más listado de personas pendientes ordenado por urgencia.
- **Empleados activos / retirados**: listado completo con todos los campos relevantes (documento, especialidad, contacto, seguridad social resuelta a nombres, fecha ingreso, estado) → Excel, con filtro activo/inactivo.

Todas estas queries se resuelven en el frontend con Supabase (sin funciones nuevas de backend), seleccionando de las tablas ya existentes.

## 5. Tabla maestra de tarifas laborales (parámetros colombianos) + checklist en Empleado
- Nueva tabla `wage_rate_parameters` (id, company_id, code, name, value, unit [\"cop\"|\"percent\"], status). Se administra con un panel dedicado (no el genérico, por tener columna `value`/`unit`), reutilizando el patrón visual de `MasterCatalogPanel` pero con campos numéricos adicionales.
- Semilla inicial (valores 2026 aproximados, **editables**, con nota "ajustar según decreto anual"):
  - Salario mínimo mensual legal vigente (SMMLV)
  - Auxilio de transporte
  - Valor hora ordinaria diurna (calculado o editable)
  - Recargo nocturno (35%)
  - Hora extra diurna (25%)
  - Hora extra nocturna (75%)
  - Recargo dominical/festivo (75%)
  - Hora extra dominical diurna (100%)
  - Hora extra dominical nocturna (150%)
  - Valor bonificación (no salarial, editable)
  - Auxilio no salarial (editable)
- Nueva tabla `employee_wage_selections` (employee_id FK, parameter_id FK, quantity numeric default 1, applies boolean) — el checklist: por cada parámetro, el usuario marca si aplica y cuántas unidades (ej. "8 horas extra diurnas al mes").
- En `employee-form-dialog.tsx`: nueva sección "Parámetros salariales" con checkboxes + cantidad por parámetro, y un total calculado en vivo (suma de `value * quantity` para los marcados, más el salario base) mostrado como "Valor estimado a cancelar" (informativo, no se guarda como número fijo — se recalcula siempre desde los parámetros vigentes).
- En Reportes/Hoja de vida se puede mostrar este estimado también, pero el foco de esta iteración es el formulario de empleado.

## 6. Tabla maestra "Configurar Empresa" (`company_profile`)
- Nueva tabla `company_profile` (id, company_id unique, legal_name, nit, logo_url, email, mobile_phone, office_phone, hr_phone, admin_phone, operations_phone, legal_rep_name, legal_rep_signature_url, company_legal_signature_url, website_url, address, created_at, updated_at) — una sola fila por empresa (constraint unique en company_id).
- Nueva tabla `company_bank_accounts` (id, company_id, bank_name, account_type [ahorros/corriente], account_number, qr_data (texto: enlace o datos de pago), created_at) — múltiples cuentas (mínimo 3 sugeridas en la UI, sin bloquear si el usuario agrega menos).
- Nueva página `/tablas-maestras` → pestaña **"Mi empresa"** (no es un catálogo de filas, es un formulario único):
  - Datos generales: razón social, NIT, dirección, sitio web.
  - Logo (subida a Storage, bucket `company-assets`).
  - Contacto: correo, celular, teléfono oficina, teléfono RRHH, teléfono administrador, teléfono área operativa.
  - Representante legal: nombre + firma (imagen subida) + firma jurídica de la empresa (imagen subida).
  - Cuentas bancarias: tabla editable con Banco / Tipo de cuenta / Número + generación de QR (usando librería `qrcode` para renderizar un QR con los datos de pago como texto/enlace, mostrado en pantalla y descargable).
- Bucket de Storage nuevo: `company-assets` (público lectura, escritura solo staff admin).
- Los PDFs (`pdf.ts`) leen `company_profile` para poblar el encabezado con nombre/NIT/logo real de la empresa en lugar de un texto genérico fijo.

## Archivos clave a crear/modificar
- Migraciones SQL: `client_business_types` + columna en `clients`; `wage_rate_parameters` + `employee_wage_selections` + seed; `company_profile` + `company_bank_accounts` + bucket `company-assets`; políticas RLS de todo lo anterior siguiendo el patrón multiempresa existente.
- `src/lib/types.ts` — nuevos tipos/labels/permisos.
- `src/lib/pdf.ts` — rediseño matricial + foto + datos de empresa en encabezado.
- `src/lib/excel.ts` (nuevo) — helper de exportación .xlsx.
- `add_dependency`: `exceljs`, `qrcode`, `@types/qrcode`.
- `src/components/master-data/master-catalog-panel.tsx` — sin cambios estructurales (se reutiliza para "Tipo de empresa").
- `src/pages/MasterData.tsx` — nuevas pestañas: Tipo de empresa, Tarifas laborales, Mi empresa.
- `src/components/master-data/wage-rate-panel.tsx` (nuevo).
- `src/components/master-data/company-profile-panel.tsx` (nuevo) + `bank-accounts-panel.tsx` (nuevo, o integrado).
- `src/components/clients/client-form-dialog.tsx` — select de tipo de empresa.
- `src/components/employees/employee-form-dialog.tsx` — sección de parámetros salariales con checklist y total estimado.
- `src/pages/Reports.tsx` — rediseño con secciones y botones de exportación Excel/PDF, dashboard de vencimientos de dotación.
- `src/pages/UniformDeliveries.tsx` — enlace desde dashboard de vencimientos (opcional, se puede resolver directo en Reportes).

## Verificación
- Crear un "Tipo de empresa" nuevo y asignarlo a un cliente.
- Descargar PDF de un contrato y de una entrega de dotación firmada con foto: confirmar que se ven en formato de cuadrícula prolija con datos de la empresa en el encabezado y la foto visible.
- Descargar los 6 reportes Excel desde Reportes y abrir para confirmar columnas correctas.
- Marcar parámetros salariales en un empleado (ej. auxilio transporte + 10 horas extra diurnas) y confirmar que el total estimado se recalcula correctamente sumando los valores vigentes de la tabla maestra.
- Diligenciar "Mi empresa": subir logo, firma representante legal, firma jurídica, y 3 cuentas bancarias con QR; confirmar que el logo aparece en un PDF nuevo generado después.
