# Descontar inventario al firmar dotación por enlace público

## Context

Cuando un empleado firma un recibido de dotación por enlace público (`PublicUniformDeliverySign.tsx`), el sistema actualiza el estado de la entrega pero **no descuenta el inventario**. La firma interna (`SignDeliveryDialog.tsx`) sí descuenta stock vía `adjust_inventory_stock` RPC, pero la firma pública no lo hace porque:
1. La página pública usa el anon key — la función `adjust_inventory_stock` requiere autenticación (`auth.uid() is null` check).
2. No existe una función de backend (edge function) para la firma pública de dotación.

**Objetivo:** Al firmar el empleado por enlace, si la entrega tiene un ítem de inventario asignado (`inventory_item_id` + `quantity`), el sistema debe restar esa cantidad del stock.

## Datos verificados

| Tabla | Campos clave |
|---|---|
| `uniform_deliveries` | `id`, `public_token`, `inventory_item_id` (uuid nullable), `quantity` (int default 1), `status`, `signature_data`, `signed_at`, `signed_by_name`, `photo_url`, `link_disabled`, `items_description` |
| `inventory_items` | `id`, `stock_quantity` (int), `name`, `status` |
| `adjust_inventory_stock` RPC | `SECURITY DEFINER`, requiere `auth.uid()` no nulo + rol staff — **no se puede llamar desde una página pública** |

## Archivos a crear/modificar

### 1. Crear: `supabase/functions/sign-uniform-delivery/index.ts`

Función de backend (mismo patrón que `sign-public-quote`). Usa service role key para bypass de RLS.

**Recibe:** `{ token, signature_data, signed_by_name, photo_base64 }`

**Lógica:**
1. `createClient(url, serviceRoleKey)` — admin client
2. Busca la entrega por `public_token` → selecciona `id, status, link_disabled, inventory_item_id, quantity`
3. Si no existe → 404 "No se encontró el recibido"
4. Si `link_disabled` o `signed_at` → 400 "Este enlace ya fue utilizado"
5. Sube la foto a storage `uniform-deliveries` si `photo_base64` viene
6. Actualiza `uniform_deliveries` con `status=entregada`, `signature_data`, `signed_by_name`, `signed_at`, `photo_url`, `link_disabled=true`
7. Si `inventory_item_id` no es null:
   - Lee el stock actual del ítem
   - Resta `quantity` (con `greatest(0, ...)` para evitar negativos)
   - Actualiza `inventory_items.stock_quantity`
8. Retorna `{ success: true }`

### 2. Modificar: `supabase/config.toml`

```toml
[functions.sign-uniform-delivery]
verify_jwt = false
```

### 3. Modificar: `src/pages/PublicUniformDeliverySign.tsx`

Cambiar `handleSubmit` de actualización directa a `supabase.functions.invoke("sign-uniform-delivery", ...)`:

```typescript
// Antes: supabase.from("uniform_deliveries").update({...}).eq("public_token", token)
// Ahora:
const { data: res, error: fnError } = await supabase.functions.invoke("sign-uniform-delivery", {
  body: { token, signature_data: sigBase64, signed_by_name: signedByName.trim(), photo_base64: photoB64 },
});
```

Manejo de errores igual que otros flujos públicos (ver `PublicQuoteSign.tsx`).

### 4. Modificar: `src/pages/UniformDeliveries.tsx`

Agregar diálogo para que el admin **asigne el ítem de inventario** a la entrega antes de enviar el enlace:

- Nuevo estado `assignTarget: UniformDelivery | null`
- Nuevo botón "Asignar ítem" en cada fila pendiente (junto a "Firmar" y "Enlace")
- Diálogo con: Select de tipo → Select de talla → Select de ítem (con stock visible) → Input de cantidad
- Al guardar: `supabase.from("uniform_deliveries").update({ inventory_item_id, quantity, items_description }).eq("id", delivery.id)`
- Mostrar badge con el nombre del ítem asignado en la tabla

## Verification checklist

- [ ] El admin puede asignar un ítem de inventario a una entrega pendiente (select tipo → talla → ítem + cantidad)
- [ ] Al asignar el ítem, se actualiza `inventory_item_id` + `quantity` en `uniform_deliveries`
- [ ] El badge del ítem asignado aparece en la tabla de entregas
- [ ] Al generar enlace y que el empleado firme por la página pública, la entrega cambia a "entregada"
- [ ] El stock del ítem de inventario se reduce en la cantidad asignada
- [ ] Si la entrega no tiene ítem asignado, la firma funciona sin error y no descuenta inventario
- [ ] Si el enlace ya fue firmado, la función devuelve error "ya utilizado"
- [ ] `pnpm run build` compila sin errores
