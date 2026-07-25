# Fila de ejemplo en las plantillas de importación Excel

## Contexto
El botón "Descargar plantilla" (presente en 9 importadores distintos, todos usando el componente genérico `ImportExcelDialog` + `downloadExcelTemplate` de `src/lib/excel-import.ts`) hoy solo genera una fila de encabezados en negrita, sin ningún dato de ejemplo. Se pide agregar, en cada plantilla, una fila de registro ejemplo justo debajo del encabezado para que el usuario vea el formato/tipo de dato esperado por columna (texto libre, fecha, número, booleano "si/no", o nombre exacto que debe coincidir con un catálogo).

**Importante:** como `parseExcelFile` importa cualquier fila con datos después de la fila 1, si el usuario sube el archivo sin borrar la fila de ejemplo, esa fila se intentaría importar como un registro real. Por eso la fila de ejemplo se pinta visualmente distinta (fondo gris + cursiva) y se agrega una nota visible en el diálogo de importación advirtiendo que debe eliminarse antes de subir el archivo.

## Cambios

### 1. `src/lib/excel-import.ts`
Ampliar `downloadExcelTemplate(headers, fileName)` → `downloadExcelTemplate(headers, fileName, exampleRow?)`:
- Si se recibe `exampleRow` (array de strings/números, mismo orden y longitud que `headers`), se agrega como fila 2 con estilo distintivo: `font.italic = true`, color gris (`FF6B7280`), y relleno gris claro (`FFF3F4F1`) — mismo tono "zebra" ya usado en `excel.ts`.
- Sin `exampleRow`, el comportamiento es idéntico al actual (solo encabezado).

### 2. `src/components/master-data/import-excel-dialog.tsx`
- Nueva prop opcional `templateExampleRow?: (string | number)[]`.
- Se pasa como tercer argumento a `downloadExcelTemplate(templateHeaders, templateFileName, templateExampleRow)`.
- Se agrega una nota visible (ícono `AlertTriangle` + texto pequeño) debajo del botón "Descargar plantilla", solo cuando `templateExampleRow` está definido: *"La plantilla incluye una fila de ejemplo en gris — elimínala antes de subir tu archivo."*

### 3. Fila de ejemplo por cada uno de los 9 importadores
Cada `templateExampleRow` debe respetar exactamente el orden/longitud de su `templateHeaders` ya existente:

| Archivo | Headers (ya existentes) | Fila de ejemplo propuesta |
|---|---|---|
| `interview-types-panel.tsx` | nombre, aplica_a | "Entrevista de Selección Operativo", "cliente" |
| `job-positions-panel.tsx` | nombre, area | "Auxiliar de Aseo", "Operaciones" |
| `loyalty-types-panel.tsx` | nombre, descripcion, dias_ejecucion, enviar_encuesta, dias_encuesta, tipo_entrevista | "Visita de Cortesía Trimestral", "Seguimiento de satisfacción del cliente", "90", "si", "93", "Encuesta de Percepción de Servicio" |
| `permission-types-panel.tsx` | nombre, es_ley, hace_deduccion, horas_deduccion, cargo_autoriza | "Licencia por Luto", "si", "no", "", "Director de Gestión Humana" |
| `wage-rate-panel.tsx` | codigo, nombre, valor, unidad, descripcion | "auxilio_transporte", "Auxilio de Transporte", "200000", "cop", "Valor legal vigente" |
| `Clients.tsx` | nombre, nit, categoria, departamento, ciudad, barrio, direccion, contacto, telefono, celular, correo | "ACME Colombia S.A.S.", "900123456-1", "Logística", "Antioquia", "Medellín", "El Poblado", "Calle 10 # 40-50", "Carlos Pérez", "6041234567", "3001234567", "carlos.perez@acme.com" |
| `Employees.tsx` | nombre, documento, cargo, telefono, correo, fecha de ingreso, salario, eps, arl, pension, cesantias, bienestar, notas | "Juan Sebastián Gómez", "1023456789", "Auxiliar de Aseo", "3159876543", "juan.gomez@example.com", "2025-01-15", "1500000", "EPS Sanitas", "ARL Colmena", "Protección", "Porvenir", "Comfama", "" |
| `social-security-provider-panel.tsx` (EPS/ARL/Pensión/Cesantías/Bienestar — 5 pestañas, mismo componente) | nombre, codigo, telefono, asesor, direccion, correo, pagina_gestion, usuario_acceso, clave_acceso, observaciones | Nombre varía según `table` (mapa: EPS→"EPS Sanitas", ARL→"ARL Colmena", pensión→"Protección", cesantías→"Porvenir Cesantías", bienestar→"Comfama"); resto de columnas con datos de ejemplo genéricos plausibles |
| `master-catalog-panel.tsx` (reutilizado por 12 catálogos: departamentos, ciudades, barrios, categoría de empresa, áreas, tiempo de asignación, tipos de servicio, categoría/tipo/responsable de inventario, tallas, tipos de solicitud de personal) | nombre (+ código si aplica, + columna del padre si aplica) | Ejemplo específico por tabla mediante un pequeño mapa `table → { name, parent? }` (ej. departamentos→"Antioquia"; ciudades→"Medellín" con departamento="Antioquia"; barrios→"El Poblado" con ciudad="Medellín"; tallas→"M"; etc.), con fallback genérico "Ejemplo 1" para cualquier tabla no mapeada |

