# Plan: Contactos/ubicación de clientes, valores agregados en contrato, inventario de dotación, PDFs

## Contexto
Sobre el sistema ya construido (empleados, clientes, contratos, dotación, memorandos, calendario, multiempresa), se agregan: datos de contacto y ubicación jerárquica para clientes, valores agregados parametrizables + texto de cláusulas en el contrato, un submódulo de Inventario dentro de Dotación con descuento automático de stock y foto de entrega, y generación de PDF descargable para Contrato, Dotación, Programación y Novedades.

Decisiones confirmadas:
- Ubicación: catálogo básico inicial (32 departamentos + capitales), editable/ampliable por el admin.
- Tallas: tabla maestra editable (sirve para cualquier tipo de prenda/calzado).
- PDF: archivos reales descargables (jsPDF, generado en el cliente, mismo patrón que la exportación CSV existente).
- Foto de entrega: captura desde cámara o galería del celular al momento de firmar (input file con `capture="environment"`, sin librerías nuevas).

## 1. Base de datos

**Ubicación jerárquica (tablas maestras, con `company_id`):**
- `departments` (id, company_id, name, status)
- `cities` (id, company_id, department_id FK, name, status)
- `neighborhoods` (id, company_id, city_id FK, name, status)
- Seed: 32 departamentos de Colombia + su ciudad capital como primera ciudad de cada uno (el admin agrega más ciudades/barrios luego).

**Clientes — datos de contacto extendidos:**
- Alter `clients`: agregar `contact_mobile` (celular), `contact_email`, `location_url` (enlace de ubicación, ej. Google Maps), `department_id` FK, `city_id` FK, `neighborhood_id` FK. Se conserva `address` (dirección) y `contact_name` (contacto directo) ya existentes; `city` (texto libre) queda deprecado a favor de `city_id` pero no se borra la columna todavía (evita romper datos existentes) — simplemente se deja de usar en el formulario nuevo.

**Valores agregados de contrato:**
- Tabla maestra `contract_addon_options` (id, company_id, name, status) — administrable desde Tablas Maestras, y también se puede crear al vuelo desde el propio formulario de contrato (según lo pedido: "aparece en el contrato cuando se cree lo debe cargar").
- Tabla relacional `contract_addons` (contract_id FK, addon_id FK) para permitir selección múltiple tipo checklist en el contrato.
- Alter `client_contracts`: agregar `custom_clause_text` (text) — espacio de texto libre parametrizado adicional dentro del contrato (cláusulas particulares).

**Inventario de dotación:**
- Tablas maestras: `inventory_categories` (id, company_id, name, status), `inventory_item_types` (id, company_id, name, status) — "tipo", `inventory_responsibles` (id, company_id, name, status) — responsable del inventario, `garment_sizes` (id, company_id, name, status) — tallas.
- Tabla `inventory_items` (id, company_id, name, category_id FK, type_id FK, responsible_id FK, size_id FK nullable, location text, stock_quantity integer, min_stock integer nullable, status, created_at) — el ítem de inventario concreto (ej. "Camisa polo talla M").
- Alter `uniform_deliveries`: agregar `inventory_item_id` FK nullable (qué ítem se entrega, opcional porque no todas las entregas tienen que descontar stock), `quantity` integer default 1, `photo_url` text (foto de la entrega).
- Trigger `AFTER UPDATE` en `uniform_deliveries`: cuando `status` cambia a `entregada` Y tiene `inventory_item_id`, descuenta `quantity` del `stock_quantity` del item (con protección contra doble descuento si ya estaba entregada). Se bloquea la firma si no hay stock suficiente (validación en el trigger, lanza excepción).
- Bucket de Storage `uniform-deliveries` (público de lectura, escritura solo autenticados) para las fotos.

**RLS:** todas las tablas nuevas siguen el patrón ya existente (`company_id = get_current_company_id`, catálogos con lectura amplia y escritura admin/rrhh o admin/coordinador/supervisor según corresponda a `CAN_MANAGE_UNIFORMS` / `CAN_MANAGE_MASTER_DATA` / `CAN_MANAGE_CONTRACTS`).

## 2. Frontend

**Tablas Maestras (`MasterData.tsx`):** se agregan pestañas nuevas: Departamentos, Ciudades (con selector de Departamento padre), Barrios (con selector de Ciudad padre), Valores agregados de contrato, Categoría de inventario, Tipo de inventario, Responsable de inventario, Tallas. Para las jerárquicas (Ciudad/Barrio) se extiende `MasterCatalogPanel` con un `parentField` opcional (fk + select + tabla padre) en vez de crear componentes nuevos desde cero.

**Cliente (`client-form-dialog.tsx`):** se agregan campos: Contacto directo (ya existe como `contact_name`), Celular (`contact_mobile`), Correo (`contact_email`), Dirección (ya existe), Ubicación (`location_url`, input tipo url/texto con validación básica), y 3 selects encadenados Departamento → Ciudad → Barrio (cada uno filtra el siguiente).

