# Cotizaciones, firmas con cámara, tipo de contrato obligatorio, PDF de vigencia y datos de pago

## Contexto
Seis mejoras encadenadas al flujo comercial (cotizaciones → contratos) y sus documentos impresos:
1. En **Cotizaciones**, por cada línea de servicio: hora inicio, hora fin y al menos 1 día de la semana pasan a ser obligatorios (hoy son opcionales).
2. Al **aprobar/firmar** cotizaciones y contratos (cliente o empleado), poder activar la **cámara en vivo** del dispositivo (computador, celular, tablet) además de subir un archivo.
3. Al **generar un contrato desde una cotización**, el sistema debe pedir seleccionar el **tipo de contrato** (hoy no se pide ninguno). Además, el tipo de contrato pasa a ser **obligatorio** en todos los formularios de contrato (cliente y empleado).
4. En el **PDF del contrato**, el campo "Vigencia" se desborda del recuadro — se corrige el formato.
5. En el **PDF del contrato de cliente y de la cotización**, agregar una sección de **datos para el pago**: cuentas bancarias + datos de la empresa (todo ya existe en Tablas maestras → Mi empresa, tablas `company_profile` y `company_bank_accounts`; no se requiere migración).
6. En esos mismos documentos, mostrar **Contratante = datos del cliente** y **Contratista = datos de la empresa**, y agregar variables `{{empresa_...}}` en las plantillas de contrato, tomadas de "Mi empresa".

## Decisiones confirmadas con el usuario
- El tipo de contrato es obligatorio en **todos** los contratos (cliente y empleado), no solo los generados desde cotización.
- La cámara debe ser una **captura en vivo dentro de la app** (nuevo componente con `getUserMedia`), no solo el selector de archivo del sistema operativo.
- La sección "Datos para el pago" aparece tanto en el **contrato de cliente** como en la **cotización** impresos.

## Diseño

### A. Cotizaciones — campos obligatorios por línea de servicio
En `src/components/clients/quote-form-dialog.tsx`: antes de guardar (`onSubmit`), validar cada línea con `service_type_id` definido: `shift_start_time`, `shift_end_time` no vacíos y `days_of_week.length >= 1`. Si falla, `toast.error` señalando la línea específica y abortar el guardado (mismo patrón de validación manual ya usado en otros formularios, ya que estos campos no son parte del `zod` schema sino del estado `serviceLines`). Se agregan asteriscos/indicadores visuales en las etiquetas de esos 3 campos dentro de cada línea.

### B. Captura de cámara en vivo (componente reutilizable)
Nuevo componente `src/components/shared/camera-capture-button.tsx`:
- Botón "Usar cámara" que abre un `Dialog` con `<video>` en vivo vía `navigator.mediaDevices.getUserMedia({ video: true })`.
- Botón "Capturar" dibuja el frame actual en un `<canvas>` oculto y lo convierte a `File` (`canvas.toBlob`), cerrando el stream de la cámara al finalizar o cancelar.
- Devuelve el `File` capturado mediante el mismo callback `onCapture(file: File)` para integrarse con el patrón ya usado (`onFileSelected`/`handlePhotoChange`).
- Maneja el caso de permiso denegado o dispositivo sin cámara con un mensaje de error (`toast.error`), sin romper el flujo de subir archivo existente.
- Se integra **junto al** selector de archivo existente (no lo reemplaza) en:
  - `src/components/clients/sign-contract-dialog.tsx` (firma de contratos de cliente **y** de empleado, ya que este diálogo es compartido) — foto de la contraparte.
  - `src/pages/PublicQuoteSign.tsx` (aprobación pública de cotización por el cliente) — foto del firmante.

### C. Tipo de contrato obligatorio + selección al generar desde cotización
- `src/components/clients/contract-form-dialog.tsx`: `contract_type_id: z.string().min(1, "Selecciona el tipo de contrato")`; se quita la opción "Sin definir" del `<Select>`.
- `src/components/employees/employee-contract-form-dialog.tsx`: mismo cambio de schema y Select.
- **Solo a nivel de aplicación** (no se agrega `NOT NULL` en la base de datos, para no romper contratos históricos que puedan tener el campo vacío).
- `src/pages/QuoteDetail.tsx` (`handleGenerateContract`): se agrega un pequeño diálogo previo "Selecciona el tipo de contrato" (obligatorio, lista `contract_types` con `applies_to='cliente'`) que se debe completar antes de crear el `client_contracts`; el valor elegido se incluye en el insert.

### D. Corrección del desborde de "Vigencia" en el PDF
En `src/lib/pdf.ts`, tanto en `buildContractPdf` (contrato de cliente) como en `generateEmployeeContractPdf` (contrato de empleado): se reemplaza la fila combinada `["Vigencia", "{inicio} → {fin}"]` (que desborda por el carácter "→" y la longitud del texto) por **dos filas separadas** dentro del mismo `drawMatrix`: `["Fecha inicio", inicio]` y `["Fecha fin", fin o "Indefinido"]`. Mismo ancho de columna que el resto de la matriz, sin overflow.

