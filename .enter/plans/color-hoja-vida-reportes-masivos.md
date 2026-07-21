# Plan: Color de encabezado configurable, hoja de vida combinada, reportes masivos matriciales

## Contexto
Bug de "Invalid key" en Storage ya corregido (se sanitiza el nombre de archivo eliminando tildes/caracteres especiales antes de subir a `company-assets`). Ahora se piden 3 mejoras:

1. **Hojas de vida agrupadas por empleado en un solo PDF**: al imprimir varios empleados desde el listado, generar **un único archivo PDF combinado** (salto de página entre cada empleado, encabezado de empresa repetido en cada uno) en vez de una descarga por empleado.
2. **Color de encabezado configurable**: en "Mi empresa", un selector de color que reemplace el `BRAND_COLOR` fijo actual en todos los PDFs generados.
3. **Reportes masivos matriciales**: en Reportes, 3 botones nuevos — Todos los Contratos (clientes + empleados, agrupados por cliente y por empleado), Todas las Novedades (agrupadas por empleado), Toda la Dotación (agrupada por empleado, con firma y foto) — todo en un único PDF con formato de cuadrícula.

## 1. Base de datos
- `company_profile`: agregar columna `header_color text` (se guarda como hex, ej. `#12433F`; default al verde institucional actual).

## 2. `src/lib/pdf.ts` — color dinámico
- Quitar la constante fija `BRAND_COLOR` como único valor; agregar un helper `resolveBrandColor(company)` que convierte `company.header_color` (hex) a `[r,g,b]` si existe, si no cae al verde institucional por defecto (mismo valor actual, sin romper nada si el usuario no configuró color).
- Todas las funciones que usan `BRAND_COLOR` (`addHeader`, `addFooter` no lo usa pero `addSectionTitle`, `drawMatrix` fillColor de encabezados, `headStyles` de las tablas con `head`) reciben o derivan este color a partir del `company` ya pasado como parámetro — no se cambia la firma pública de las funciones exportadas, solo la lógica interna que hoy usa la constante fija.
- `BRAND_SOFT`/`ZEBRA_COLOR` se derivan también del color elegido (versión clara/tenue del mismo tono) para que el look sea coherente, usando una conversión simple hex→hsl→aclarar.

## 3. `src/components/master-data/company-profile-panel.tsx` — selector de color
- Nuevo campo "Color de encabezado de documentos PDF" con `<input type="color">` nativo (sin librerías nuevas) + vista previa de una barra con ese color, junto al resto del formulario de datos generales.
- Se guarda en `header_color` al enviar el formulario.

## 4. Hoja de vida combinada (un solo PDF)
- Refactor de `generateEmployeeFullRecordPdf` en `pdf.ts`: se extrae la lógica de dibujo de UN empleado a una función interna `drawEmployeeRecordSection(doc, input)` que ya no llama `addFooter`/`saveDoc` — solo dibuja.
- `generateEmployeeFullRecordPdf(input)` (un solo empleado) sigue existiendo para el botón individual en `EmployeeRecord.tsx`, ahora como wrapper: crea el doc, llama `drawEmployeeRecordSection`, agrega footer y guarda.
- Nueva función `generateEmployeeRecordsBatchPdf(inputs: EmployeeFullRecordInput[])`: crea un solo `jsPDF`, itera cada input dibujando su encabezado + sección completa, y antes de cada empleado (excepto el primero) llama `doc.addPage()`. Al final agrega el footer común y hace un solo `save()` con nombre genérico (ej. `hojas-de-vida-<fecha>.pdf`).
- `Employees.tsx`: el botón "Imprimir hojas de vida" deja de hacer un loop con descargas individuales y en su lugar arma el arreglo de `EmployeeFullRecordInput` por cada empleado filtrado y llama una sola vez a `generateEmployeeRecordsBatchPdf`.

## 5. Reportes masivos matriciales (`Reports.tsx` + nuevas funciones en `pdf.ts`)
Se agregan 3 funciones nuevas en `pdf.ts`, todas con formato `theme: "grid"` y color dinámico:

- **`generateAllContractsPdf(clientContracts, employeeContracts, clientsMap, employeesMap, company)`**: sección "Contratos por cliente" (una tabla agrupada, con subtítulo por cada cliente que tiene contratos) y sección "Contratos por empleado" (igual, agrupado por empleado). Cada fila resume número, vigencia, estado, tipo.
- **`generateAllPayrollPdf(events, employeesMap, company)`**: agrupa por empleado — subtítulo con el nombre y una tabla con sus novedades (tipo, periodo, horas, estado), iterando todos los empleados que tengan al menos una novedad.
- **`generateAllDeliveriesPdf(deliveries, employeesMap, company)`**: agrupa por empleado — subtítulo + tabla de sus entregas (periodo, fecha, estado) y, para las entregadas, la firma y foto igual que en `generateEmployeeFullRecordPdf` (reutilizando el mismo bloque de dibujo de firma/foto ya existente, extraído a un helper compartido `drawSignatureAndPhotoRow`).

En `Reports.tsx`, sección nueva "Impresión masiva (PDF)" con 3 botones que consultan todo (sin filtro adicional, tal como se pidió) y llaman a estas funciones.

## Archivos clave a crear/modificar
- Migración SQL: `alter table company_profile add column header_color text`.
- `src/lib/types.ts` — incluir `header_color` en `CompanyProfile` (ya viene automático de Supabase types).
- `src/lib/pdf.ts` — helper de color dinámico, refactor de hoja de vida a función combinable, 3 funciones nuevas de reporte masivo, helper compartido de firma+foto.
- `src/components/master-data/company-profile-panel.tsx` — selector de color.
- `src/pages/Employees.tsx` — cambiar el loop de impresión individual por una sola llamada combinada.
- `src/pages/Reports.tsx` — 3 botones nuevos de impresión masiva PDF.

## Verificación
- Subir una firma/logo con nombre que tenga tildes (ej. "Firma jurídica de la empresa") y confirmar que ya no falla.
- Configurar un color de encabezado personalizado en "Mi empresa" y descargar cualquier PDF (contrato, dotación, hoja de vida) verificando que el encabezado usa ese color.
- Filtrar empleados (ej. solo activos) e imprimir hojas de vida: confirmar que se descarga UN SOLO PDF con todos, cada uno en su propia página con el encabezado de empresa.
- Desde Reportes, descargar "Todos los contratos", "Todas las novedades" y "Toda la dotación": confirmar que cada PDF agrupa correctamente por empleado/cliente con formato de cuadrícula, y que las entregas de dotación muestran firma y foto cuando existen.