**Contrato (`contract-form-dialog.tsx`):**
- Sección "Valores agregados": checklist multi-selección alimentado desde `contract_addon_options`, con opción rápida "+ Agregar nuevo valor agregado" (crea el registro en la tabla maestra al vuelo y lo agrega marcado).
- Campo nuevo `custom_clause_text` (textarea grande) para cláusulas particulares/texto parametrizado adicional.
- Botón "Descargar PDF" del contrato ya guardado (ver sección PDF).

**Dotación → submenú "Inventario":**
- Nueva ruta `/dotacion/inventario` (o pestaña dentro de `/dotacion`, se implementa como `Tabs` "Entregas" / "Inventario" dentro de la misma página `UniformDeliveries.tsx` para mantener la navegación simple, ya que ambos comparten el mismo ítem de menú "Dotación").
- Pestaña Inventario: listado de `inventory_items` con columnas categoría/tipo/talla/responsable/ubicación/stock; botones para gestionar Categoría, Tipo, Responsable como tablas maestras rápidas (modal reutilizando `MasterCatalogPanel` embebido) tal como se pidió explícitamente ("se pueda crear un botón de categoría, tipo, responsable como tablas maestras").
- Al generar/editar una entrega de dotación, se agrega selección opcional de `inventory_item_id` + `quantity` + talla (si aplica).

**Firma de entrega (`sign-delivery-dialog.tsx`):**
- Se agrega captura de foto: `<input type="file" accept="image/*" capture="environment">` con preview, subida a Storage (`uniform-deliveries` bucket) antes de guardar la firma.
- Al confirmar, se guarda `photo_url`, y el descuento de stock ocurre automáticamente vía el trigger de base de datos (no requiere lógica adicional en frontend, solo enviar `inventory_item_id`/`quantity` si fueron definidos en la entrega).
- Si el stock es insuficiente, el update fallará con el mensaje de la excepción del trigger — se muestra como toast de error.

**Generación de PDF (nuevo util compartido `src/lib/pdf.ts` con jsPDF + jspdf-autotable):**
- `generateContractPdf(contract, client)` — datos del cliente, condiciones, valores agregados marcados, cláusulas.
- `generateDeliveryPdf(delivery, employee)` — recibo de dotación con firma (imagen embebida) y foto si existe.
- `generateAssignmentsPdf(assignments[], filtros)` — tabla de programación vigente.
- `generatePayrollPdf(events[], filtros)` — tabla de novedades (mismo criterio que la exportación CSV existente, pero en PDF).
- Se agrega un botón "Descargar PDF" en: `Clients.tsx` (por cada contrato), `UniformDeliveries.tsx` (por cada entrega firmada), `Assignments.tsx` (vista lista), `Payroll.tsx` (junto al botón CSV existente).
- Dependencia nueva: `jspdf` y `jspdf-autotable` (se agregan con `add_dependency`).

## Archivos clave a crear/modificar
- Migraciones SQL: ubicación jerárquica + seed, contacto de cliente, valores agregados de contrato + relación, inventario completo + trigger de descuento + bucket storage, RLS de todo lo anterior.
- `src/lib/types.ts` — nuevos tipos/labels/permisos.
- `src/lib/pdf.ts` — utilidades de generación de PDF.
- `src/components/master-data/master-catalog-panel.tsx` — extender con soporte de FK padre opcional.
- `src/pages/MasterData.tsx` — nuevas pestañas.
- `src/components/clients/client-form-dialog.tsx` — campos de contacto y ubicación jerárquica.
- `src/components/clients/contract-form-dialog.tsx` — valores agregados + cláusulas + botón PDF.
- `src/pages/Clients.tsx` — botón descargar PDF de contrato.
- `src/pages/UniformDeliveries.tsx` — pestañas Entregas/Inventario, selección de ítem al generar/editar entrega.
- `src/components/uniform/sign-delivery-dialog.tsx` — captura de foto + envío de item/cantidad.
- `src/components/uniform/inventory-panel.tsx` (nuevo) — listado de inventario + accesos a catálogos rápidos.
- `src/pages/Assignments.tsx`, `src/pages/Payroll.tsx` — botón de descarga PDF.
- `add_dependency`: `jspdf`, `jspdf-autotable`.

## Verificación
- Crear un cliente con celular, correo, ubicación (enlace) y Departamento → Ciudad → Barrio en cascada.
- Crear un valor agregado nuevo desde el propio formulario de contrato y verificar que quede disponible también en Tablas Maestras.
- Crear categoría/tipo/responsable/talla de inventario y un ítem con stock; generar una entrega de dotación ligada a ese ítem, firmarla con foto, y confirmar que el stock decrece y que no permite entregar más de lo disponible.
- Descargar el PDF de: un contrato, una entrega de dotación firmada (con firma y foto visibles), la programación activa, y las novedades filtradas.
