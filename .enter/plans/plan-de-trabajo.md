# Logo de la empresa en todos los PDF y reportes Excel

## Contexto
La auditoría del código confirma que el patrón de logo ya existe (`loadImageAsDataUrl` + `addHeader(..., logo)` en `src/lib/pdf.ts`), pero **8 funciones de PDF** no lo usan (llaman `addHeader` sin cargar el logo), **1 pantalla** no pasa el perfil de la empresa a un PDF por lotes, y **`exportToExcel`** (usado por todos los reportes Excel) no tiene ningún branding — es una tabla plana sin logo ni nombre de la empresa.

## PDF — completar el logo en las funciones que faltan
En `src/lib/pdf.ts`, para cada una de estas funciones, agregar `const logo = company?.logo_url ? await loadImageAsDataUrl(company.logo_url) : null;` justo antes de su llamada a `addHeader`, y pasar `logo` como sexto argumento (mismo patrón ya usado en `buildContractPdf`, `generateEmployeeContractPdf`, etc.):

1. `generateAssignmentsPdf`
2. `generatePayrollPdf`
3. `generateAllContractsPdf`
4. `generateAllPayrollPdf`
5. `generateAllDeliveriesPdf`
6. `generateAuditLogPdf`
7. `generateContractTerminationActPdf`
8. `generateWorkPlanPdf`

Además, en `src/pages/Interviews.tsx`, la llamada a `generateInterviewsBatchPdf(...)` no incluye `company: companyProfile` en el mapeo de cada entrevista — se agrega ese campo para que el reporte por lotes también lleve el logo (mismo patrón que `generateEmployeeRecordsBatchPdf` en `Employees.tsx`).

## Excel — agregar encabezado con logo a `exportToExcel`
En `src/lib/excel.ts`:
- Ampliar la firma: `exportToExcel(sheetName, columns, rows, fileName, company?: CompanyProfile | null)`.
- Nuevo helper `loadImageBufferForExcel(url)` (análogo a `loadImageAsDataUrl` de `pdf.ts` pero devolviendo `ArrayBuffer` + extensión, que es lo que espera `workbook.addImage`).
- Cuando se reciba `company`, en vez de escribir el header de columnas directamente en la fila 1 (como hoy, vía `sheet.columns = columns.map(...)` con `header`), se define `sheet.columns` **sin** `header` (solo `key`/`width`) y se construyen manualmente estas filas antes de los datos:
  1. Fila 1 (columnas B en adelante, combinadas): nombre legal de la empresa, negrita, tamaño grande.
  2. Fila 2 (combinada igual): NIT (si existe) + nombre de la hoja/reporte, texto gris pequeño.
  3. Fila 3: vacía (espaciador).
  4. Fila 4: encabezados de columna (con el mismo estilo de fondo/color de marca que ya existe hoy).
  - El logo se inserta como imagen flotante superpuesta en la columna A, filas 1–3 (`worksheet.addImage`), igual que en el PDF donde el texto se desplaza para dejar espacio a la izquierda al logo.
- Si no se pasa `company` (o no tiene `logo_url`), se mantiene exactamente el comportamiento actual (fila de encabezado en la fila 1), para no romper ningún llamador que no lo actualice.

### Actualizar todos los llamadores de `exportToExcel` para pasar la empresa
Todos ya tienen `companyProfile` disponible vía `useCompanyProfile()` (confirmado en la auditoría), solo falta pasarlo como 5.º argumento:
- `src/pages/Reports.tsx` (8 exportaciones: contratos, nómina, dotación, empleados, clientes, cotizaciones, permisos, memorandos)
- `src/pages/Interviews.tsx`
- `src/pages/AuditLog.tsx`
- `src/pages/ClientContracts.tsx`
- `src/pages/EmployeeContracts.tsx`

## Archivos a editar
- `src/lib/pdf.ts` (8 funciones + import ya existente de `loadImageAsDataUrl`).
- `src/lib/excel.ts` (firma ampliada, nuevo helper de imagen, encabezado con logo).
- `src/pages/Interviews.tsx` (companyProfile en `generateInterviewsBatchPdf` + en su llamada a `exportToExcel`).
- `src/pages/Reports.tsx`, `src/pages/AuditLog.tsx`, `src/pages/ClientContracts.tsx`, `src/pages/EmployeeContracts.tsx` (pasar `companyProfile` a cada `exportToExcel`).

## Fuera de alcance
- No se cambia el diseño general de los PDF que ya tienen logo (solo se completan los que faltan).
- No se agrega un logo por defecto si la empresa no ha subido uno (`company?.logo_url` sigue siendo opcional; sin logo, el documento se ve igual que hoy).

## Implementation checklist
- [passed] `pdf.ts`: agregar carga y paso de `logo` en `generateAssignmentsPdf`, `generatePayrollPdf`, `generateAllContractsPdf`, `generateAllPayrollPdf`, `generateAllDeliveriesPdf`, `generateAuditLogPdf`, `generateContractTerminationActPdf`, `generateWorkPlanPdf`.
- [passed] `Interviews.tsx`: agregar `company: companyProfile` al mapeo de `generateInterviewsBatchPdf`.
- [passed] `excel.ts`: nuevo helper de carga de imagen para exceljs; `exportToExcel` acepta `company` opcional y dibuja logo + nombre legal + NIT antes de la tabla de datos; sin `company`, comportamiento idéntico al actual.
- [passed] Actualizar las 12 llamadas a `exportToExcel` (Reports.tsx ×8, Interviews.tsx, AuditLog.tsx, ClientContracts.tsx, EmployeeContracts.tsx) para pasar `companyProfile`.

## Verification checklist
- [manual-required] Generar cada uno de los 8 PDF corregidos con una empresa que tiene `logo_url` configurado → el logo aparece en el encabezado igual que en los PDF que ya lo mostraban.
- [manual-required] Generar el mismo PDF con una empresa sin `logo_url` → el documento se ve igual que antes del cambio (sin errores ni espacios rotos).
- [manual-required] Exportar un reporte Excel con empresa con logo → el archivo .xlsx muestra el logo y el nombre legal antes de la tabla de datos, y las columnas de datos siguen correctas.
- [manual-required] Exportar un reporte Excel con empresa sin logo → se comporta igual que antes (tabla con encabezado en fila 1).
- [passed] Build/lint del proyecto sin errores tras los cambios.
