# Plan: Reorganización de Reportes, Importación Excel en Tablas Maestras, Áreas/Dependencias

## 1. Reorganización de "Reportes" (agrupado por módulo y tipo de archivo)

**Problema actual**: `src/pages/Reports.tsx` es un solo archivo largo con secciones de KPI/gráficos mezcladas, y al final dos bloques planos: "Reportes exportables" (9 botones Excel) y "Impresión masiva PDF" (3 botones), sin agrupar por módulo.

**Diseño nuevo**: Se reorganiza la página en **Tabs por módulo** (mismo patrón de `Tabs`/`TabsList`/`TabsTrigger` ya usado en `MasterData.tsx`), y dentro de cada tab, dos sub-secciones claras: **Excel** y **PDF** (solo se muestra la sub-sección si el módulo tiene ese tipo de reporte). Los KPIs/gráficos existentes de cada módulo se mueven dentro de su tab correspondiente (no se pierde nada, solo se reubica).

Grupos (tabs) propuestos, con lo que ya existe hoy reubicado + nombres reales de archivo:
- **Personal** (Empleados, Novedades, Permisos, Memorandos, Dotación)
  - Gráficos/KPI: Novedades por tipo (barra), Vencimientos de dotación (KPI), Permisos por cargo (barra) + KPI pendientes/aprobados/rechazados.
  - Excel: Empleados activos, Empleados retirados, Todos los empleados, Novedades por empleado, Novedades por tipo, Dotación pendiente, Permisos por cargo/fecha/empleado.
  - PDF: Todas las novedades, Toda la dotación.
- **Negocios** (Clientes, Contratos, Cotizaciones, Fidelización)
  - Gráficos/KPI: Personal activo por cliente (tabla), Fidelización-percepción (barra + tabla).
  - Excel: Contratos por tipo y municipio, Seguimiento cuidado al cliente, Percepción de clientes.
  - PDF: Todos los contratos.
- **Resumen general** (tab por defecto): mantiene el KPI "Resumen de plantilla" (totales generales), como landing de Reportes.

Esto NO elimina ninguna función existente (`exportPayrollByEmployee`, `generateAllContractsPdf`, etc.) — solo se reordena el JSX dentro de `Tabs`. Cada botón conserva su handler actual.

## 2. Importación desde Excel para Tablas Maestras

**Alcance**: se agrega la capacidad de **importar** (subir un `.xlsx`) para poblar tablas maestras masivamente, evitando la digitación manual una por una. Se implementa de forma genérica reutilizando `exceljs` (ya en el proyecto, confirmado que soporta lectura vía `workbook.xlsx.load(arrayBuffer)` en el navegador — no se requiere instalar ninguna librería nueva).

### 2.1 Utilidad genérica de importación
Nuevo archivo `src/lib/excel-import.ts` con:
- `parseExcelFile(file: File): Promise<Record<string, string>[]>` — lee la primera hoja, usa la fila 1 como encabezados (normalizados a snake_case/lower), retorna un array de objetos fila.
- Se define una plantilla descargable por catálogo (reutilizando `exportToExcel` con datos de ejemplo) para que el usuario sepa el formato esperado.

### 2.2 Componente reutilizable `ImportExcelDialog`
Nuevo `src/components/master-data/import-excel-dialog.tsx`:
- Props: `title`, `columns: { key: string; header: string; required?: boolean }[]`, `onImport: (rows: Record<string,string>[]) => Promise<{ success: number; errors: string[] }>`.
- Botón "Descargar plantilla" (genera un Excel vacío con encabezados esperados vía `exportToExcel`).
- Input de archivo `.xlsx`, previsualización de cuántas filas se detectaron, botón "Importar" que llama `onImport` y muestra un resumen (n. insertados, errores por fila).

### 2.3 Integración en `MasterCatalogPanel` (catálogos simples)
Se agrega un botón "Importar Excel" junto a "Nuevo registro" en `master-catalog-panel.tsx`, habilitado solo si `canManage`. Al importar, cada fila (columnas esperadas: `nombre`, `codigo` si `hasCode`, y la columna del padre si `parent` está definido, ej. "departamento"/"ciudad") se resuelve así:
- Busca el FK del padre por nombre (si aplica) — si no lo encuentra, la fila se reporta como error.
- Hace `insert` fila por fila (o batch) en la tabla, con `status: 'activo'` por defecto.
- Al terminar, refresca la tabla (`fetchRows`) y muestra un toast + resumen de filas importadas/con error.

Esto cubre de una sola vez TODOS los catálogos simples que usan `MasterCatalogPanel`: EPS, Fondo de pensión, ARL, Fondo de cesantías, Fondo de bienestar, Departamentos, Ciudades, Barrios, Categoría de cliente, Cargos, Tiempo de asignación, Tipos de servicio, Categoría/Tipo/Responsable de inventario, Tallas.

