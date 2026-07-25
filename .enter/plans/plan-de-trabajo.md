# Campos adicionales en tablas maestras de seguridad social (EPS, ARL, Pensión, Cesantías, Bienestar)

## Contexto
Las 5 tablas maestras (`eps_providers`, `arl_providers`, `pension_funds`, `severance_funds`, `wellness_funds`) hoy solo tienen `name`, `code`, `status` y se gestionan con el componente genérico `MasterCatalogPanel` (reutilizado también por ~10 catálogos simples no relacionados: departamentos, ciudades, tipos de servicio, etc.). Como los campos pedidos (teléfono, asesor, dirección, correo, página de gestión, usuario/clave de acceso, observaciones) son específicos de estas 5 entidades y no aplican a los demás catálogos, se creará un **componente nuevo y dedicado** en vez de sobrecargar `MasterCatalogPanel`.

## Modelo de datos (migración)
Agregar a las 5 tablas las mismas columnas nuevas:
```sql
alter table public.eps_providers
  add column phone text,
  add column advisor_name text,
  add column address text,
  add column email text,
  add column management_url text,
  add column access_username text,
  add column access_password text,
  add column notes text;
-- (idéntico para arl_providers, pension_funds, severance_funds, wellness_funds)
```
- No se requieren cambios de RLS: las políticas actuales (`..._select_company` / `..._write_admin_rrhh`) ya cubren todas las columnas de la fila.
- Se actualizará el archivo generado `src/integrations/supabase/types.ts` (Row/Insert/Update) para las 5 tablas con las nuevas columnas.

## Frontend

### Nuevo componente: `src/components/master-data/social-security-provider-panel.tsx`
Reemplaza a `MasterCatalogPanel` solo para estas 5 tablas (mismo patrón visual y de permisos, extendido):
- **Tabla de listado**: Nombre, Asesor, Teléfono, Correo, Estado, acciones (editar/eliminar) — columnas compactas; el resto de campos se ven/editan en el diálogo.
- **Formulario (crear/editar)**: Nombre, Código (opcional, igual que hoy), Teléfono, Nombre del asesor, Dirección, Correo electrónico, Página de gestión (URL), Usuario de acceso, Clave de acceso (input tipo password con botón mostrar/ocultar usando íconos `Eye`/`EyeOff` de lucide-react), Observaciones (textarea), Estado (checkbox activo, igual que hoy).
- Reutiliza el mismo patrón de permisos: `CAN_MANAGE_MASTER_DATA` (admin, coordinador_rrhh) para gestionar, `CAN_DELETE_RECORDS` (admin) para eliminar.
- Reutiliza `ImportExcelDialog` igual que `MasterCatalogPanel` (plantilla ampliada con las columnas nuevas, todas opcionales excepto nombre).
- Mantiene el `AlertDialog` de confirmación de borrado, igual patrón.

### `src/pages/MasterData.tsx`
Reemplazar las 5 instancias de `<MasterCatalogPanel table="eps_providers" .../>` (y las otras 4) por `<SocialSecurityProviderPanel table="eps_providers" .../>` con los mismos `title`/`description` actuales.

### `src/lib/types.ts`
No requiere nuevos tipos: `EpsProvider`, `ArlProvider`, etc. ya son `Tables<"...">`, así que las nuevas columnas quedan tipadas automáticamente al actualizar `types.ts`.

## Archivos a crear
- `supabase/migrations/migration_<timestamp>` (columnas nuevas en las 5 tablas).
- `src/components/master-data/social-security-provider-panel.tsx`

## Archivos a editar
- `src/integrations/supabase/types.ts` (Row/Insert/Update de las 5 tablas).
- `src/pages/MasterData.tsx` (usar el nuevo componente en las 5 pestañas).

## Fuera de alcance
- No se agrega cifrado adicional para `access_password` más allá de la protección estándar de RLS por compañía (ya que no hay precedente de almacenamiento cifrado de credenciales en el proyecto); el campo se muestra oculto por defecto en el formulario mediante toggle de visibilidad.
- No se modifica el formulario de empleados ni la vinculación `eps_id`/`arl_id`/etc.

## Implementation checklist
- [passed] Migración: agregar `phone, advisor_name, address, email, management_url, access_username, access_password, notes` a `eps_providers`, `arl_providers`, `pension_funds`, `severance_funds`, `wellness_funds`.
- [passed] Actualizar `src/integrations/supabase/types.ts` con las columnas nuevas en las 5 tablas (Row/Insert/Update).
- [passed] Crear `social-security-provider-panel.tsx`: tabla compacta + formulario completo con toggle mostrar/ocultar clave.
- [passed] Actualizar `MasterData.tsx`: reemplazar `MasterCatalogPanel` por `SocialSecurityProviderPanel` en las pestañas EPS, ARL, Pensión, Cesantías, Bienestar.
- [passed] Plantilla de importación Excel ampliada con las columnas nuevas (todas opcionales salvo nombre).

## Verification checklist
- [manual-required] Crear un registro EPS con todos los campos nuevos diligenciados → se guarda y se refleja en la tabla/listado.
- [manual-required] El campo "Clave de acceso" se muestra oculto por defecto y el botón de mostrar/ocultar funciona.
- [manual-required] Un usuario con rol distinto a admin/coordinador_rrhh no ve botones de crear/editar/eliminar (permisos sin cambios).
- [manual-required] Repetir la verificación para ARL, Fondo de pensión, Fondo de cesantías y Fondo de bienestar.
- [passed] Build/lint del proyecto sin errores tras los cambios.
