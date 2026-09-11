# Plan: Cargar RUT con IA para crear clientes automáticamente

## Context

El usuario quiere un botón "Cargar RUT" en el módulo Negocios > Clientes que permita subir un documento RUT (Registro Único Tributario colombiano), lo lea con IA, extraiga los datos (NIT, razón social, dirección, teléfono, etc.) y precargue el formulario de nuevo cliente.

## Arquitectura

1. **AI Capability**: necesaria para que un modelo con visión lea el documento
2. **Backend function** `extract-rut-data`: recibe la URL pública del documento, usa un modelo vision-capable para extraer los datos del RUT, devuelve JSON estructurado
3. **Frontend**: botón "Cargar RUT" en la página de Clientes que sube el archivo a Storage, llama la función, y abre el formulario precargado

## Implementación

### 1. Habilitar AI Capability
Llamar `enable_ai_capability` si no está habilitado.

### 2. Backend function: `supabase/functions/extract-rut-data/index.ts`
- Lee la URL del documento del body
- Llama a la API de IA (modelo con visión) con un prompt que extrae:
  - `nit`, `name` (razón social), `address`, `phone`, `email`
  - `legal_rep_name`, `legal_rep_phone`
  - `business_type` (descripción del código CIIU si aparece)
- Devuelve JSON con los campos extraídos
- Cargar el skill `enter_llm_integration` para el workflow correcto de selección de modelo

### 3. Frontend: página de Clientes
**`src/pages/Clients.tsx`**:
- Añadir estado: `rutLoading`, `rutData`
- Añadir botón "Cargar RUT" junto a "Nuevo cliente"
- Handler: subir archivo a Storage → llamar función `extract-rut-data` → abrir `ClientFormDialog` con datos precargados

**`src/components/clients/client-form-dialog.tsx`**:
- Añadir prop `prefillData?: Partial<Client>` que precarga el formulario cuando se está creando (no editando)
- En el `useEffect` de carga, si no hay `client` y hay `prefillData`, usar esos valores como defaults del form

### 4. Upload a Storage
Usar el patrón existente del proyecto para subir a Enter Cloud Storage y obtener una URL pública.

## Files to modify

1. `supabase/functions/extract-rut-data/index.ts` — nuevo backend function
2. `src/pages/Clients.tsx` — añadir botón "Cargar RUT" y handler
3. `src/components/clients/client-form-dialog.tsx` — aceptar `prefillData` prop

## Implementation checklist

- [ ] Habilitar AI Capability (enable_ai_capability)
- [ ] Cargar skill `enter_llm_integration` y seguir el workflow de modelo
- [ ] Crear `supabase/functions/extract-rut-data/index.ts` con la función que lee el RUT
- [ ] Desplegar la función con `supabase_deploy_edge_function`
- [ ] `client-form-dialog.tsx`: añadir prop `prefillData` y precargar formulario
- [ ] `Clients.tsx`: añadir botón "Cargar RUT" con handler de upload + llamada a función
- [ ] `pnpm run build` pasa sin errores
- [ ] `pnpm run lint` sin errores nuevos

## Verification checklist

- [ ] Botón "Cargar RUT" visible en la página de Clientes
- [ ] Al subir un RUT (PDF o imagen), el sistema procesa el documento
- [ ] El formulario de nuevo cliente se abre con los datos extraídos precargados
- [ ] Los campos extraídos incluyen: NIT, razón social, dirección, teléfono, email, representante legal
- [ ] El usuario puede revisar y corregir los datos antes de guardar
