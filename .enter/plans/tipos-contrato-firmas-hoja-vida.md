# Plan: Tipos de contrato (empleado/cliente), firmas en contrato, hoja de vida en PDF agrupada

## Contexto
Bug crítico ya corregido: a `company_profile` le faltaba el trigger `trg_set_company_id` (por eso fallaba con `null value in column "company_id"`). Ya se aplicó la migración de corrección.

Ahora se piden 3 mejoras relacionadas con Contratos y Hoja de Vida:
1. Tabla maestra "Tipo de contrato" con parámetro de a quién aplica (Empleado o Cliente), y que el formulario de contrato muestre/oculte campos de alcance según el tipo elegido.
2. Contratos de **empleados** (hoy solo existen contratos de clientes) con los mismos campos/espacios que el contrato de cliente.
3. Firma del contrato: representante legal de la empresa + firma de la contraparte (cliente o empleado, según aplique).
4. Hoja de vida del empleado descargable en PDF, matricial y agrupada por sección (datos generales, asignaciones, novedades, dotación con fotos/firmas, memorandos con firmas, contratos), imprimible una por una o en lote, filtrando activos/retirados.

## 1. Base de datos

**Tabla maestra `contract_types`:**
- `id, company_id, name, applies_to ('empleado'|'cliente'), requires_staff_count bool, requires_shift_times bool, requires_days_of_week bool, requires_monthly_rate bool, requires_billing_terms bool, status`.
- Administrada con un panel dedicado (como `wage-rate-panel.tsx`) porque tiene más campos que el catálogo genérico.
- Semilla: 2 tipos de ejemplo por defecto ("Contrato de prestación de servicios" → cliente, todos los campos activos; "Contrato laboral a término indefinido" → empleado, todos los campos activos).

**`client_contracts` (ampliar):**
- Agregar `contract_type_id` FK nullable a `contract_types`.
- Agregar campos de firma: `company_rep_signature_data`, `company_rep_signed_by_name`, `company_rep_signed_at`, `counterpart_signature_data` (firma del cliente), `counterpart_signed_by_name`, `counterpart_signed_at`.

**Nueva tabla `employee_contracts`** (mismos "espacios" que `client_contracts`, adaptados a empleado):
- `id, company_id, employee_id FK, contract_type_id FK, contract_number, position_title (cargo), start_date, end_date, monthly_rate (salario), shift_start_time, shift_end_time, days_of_week, billing_terms (condiciones), custom_clause_text, status (vigente/vencido/terminado - se reutiliza el enum `contract_status`), notes, company_rep_signature_data/signed_by_name/signed_at, counterpart_signature_data/signed_by_name/signed_at, created_at`.
- RLS: gestión con `CAN_MANAGE_EMPLOYEES` (Admin/Coordinador RRHH), lectura además permitida al propio empleado (para ver su contrato firmado).

## 2. Frontend

**Tablas Maestras → nueva pestaña "Tipos de contrato"** (`contract-types-panel.tsx`): CRUD con selector "Aplica a" (Empleado/Cliente) y checkboxes de qué campos de alcance requiere ese tipo.

**`ContractFormDialog` (cliente):**
- Se agrega selector "Tipo de contrato" (filtrado a `applies_to = 'cliente'`).
- Los campos de alcance (personal pactado, horario, días, tarifa, condiciones de facturación) se muestran/ocultan según las banderas del tipo seleccionado (si no hay tipo elegido, se muestran todos como hoy, sin romper el comportamiento actual).
- Se agrega botón "Firmar contrato" (visible solo si el contrato ya está guardado) que abre un diálogo de firma reutilizable.

**Nuevo diálogo genérico `sign-contract-dialog.tsx`** (reutilizable para cliente y empleado):
- Dos bloques de firma: "Representante legal de la empresa" (si `company_profile.legal_rep_signature_url` existe, se puede usar directamente con un clic "Usar firma registrada"; si no, se dibuja con `SignaturePad`) y "Firma de la contraparte" (Cliente o Empleado, siempre con `SignaturePad`).
- Al guardar, actualiza las columnas de firma correspondientes en `client_contracts` o `employee_contracts` (se le pasa el nombre de tabla como prop).