### E. Sección "Datos para el pago" en PDF de contrato de cliente y cotización
- Nueva función auxiliar en `pdf.ts`: `drawPaymentInfoSection(doc, y, colors, company, bankAccounts)` — imprime "Datos para el pago" con el nombre legal/NIT de la empresa y una tabla (`autoTable`) de cuentas bancarias (banco, tipo, número), reutilizando `addSectionTitle`/estilos ya existentes.
- `buildContractPdf` y `buildQuotePdf` reciben un nuevo parámetro opcional `bankAccounts?: CompanyBankAccount[]` y llaman a `drawPaymentInfoSection` antes del bloque de firmas.
- Todos los call-sites de `generateContractPdf`/`buildContractPdf`/`generateQuotePdf`/`buildQuotePdf` (se identificarán exhaustivamente por grep durante la implementación: `Clients.tsx`, `QuoteDetail.tsx`, y cualquier otro) se actualizan para además hacer `supabase.from("company_bank_accounts").select("*")` (mismo momento en que ya cargan `companyProfile`) y pasar el resultado.

### F. Contratante/Contratista + variables de plantilla `{{empresa_...}}`
- En `buildContractPdf`, la sección "Datos del cliente" se reetiqueta/organiza como **"Contratante"** (datos del cliente ya existentes) y se agrega una subsección **"Contratista"** con los datos de la empresa (`legal_name`, `nit`, `address`, `legal_rep_name` desde `company_profile`, ya recibido como parámetro `company`).
- `applyTemplate` en `contract-form-dialog.tsx` y `employee-contract-form-dialog.tsx`: se agregan las variables `{{empresa_nombre}}`, `{{empresa_nit}}`, `{{empresa_direccion}}`, `{{empresa_representante_legal}}`, tomadas de `useCompanyProfile()` (hook ya usado en otros diálogos como `work-plan-editor-dialog.tsx`).
- `src/components/master-data/contract-templates-panel.tsx`: se amplía la lista de variables disponibles mostrada al usuario para incluir las 4 nuevas de empresa.

## Archivos a crear
- `src/components/shared/camera-capture-button.tsx`

## Archivos a editar
- `src/components/clients/quote-form-dialog.tsx`
- `src/components/clients/sign-contract-dialog.tsx`
- `src/pages/PublicQuoteSign.tsx`
- `src/components/clients/contract-form-dialog.tsx`
- `src/components/employees/employee-contract-form-dialog.tsx`
- `src/pages/QuoteDetail.tsx`
- `src/lib/pdf.ts`
- `src/components/master-data/contract-templates-panel.tsx`
- Callers de las funciones de PDF de contrato/cotización (se determinan por grep en la implementación, p. ej. `Clients.tsx`).

## Fuera de alcance
- No se agrega `NOT NULL` a `contract_type_id` en la base de datos (solo validación de formulario).
- No se modifica `photo-upload-field.tsx` (fotos de perfil de empleado/cliente) — la cámara en vivo se agrega solo a los flujos de aprobación/firma explícitamente mencionados.
- No se crean nuevas tablas maestras: cuentas bancarias y datos de empresa ya existen.

## Implementation checklist
- [passed] `quote-form-dialog.tsx`: validación obligatoria de hora inicio/fin y ≥1 día por línea de servicio antes de guardar.
- [passed] `camera-capture-button.tsx`: componente de captura en vivo con `getUserMedia`, manejo de permisos/errores.
- [passed] `sign-contract-dialog.tsx`: botón "Usar cámara" junto al selector de archivo para la foto de la contraparte.
- [passed] `PublicQuoteSign.tsx`: botón "Usar cámara" junto al selector de archivo para la foto del firmante.
- [passed] `contract-form-dialog.tsx` y `employee-contract-form-dialog.tsx`: `contract_type_id` obligatorio (schema + Select sin "Sin definir").
- [passed] `QuoteDetail.tsx`: diálogo de selección obligatoria de tipo de contrato antes de generar el contrato desde la cotización.
- [passed] `pdf.ts`: fila "Vigencia" dividida en "Fecha inicio"/"Fecha fin" en `buildContractPdf` y `generateEmployeeContractPdf`.
- [passed] `pdf.ts`: `drawPaymentInfoSection` + integración en `buildContractPdf` y `buildQuotePdf`; actualización de todos los call-sites para pasar `company_bank_accounts`.
- [passed] `pdf.ts`: reetiquetado Contratante/Contratista con datos de cliente y empresa en `buildContractPdf`.
- [passed] `applyTemplate` (ambos diálogos) + `contract-templates-panel.tsx`: nuevas variables `{{empresa_nombre}}`, `{{empresa_nit}}`, `{{empresa_direccion}}`, `{{empresa_representante_legal}}`.

## Verification checklist
- [manual-required] Crear una cotización con una línea de servicio sin hora/días → se bloquea el guardado con mensaje claro; al completarlos, guarda correctamente.
- [manual-required] En "Firmar contrato" (cliente y empleado) y en la firma pública de cotización, el botón "Usar cámara" abre la cámara del dispositivo y permite capturar/guardar una foto.
- [manual-required] Intentar guardar un contrato de cliente o empleado sin tipo de contrato → bloqueado; al generar un contrato desde una cotización, se exige elegir el tipo antes de crear el registro.
- [manual-required] Descargar el PDF de un contrato con fecha fin larga o indefinido → "Fecha inicio"/"Fecha fin" se muestran completos, sin desbordar el recuadro.
- [manual-required] Descargar el PDF de un contrato de cliente y de una cotización → aparece la sección "Datos para el pago" con las cuentas bancarias y datos de la empresa registrados en "Mi empresa".
- [manual-required] El PDF del contrato de cliente muestra claramente "Contratante" (cliente) y "Contratista" (empresa).
- [manual-required] Aplicar una plantilla de contrato que use `{{empresa_nombre}}` (u otra variable nueva) → se reemplaza con el dato real de "Mi empresa".
- [manual-required] Build/lint del proyecto sin errores tras los cambios.
