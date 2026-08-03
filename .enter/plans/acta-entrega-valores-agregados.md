# Acta de entrega de valores agregados + inventario para clientes

## Contexto
El sistema gestiona dotación/inventario para **empleados**, pero los **valores agregados** de los contratos de clientes (`contract_addon_options`, enlazados a contratos vía `contract_addons`) no producen entregas rastreables. Se necesita:

1. Marcar **categorías de inventario** como "aplica a contratos de clientes" y **asociarlas a valores agregados**, para poder entregar ítems de inventario a los clientes cuando su contrato incluye ese valor agregado.
2. Generar **actas de recibo** de los valores agregados entregados, con: fotos (varias) de los elementos y su condición, **modo de entrega** (préstamo / comodato / definitivo), **foto de aceptación del cliente** y **firma del usuario del sistema que entrega**.
3. Generar el acta en **PDF** con la cabecera/estilo del sistema, con un **enlace para enviar al cliente**, y que el acta forme parte de la **hoja de vida del cliente**.
4. **Devolución** como **complemento** que se adhiere al acta original (acta hija de tipo devolución).
5. Creación del acta: **auto-borrador al guardar un contrato** que incluya valores agregados vinculados a inventario **+ creación manual** desde la hoja de vida del cliente.
6. Al cargar **nuevo inventario**, poder subir una **foto del recibo** del stock.

## Modelo de datos (una migración nueva)
Patrón de `migration_20260731_141621000` (uniform_issue_types): `company_id` con `default public.get_current_company_id(auth.uid())` + `references public.companies(id) on delete cascade`, trigger `trg_set_company_id` (`public.set_company_id()`), `enable row level security`, políticas por compañía y rol (`public.has_role(auth.uid(),'admin'|'coordinador_rrhh'|'supervisor')`), trigger de auditoría `trg_audit_log` (`public.log_audit_event()`).

1. `inventory_categories` += `applies_to_client_contracts boolean not null default false`.
2. `inventory_items` += `receipt_photo_url text` (foto del recibo de stock).
3. `contract_addon_options` += `inventory_category_id uuid references public.inventory_categories(id) on delete set null`.
4. Enums nuevos (create type, idempotentes):
   - `delivery_act_kind`('entrega','devolucion')
   - `delivery_mode`('prestamo','comodato','definitivo')
   - `delivery_act_status`('borrador','entregado','devuelto','anulado')
   - `item_condition`('bueno','regular','danado')
5. `client_delivery_acts` (id, company_id, act_number, **kind** default 'entrega', **parent_acta_id** uuid self-FK on delete cascade, client_id FK not null, contract_id FK on delete set null, delivery_date date, delivery_mode, delivered_by_user_id uuid (auth.uid(), sin FK cruzada), delivered_by_name text, delivery_user_signature_url text, client_rep_name text, client_rep_document text, client_acceptance_photo_url text, notes text, status default 'borrador', pdf_url text, created_at, updated_at) + triggers (set_company_id, updated_at con `moddatetime` o función, audit) + RLS. El `parent_acta_id` + `kind='devolucion'` materializa el **complemento de devolución** que se adhiere al acta original.
6. `client_delivery_act_items` (id, act_id FK on delete cascade, company_id, inventory_item_id FK on delete set null, description, quantity numeric default 1, condition `item_condition`, photo_url, created_at) + triggers + RLS.
7. Storage buckets **públicos** (lectura pública; escritura/edición/borrado por autenticados), mismo patrón que `company-assets`:
   - `delivery-acts` (PDF generado, fotos de elementos, firmas, foto de aceptación).
   - `inventory-receipts` (foto del recibo de stock).

## PDF — `src/lib/pdf.ts`
Nuevo `buildDeliveryActDoc(act, client, contract, items, companyProfile, logoDataUrl)` que **reutiliza** `addHeader`, `addFooter`, `drawMatrix`, `addSectionTitle`, `drawContractSignatures`, `ensureSpace`, `imageFormatFromDataUrl`, `hexToRgb`, `DEFAULT_BRAND_COLOR`, tipo `DocColors`. Dibuja: cabecera corporativa, título ("Acta de entrega de valores agregados" / "Acta de devolución"), matriz (cliente, contrato, modo, fecha, quien entrega), tabla de ítems (descripción, cantidad, condición, miniatura de foto embebida vía `supabase.storage.from('delivery-acts').download(path)`→blob→dataURL→`addImage`), sección de firmas (firma del usuario + foto de aceptación del cliente), observaciones. Devuelve el `jsPDF`.