**Nuevo módulo de Contratos de Empleado**, integrado en `EmployeeRecord.tsx`:
- Nueva pestaña "Contratos" (junto a Asignaciones/Novedades/Dotación/Memorandos) que lista los `employee_contracts` del empleado, con botón "Nuevo contrato" (staff) y "Firmar" cuando aplica.
- Nuevo `employee-contract-form-dialog.tsx`, con la misma estructura de campos que `ContractFormDialog` de cliente (mismos "espacios"), adaptado a `employee_id` en vez de `client_id` y con selector de tipo filtrado a `applies_to='empleado'`.

**PDF de contrato (`generateContractPdf` / nueva `generateEmployeeContractPdf`):**
- Se agregan las firmas (representante legal + contraparte) renderizadas lado a lado al final del documento, con nombre y fecha debajo de cada una, siguiendo el mismo patrón visual ya usado en `generateDeliveryPdf`.

**Hoja de vida en PDF (`generateEmployeeFullRecordPdf`, nueva función en `pdf.ts`):**
- Recibe: empleado, asignaciones, novedades, entregas de dotación, memorandos, contratos de empleado, perfil de empresa.
- Estructura matricial por secciones, cada una con su propio título y tabla tipo grid:
  1. Datos generales (documento, contacto, especialidad, seguridad social resuelta a nombres, fecha ingreso, estado).
  2. Asignaciones (cliente, servicio, horario, días, vigencia, estado).
  3. Novedades de nómina (tipo, periodo, horas, estado).
  4. Dotación — por cada entrega firmada, se embebe la firma y la foto (si existen) igual que en el recibo individual.
  5. Memorandos — por cada uno, asunto, fecha, estado, firma (si existe) y descargos (si los hay).
  6. Contratos del empleado — datos + firmas si existen.
- Salto de página automático entre secciones grandes (usa `doc.addPage()` cuando el contenido no cabe, aprovechando el `finalY` de autoTable).

**Impresión individual y en lote:**
- `EmployeeRecord.tsx`: botón "Descargar hoja de vida (PDF)" que llama a `generateEmployeeFullRecordPdf` para ese empleado.
- `Employees.tsx`: se agrega filtro de estado ya existente (activo/inactivo) + un botón "Imprimir hoja de vida de todos los filtrados", que itera sobre la lista visible, consulta en paralelo el historial de cada uno y genera un PDF descargable por empleado (descargas secuenciales del navegador) — permite imprimir "una a una o todas" según el filtro aplicado.

## Archivos clave a crear/modificar
- Migración SQL: `contract_types` + seed; alter `client_contracts` (contract_type_id + firmas); nueva tabla `employee_contracts` completa; RLS de todo lo anterior.
- `src/lib/types.ts` — nuevos tipos (`ContractType`, `EmployeeContract`) y labels/permisos.
- `src/lib/pdf.ts` — firmas en `generateContractPdf`, nueva `generateEmployeeContractPdf`, nueva `generateEmployeeFullRecordPdf`.
- `src/components/master-data/contract-types-panel.tsx` (nuevo) + pestaña en `MasterData.tsx`.
- `src/components/clients/contract-form-dialog.tsx` — selector de tipo + campos dinámicos + botón firmar.
- `src/components/clients/sign-contract-dialog.tsx` (nuevo, genérico para ambas tablas).
- `src/components/employees/employee-contract-form-dialog.tsx` (nuevo).
- `src/pages/EmployeeRecord.tsx` — nueva pestaña "Contratos" + botón descargar hoja de vida completa.
- `src/pages/Employees.tsx` — botón de impresión en lote respetando el filtro de estado.

## Verificación
- Crear un "Tipo de contrato" para cliente con solo algunos campos de alcance activos y confirmar que el formulario de contrato de cliente oculta los demás.
- Crear un "Tipo de contrato" para empleado y crear un contrato de empleado completo desde la hoja de vida.
- Firmar un contrato de cliente (representante legal + cliente) y descargar el PDF verificando que ambas firmas aparezcan.
- Descargar la hoja de vida completa de un empleado con novedades, dotación firmada con foto, y un memorando firmado; confirmar que todo aparece agrupado y matricial.
- Filtrar empleados retirados en el listado y usar "Imprimir hoja de vida de todos los filtrados" verificando que se generen los PDFs correctos solo de esos empleados.
- Confirmar que ya no aparece el error de `company_id` al guardar "Mi empresa".