### 2.4 Importación en paneles compuestos (uno por uno, con su propio formato)
Se agrega el mismo botón + `ImportExcelDialog` reutilizado, con columnas específicas, a los paneles donde tiene sentido operativo poblar en bloque:
- **Tipos de entrevista** (`interview-types-panel.tsx`): columnas `nombre`, `aplica_a` (empleado/cliente/otro).
- **Tipos de fidelización** (`loyalty-types-panel.tsx`): columnas `nombre`, `descripcion`, `dias_ejecucion`, `enviar_encuesta`, `dias_encuesta`.
- **Tipos de permiso** (`permission-types-panel.tsx`): columnas `nombre`, `es_ley`, `hace_deduccion`, `horas_deduccion`, `cargo_autoriza`.
- **Tarifas** (`wage-rate-panel.tsx`): columnas `codigo`, `nombre`, `valor`, `unidad`, `descripcion`.
- **Tipos de contrato**, **Valores agregados**, **Preguntas de entrevista**, **Costeo**, **Perfiles de acceso**: se dejan solo con digitación manual por ahora (tienen demasiada lógica condicional/relacional anidada — banderas booleanas cruzadas, opciones de puntaje anidadas, JSON de permisos — para un import de una sola fila por registro; no se listaron explícitamente en la solicitud del usuario y forzar un formato de Excel ahí sería frágil). Si el usuario los necesita después, se añaden en una iteración futura.

Cada panel implementa su propio `mapRowToPayload` (validación mínima: nombre obligatorio) reutilizando el mismo diálogo genérico.

## 3. Renombrado de pestañas de Tablas Maestras
En `src/pages/MasterData.tsx`, solo cambia el `label` visual del `TabsTrigger` (el `value` interno y los componentes no cambian):
- "Tarifas laborales" → **"Tarifas"**
- "Preguntas de entrevista" → **"Entrevista"**
- "Perfiles de acceso" → **"Perfiles"**

## 4. Tabla de Áreas/Dependencias + vínculo con Cargos y Empleados

### 4.1 Nueva tabla `areas`
```sql
create table public.areas (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  name text not null,
  status public.employee_status not null default 'activo',
  created_at timestamptz not null default now(),
  constraint areas_company_id_name_key unique (company_id, name)
);
-- RLS: select por compañía; write admin/coordinador_rrhh (mismo patrón que job_positions)
```
Se gestiona con el `MasterCatalogPanel` genérico (catálogo simple: nombre + estado), agregado como nueva pestaña **"Áreas"** en Tablas maestras (junto a "Cargos", ambas pueden vivir dentro de un mismo grupo "Cargos y áreas" con sub-tabs, o pestañas separadas — se deja como sub-tabs de la pestaña "Cargos" para mantener la agrupación pedida).

### 4.2 Cargo (`job_positions`) → Área
```sql
alter table public.job_positions add column area_id uuid references public.areas(id) on delete set null;
```
El panel de Cargos deja de usar el `MasterCatalogPanel` genérico (que no soporta un selector adicional más allá de "parent") y se convierte en un panel dedicado `job-positions-panel.tsx` (mismo patrón visual, con selector de Área añadido al formulario), reemplazando la línea actual `<MasterCatalogPanel table="job_positions" .../>` en `MasterData.tsx`.

### 4.3 Empleado → Área (autocompletada desde el Cargo)
```sql
alter table public.employees add column area_id uuid references public.areas(id) on delete set null;
```
En `employee-form-dialog.tsx`: al seleccionar el Cargo, se busca `job_positions.area_id` y se autocompleta/actualiza el campo Área (mostrado como un campo de solo lectura/deshabilitado, igual patrón que ya existe con el salario autocompletado desde el costeo). Si el cargo no tiene área asignada, el campo queda vacío. El usuario NO edita el área manualmente — se deriva 100% del cargo, tal como se pidió ("cargándolo automáticamente cuando se selecciona el cargo").

### 4.4 Visualización
- `Employees.tsx`: se agrega columna "Área" en la tabla (usando el mismo patrón de `Map` que ya existe para cargos), derivada de `employee.area_id`.
- `EmployeeRecord.tsx`: se agrega el área en la ficha del empleado.
- Reportes de empleados (Excel) en `Reports.tsx`: se agrega columna "Área" a los 3 exports de empleados.

## Archivos nuevos
- `src/lib/excel-import.ts`
- `src/components/master-data/import-excel-dialog.tsx`
- `src/components/master-data/job-positions-panel.tsx` (reemplaza el uso genérico para Cargos)
- `supabase/migrations/migration_<ts>` (tabla `areas`, columnas `area_id` en `job_positions` y `employees`)

## Archivos modificados
- `src/pages/Reports.tsx` (reorganización en tabs por módulo; sin perder ninguna función existente)
- `src/pages/MasterData.tsx` (renombrar 3 labels, nueva pestaña "Áreas" como sub-tab de "Cargos", reemplazar Cargos por `JobPositionsPanel`)
- `src/components/master-data/master-catalog-panel.tsx` (botón "Importar Excel" reutilizando el diálogo genérico)
- `src/components/master-data/interview-types-panel.tsx`, `loyalty-types-panel.tsx`, `permission-types-panel.tsx`, `wage-rate-panel.tsx` (botón de importación con columnas propias)
- `src/components/employees/employee-form-dialog.tsx` (autocompletar área desde cargo)
- `src/pages/Employees.tsx`, `src/pages/EmployeeRecord.tsx`, `src/pages/Reports.tsx` (mostrar/exportar área)
- `src/lib/types.ts` (tipo `Area`, `CAN_MANAGE_AREAS` si aplica — se reutiliza `CAN_MANAGE_JOB_POSITIONS`)

## Notas de alcance
- La importación de Excel hace `insert` (no `upsert`); si el usuario repite una fila con nombre duplicado, la constraint `unique(company_id, name)` hará fallar esa fila puntual y se reportará en el resumen de errores, sin detener el resto del lote.
- No se crean nuevas Edge Functions: todo el parseo ocurre en el navegador (cliente) con `exceljs`, y los inserts van directo a Supabase vía el cliente ya autenticado (RLS existente se respeta).