## Archivos a editar
- `src/lib/excel-import.ts`
- `src/components/master-data/import-excel-dialog.tsx`
- `src/components/master-data/interview-types-panel.tsx`
- `src/components/master-data/job-positions-panel.tsx`
- `src/components/master-data/loyalty-types-panel.tsx`
- `src/components/master-data/permission-types-panel.tsx`
- `src/components/master-data/wage-rate-panel.tsx`
- `src/components/master-data/social-security-provider-panel.tsx`
- `src/components/master-data/master-catalog-panel.tsx`
- `src/pages/Clients.tsx`
- `src/pages/Employees.tsx`

## Implementation checklist
- [passed] `excel-import.ts`: `downloadExcelTemplate` acepta `exampleRow?` y lo escribe en la fila 2 con estilo gris/cursiva.
- [passed] `import-excel-dialog.tsx`: prop `templateExampleRow`, se pasa a `downloadExcelTemplate`, y se muestra la nota de advertencia cuando está presente.
- [passed] Los 9 usos de `ImportExcelDialog` reciben `templateExampleRow` con el contenido de la tabla anterior (arrays alineados 1 a 1 con sus `templateHeaders`).
- [passed] `master-catalog-panel.tsx`: mapa de ejemplo por tabla (12 catálogos) + fallback genérico, ensamblado dinámicamente según `hasCode`/`parent` igual que ya se arma `templateHeaders`.
- [passed] `social-security-provider-panel.tsx`: mapa de nombre de ejemplo por `table` (5 variantes), resto de columnas del `EXCEL_FIELD_MAP` con valores genéricos.

## Verification checklist
- [manual-required] Descargar la plantilla de cada uno de los 9 importadores y confirmar que la fila 2 muestra el registro de ejemplo con relleno gris/cursiva, alineado correctamente bajo cada encabezado.
- [manual-required] Confirmar visualmente la nota de advertencia bajo el botón "Descargar plantilla" en el diálogo de importación.
- [manual-required] Para el catálogo genérico (`MasterCatalogPanel`), descargar la plantilla de al menos "Ciudades" (con columna de padre) y "Tallas" (sin padre) y confirmar que el ejemplo trae el valor de departamento/ciudad correspondiente cuando aplica.
- [manual-required] Para `SocialSecurityProviderPanel`, descargar la plantilla de EPS y de ARL y confirmar que el nombre de ejemplo cambia según la pestaña.
- [passed] Build/lint del proyecto sin errores tras los cambios.