El **componente** hace: `doc.output('blob')` → sube a `delivery-acts` → `getPublicUrl` → guarda `pdf_url` en el acta; y `doc.save()` para descarga directa.

## Tipos — `src/lib/types.ts`
`export type ClientDeliveryAct = Tables<"client_delivery_acts">;`, `export type ClientDeliveryActItem = Tables<"client_delivery_act_items">;` + mapas de labels: `DELIVERY_ACT_KIND_LABELS`, `DELIVERY_MODE_LABELS`, `DELIVERY_ACT_STATUS_LABELS`, `ITEM_CONDITION_LABELS`. (El `src/integrations/supabase/types.ts` se regenera solo tras aplicar la migración; no editarlo a mano.)

## Componentes UI

### `src/components/master-data/inventory-categories-panel.tsx` (NUEVO)
Lista CRUD de categorías con columnas: nombre, **checkbox "aplica contratos de clientes"**, estado. Reemplaza `MasterCatalogPanel` para `inventory_categories` en `MasterData.tsx` (sub-pestaña Inventario → Categoría) y en `inventory-panel.tsx` (diálogo Categoría). Usa `masterCrudFlags` (`tablas_maestras` / `inventario`) para respetar el perfil (mismo patrón que `shift-types-panel`).

### `src/components/master-data/addon-options-panel.tsx`
Añade un `Select` de **categoría de inventario** (filtra categorías con `applies_to_client_contracts=true`), guarda `inventory_category_id` en el payload. Muestra el nombre de la categoría en la tabla.

### `src/components/uniform/inventory-panel.tsx`
En el formulario de ítem, campo para **subir foto del recibo** a `inventory-receipts` + miniatura + "ver actual". Reutiliza el patrón de `uploadAsset` de `company-profile-panel.tsx` (supabase.storage.upload + getPublicUrl). Muestra la miniatura en la fila de la tabla si existe.

### `src/components/clients/delivery-act-form-dialog.tsx` (NUEVO)
Formulario del acta. Props: `open`, `onOpenChange`, `clientId`, `contractId?`, `editingAct?`, `mode` ('entrega'|'devolucion'), `parentActaId?`.
- Selección de cliente/contrato (preseleccionados si viene de la hoja de vida). Multiselección de **valores agregados** del contrato (vía `contract_addons` + `contract_addon_options`). Al elegir, **precarga ítems** de `inventory_items` cuyas categorías estén vinculadas a los valores agregados seleccionados (editable: agregar/quitar, cantidad, condición, foto por ítem).
- Modo de entrega (préstamo/comodato/definitivo), **quien entrega** (auto = `profile.full_name` + `user.id`, editable), **firma** (subir imagen), datos del representante del cliente, **foto de aceptación del cliente** (subir), observaciones.
- Botones: **Guardar borrador** / **Guardar y generar PDF** (genera PDF, sube, guarda `pdf_url`, pasa status a 'entregado' si se genera; en devolución, pasa el acta original a 'devuelto').

### `src/pages/ClientRecord.tsx`
Nueva pestaña **"Actas de entrega"** (junto a Sedes/Cotizaciones/Contratos). Lista actas del cliente (`client_delivery_acts` + `client_delivery_act_items`); agrupa devoluciones bajo su acta origen (`parent_acta_id`). Acciones por acta: **Ver PDF** (abre `pdf_url`), **Descargar**, **Editar** (si `status='borrador'`), **Registrar devolución** (abre `DeliveryActFormDialog` modo devolución con `parentActaId`), **Generar/Regenerar PDF**. Botón **"Nuevo acta"** (creación manual, opción A). Respeta permisos con `can(profile,'negocios','clientes','create'|'update')`.

### `src/components/clients/contract-form-dialog.tsx`
Tras guardar el contrato (y sincronizar `contract_addons`), leer los `contract_addon_options` de los addons guardados que tengan `inventory_category_id`; si el contrato no tiene ya un acta borrador de entrega, **crear automáticamente una acta borrador** (`kind='entrega'`, `status='borrador'`, `contract_id`, `client_id`) con los ítems de `inventory_items` de esas categorías precargados en `client_delivery_act_items` (sin foto/condición). (Opción C: auto-borrador.) Leer el archivo al implementar para enganchar el post-guardado sin romper el flujo existente.

### `src/pages/MasterData.tsx`
Reemplazar la instancia de `MasterCatalogPanel` (table=`inventory_categories`) por `<InventoryCategoriesPanel moduleKey="tablas_maestras" submoduleKey="inventario" />`.

