# Plan: Check "No afecta inventario" en cargos + bitácora sin título, organizada por tipo

## Objetivo
1. Al crear un **cargo** (tablas maestras), un check **"No afecta inventario"**.
2. Al **crear una bitácora**, si el cargo del usuario actual tiene ese check marcado, **ocultar** el selector "Tipo de inventario asociado" (las opciones de restar inventario).
3. **Quitar el título** de la novedad en la bitácora (formulario) y dejar que la novedad se identifique por su **descripción**, organizada **por tipo** en la tabla de consulta.
4. Mostrar un **breve resumen de la descripción** en la tabla de consulta.

Confirmado con el usuario: el check es "No afecta inventario" (marcado = no maneja inventario → oculta opciones), y se evalúa sobre el **cargo del usuario que crea la bitácora**.

---

## 1. Migración (Enter Cloud) — `supabase_migration`
```sql
-- Cargo: indica si afecta inventario. default true preserva el comportamiento actual (muestra opciones).
alter table job_positions add column if not exists affects_inventory boolean default true;

-- Bitácora: el título deja de ser obligatorio (la novedad se identifica por descripción).
alter table logbook_entries alter column title drop not null;
```
- No destructivo: columna nueva nullable-con-default; aflojar NOT NULL permite nulos sin tocar datos existentes.
- Los tipos TS se regeneran solos (`job_positions.affects_inventory`, `logbook_entries.title` → `string | null`).
- `JobPosition` y `LogbookEntry` son `Tables<...>` en `src/lib/types.ts`, no se editan a mano.

## 2. Panel de cargos — `src/components/master-data/job-positions-panel.tsx`
- Estado `affectsInventory` (default `true`). `openCreate`→`true`, `openEdit`→`position.affects_inventory`.
- Form: check **"No afecta inventario"** (marcado ⇒ `affects_inventory=false`). Guardar `affects_inventory` en el payload (insert/update).
- Tabla: nueva columna **"Inventario"** (Sí/No badge) — opcional pero coherente.

## 3. Página Bitácora — `src/pages/Logbook.tsx`
- Ya obtiene `currentJobPositionId` vía RPC. Tras resolverlo, consultar `job_positions.select("affects_inventory").eq("id", id).maybeSingle()` y guardar `currentAffectsInventory` (default `true` si no hay cargo).
- Pasar al formulario: `inventorySubtractionAllowed={currentAffectsInventory !== false}`.
- **Tabla de consulta agrupada por tipo**: en vez de lista plana, agrupar `filtered` por `logbook_type_id`, renderizar fila-cabecera de grupo (nombre del tipo + conteo) y debajo sus entradas (orden: grupo por nombre, entradas por `reported_at` desc).
- Columna **"Novedad" → "Descripción"**: mostrar `entry.description` con `line-clamp-2` (resumen); fallback a `entry.title` para registros antiguos.
- Search: `entry.title` sale del haystack (queda descripción + cliente).
- Detail dialog y confirmación de borrado: usar etiqueta `entry.description || entry.title || "Novedad"` en lugar de `entry.title`.

## 4. Formulario de bitácora — `src/components/logbook/logbook-entry-form-dialog.tsx`
- Nueva prop `inventorySubtractionAllowed: boolean`.
- **Quitar** el input "Título de la novedad" y su validación; quitar `title` del payload (la BD lo permite nulo).
- **Descripción requerida** (min 3) — pasa a ser el identificador de la novedad.
- El bloque "Tipo de inventario asociado" se muestra solo si `inventorySubtractionAllowed && filteredItemTypes.length > 0`.

## 5. Diálogos resolver/validar
- `resolve-logbook-dialog.tsx` y `validate-logbook-dialog.tsx`: `<DialogDescription>{entry.title}</DialogDescription>` → `{entry.description || entry.title || "Novedad"}`.

## 6. PDF de bitácora — `src/lib/pdf.ts` (`drawLogbookEntryBlock`, ~línea 3215)
- `addSectionTitle(doc, \`#${index} · ${entry.title}\`)` → usar `entry.description || entry.title || "Novedad"` (truncado a ~60 chars).

## 7. Backend function `send-logbook-report-email`
- `LogbookPendingRow.title` → `string | null`; el HTML `#${idx+1}. ${e.title}` → `${e.title || (e.description?.slice(0,80)) || "Novedad"}`. **Redeploy** de la función.

## 8. Prefacturación — `src/pages/ProformaBilling.tsx`
- Donde mapea `title: e.title` (~128) y muestra `l.title` (~215, 418, 461): usar `e.title || e.description || "Novedad"`.

---

## Verificación
- `pnpm exec tsc --noEmit` y `pnpm run build`.
- Aplicar migración; redeploy `send-logbook-report-email`.
- Confirmar con `supabase_get_table_schema` que `job_positions.affects_inventory` existe y `logbook_entries.title` quedó nullable.

## Notas / fuera de alcance
- El diálogo **Resolver** mantiene su sección de materiales (el usuario pidió ocultar opciones al **crear** la bitácora, no al resolver).
- No se elimina la columna `title` (se vuelve nullable) para preservar datos históricos; las vistas usan fallback a descripción.