## Archivos a tocar
- `supabase/migrations/migration_<timestamp>` (nueva; aplicar con `supabase_migration`).
- `src/lib/types.ts`, `src/lib/pdf.ts`.
- `src/components/master-data/inventory-categories-panel.tsx` (nuevo), `src/components/master-data/addon-options-panel.tsx`, `src/components/uniform/inventory-panel.tsx`, `src/components/clients/delivery-act-form-dialog.tsx` (nuevo), `src/pages/ClientRecord.tsx`, `src/components/clients/contract-form-dialog.tsx`, `src/pages/MasterData.tsx`.

## Implementation checklist
- [ ] Migración crea `applies_to_client_contracts` en `inventory_categories`, `receipt_photo_url` en `inventory_items`, `inventory_category_id` en `contract_addon_options`, los 4 enums, `client_delivery_acts`, `client_delivery_act_items`, los buckets `delivery-acts` e `inventory-receipts` con políticas, triggers `set_company_id`/audit/updated_at y RLS por compañía en las 2 tablas nuevas.
- [ ] Tras aplicar la migración, `src/integrations/supabase/types.ts` regenera los tipos de las tablas/columnas nuevas (verificar que `client_delivery_acts`, `client_delivery_act_items` y los enums aparecen).
- [ ] `src/lib/types.ts` exporta `ClientDeliveryAct`, `ClientDeliveryActItem` y los 4 mapas de labels.
- [ ] `src/lib/pdf.ts` expone `buildDeliveryActDoc(...)` que reutiliza `addHeader`/`addFooter`/`drawMatrix`/`drawContractSignatures` y embebe fotos de ítems y de aceptación.
- [ ] `InventoryCategoriesPanel` reemplaza a `MasterCatalogPanel` para `inventory_categories` en `MasterData.tsx` y en `inventory-panel.tsx`; persiste y muestra `applies_to_client_contracts`.
- [ ] `AddonOptionsPanel` guarda `inventory_category_id` y solo ofrece categorías con `applies_to_client_contracts=true`.
- [ ] `inventory-panel.tsx` permite subir/mostrar foto del recibo del ítem (bucket `inventory-receipts`).
- [ ] `DeliveryActFormDialog` crea/actualiza acta + ítems, precarga ítems desde los valores agregados vinculados, sube fotos/firma/aceptación a `delivery-acts`, y genera/sube/guarda `pdf_url`.
- [ ] `ClientRecord.tsx` muestra la pestaña "Actas de entrega" con todas las acciones (ver/descargar PDF, editar borrador, registrar devolución, regenerar PDF, nuevo acta) y agrupa devoluciones bajo su acta origen.
- [ ] `ContractFormDialog` crea un acta borrador de entrega con ítems precargados cuando el contrato tiene valores agregados vinculados a inventario y no existe ya un borrador para ese contrato.
- [ ] Permisos por perfil respetados en botones de crear/editar/eliminar del acta y categoría (`can(...)` / `masterCrudFlags`).
- [ ] `pnpm run build` pasa sin errores de TS/lint.

## Verification checklist
- **Positiva**: crear una categoría con "aplica contratos" activada; asociarla a un valor agregado; crear un ítem de inventario en esa categoría con foto de recibo; crear un contrato de cliente con ese valor agregado → se crea un acta borrador con el ítem precargado; desde la hoja de vida del cliente completar fotos/condición/firma/aceptación y "Guardar y generar PDF" → se abre/guarda un PDF con cabecera corporativa, tabla de ítems con miniaturas, firmas y foto de aceptación; el `pdf_url` es accesible sin sesión (enlace para el cliente); el acta aparece en la pestaña "Actas de entrega" del cliente.
- **Devolución (complemento)**: desde un acta de entrega entregada, "Registrar devolución" → se crea un acta hija `kind='devolucion'` con su PDF; el acta original pasa a `status='devuelto'`; en la hoja de vida la devolución aparece adherida al acta original.
- **Negativa/por defecto**: una categoría sin "aplica contratos" no aparece en el Select del valor agregado; un contrato sin valores agregados vinculados a inventario no crea acta borrador; un usuario sin permiso de edición no ve "Nuevo acta"/"Editar"/"Registrar devolución"; un acta no borrador no permite "Editar".
- **Límite**: acta con 0 ítems (sólo valores agregados sin categoría vinculada) se guarda y genera PDF sin ítems; varias fotos por acta embebidas en el PDF en distintas páginas; `delivery-acts` y `inventory-receipts` sólo aceptan escritura de usuarios autenticados (lectura pública).
- **Build**: `pnpm run build` verde tras la migración aplicada y los tipos regenerados.
