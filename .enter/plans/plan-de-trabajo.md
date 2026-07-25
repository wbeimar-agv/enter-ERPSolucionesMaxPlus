# Foto de perfil para Empleados y Clientes

## Contexto
Se pide agregar una foto al registro de cada empleado (capturable desde cámara de celular/tablet/computador o cargada como imagen), visible en la hoja de vida del empleado, y la misma capacidad para clientes. El patrón de captura de foto (`input type="file" accept="image/*" capture="environment"` + preview + subida a Storage) ya existe repetido en 4 diálogos (`sign-delivery-dialog.tsx`, `sign-contract-dialog.tsx`, `memo-commitment-dialog.tsx`, `PublicQuoteSign.tsx`). En vez de duplicarlo una quinta y sexta vez, se extrae a un componente compartido reutilizable.

**Decisiones de alcance:**
- No existe página "ClientRecord" (hoja de vida de cliente); el cliente se gestiona en `Clients.tsx` mediante tarjetas colapsables. La foto de cliente se mostrará ahí (reemplazando el ícono genérico `Building2`) y en el formulario de edición — no se crea una página nueva para esto (fuera de alcance, evita scope creep).
- La foto del empleado se agrega tanto en la vista on-screen (`EmployeeRecord.tsx`) como en el PDF de "Hoja de Vida del Empleado" (`generateEmployeeFullRecordPdf`), ya que ese documento es literalmente la hoja de vida impresa.
- Un solo bucket de Storage compartido `profile-photos` (con subcarpetas `employees/` y `clients/`) en vez de dos buckets, siguiendo el patrón público ya usado (lectura pública, escritura solo autenticados, igual que `company-assets`).

## Backend (migración)
```sql
alter table public.employees add column photo_url text;
alter table public.clients add column photo_url text;

insert into storage.buckets (id, name, public) values ('profile-photos', 'profile-photos', true) on conflict (id) do nothing;
create policy "profile_photos_read" on storage.objects for select using (bucket_id = 'profile-photos');
create policy "profile_photos_insert" on storage.objects for insert with check (bucket_id = 'profile-photos' and auth.uid() is not null);
create policy "profile_photos_update" on storage.objects for update using (bucket_id = 'profile-photos' and auth.uid() is not null);
```
Se ejecuta con la herramienta de migración (regenera `src/integrations/supabase/types.ts` automáticamente, igual que en cambios previos).

## Frontend

### 1. Nuevo componente compartido `src/components/shared/photo-upload-field.tsx`
Extrae el patrón repetido (preview + botón "Tomar o subir foto" + quitar) a un componente controlado:
- Props: `label`, `value: string | null` (URL actual), `onFileSelected: (file: File | null) => void`, tamaño de preview opcional.
- Reutiliza exactamente el mismo markup/clases ya usadas en `sign-delivery-dialog.tsx` (`capture="environment"`, ícono `Camera`, botón `X` para quitar) para mantener consistencia visual.

### 2. `employee-form-dialog.tsx`
- Usa `PhotoUploadField`. Al guardar: si se seleccionó un archivo nuevo, se sube a `profile-photos/employees/{sanitize(document_id)}-{Date.now()}.{ext}` (mismo patrón de subida-antes-de-insertar usado en `activities-panel.tsx`), se obtiene la URL pública y se incluye `photo_url` en el payload de insert/update.
- Muestra la foto actual (`employee.photo_url`) al editar.

### 3. `client-form-dialog.tsx`
- Mismo componente `PhotoUploadField`, subiendo a `profile-photos/clients/{sanitize(name)}-{Date.now()}.{ext}`, `photo_url` incluido en el payload.

### 4. Visualización
- **`EmployeeRecord.tsx`**: `Avatar` (shadcn, ya usado en `app-layout.tsx`) a la izquierda del nombre en el `CardHeader`, `AvatarImage` con `employee.photo_url`, `AvatarFallback` con iniciales (mismo patrón que el avatar del usuario actual en el layout).
- **`Employees.tsx`** (listado): nueva columna angosta con `Avatar` antes de "Nombre".
- **`Clients.tsx`** (listado): reemplazar el bloque de ícono `Building2` por `Avatar` con `client.photo_url`, fallback al ícono actual.
- **`client-form-dialog.tsx`** / **`employee-form-dialog.tsx`**: preview inline ya cubierto por `PhotoUploadField`.

### 5. PDF — `generateEmployeeFullRecordPdf` en `src/lib/pdf.ts`
- Si `employee.photo_url` existe, cargar con `loadImageAsDataUrl` (ya existente) y dibujar una foto pequeña con borde junto a los datos del empleado, en la sección de datos generales (mismo patrón visual que la foto de asistentes en `generateMemoCommitmentPdf`).

## Archivos a crear
- `src/components/shared/photo-upload-field.tsx`

## Archivos a editar
- Migración nueva (columnas `photo_url` + bucket `profile-photos`).
- `src/components/employees/employee-form-dialog.tsx`
- `src/components/clients/client-form-dialog.tsx`
- `src/pages/EmployeeRecord.tsx`
- `src/pages/Employees.tsx`
- `src/pages/Clients.tsx`
- `src/lib/pdf.ts` (`generateEmployeeFullRecordPdf`)

## Fuera de alcance
- No se crea una página "ClientRecord" nueva.
- No se agrega la foto del cliente a ningún PDF (no existe un documento "hoja de vida" para clientes; los PDF de clientes son cotizaciones/contratos con logo de empresa, no de la persona/cliente).

## Implementation checklist
- [passed] Migración: `employees.photo_url`, `clients.photo_url`, bucket `profile-photos` con políticas de lectura pública / escritura autenticada.
- [passed] `photo-upload-field.tsx`: componente compartido de captura/preview/quitar foto.
- [passed] `employee-form-dialog.tsx`: campo de foto, subida antes de guardar, `photo_url` en el payload.
- [passed] `client-form-dialog.tsx`: campo de foto, subida antes de guardar, `photo_url` en el payload.
- [passed] `EmployeeRecord.tsx`: `Avatar` con foto/iniciales junto al nombre en el header.
- [passed] `Employees.tsx`: columna de avatar en el listado.
- [passed] `Clients.tsx`: avatar con foto reemplazando el ícono genérico en el listado.
- [passed] `pdf.ts`: `generateEmployeeFullRecordPdf` dibuja la foto del empleado si existe.

## Verification checklist
- [manual-required] Crear/editar un empleado subiendo una foto desde archivo → se guarda y aparece en `EmployeeRecord.tsx`, en el listado de `Employees.tsx` y en el PDF de hoja de vida.
- [manual-required] En un dispositivo móvil, confirmar que el input abre la cámara directamente (atributo `capture`).
- [manual-required] Crear/editar un cliente subiendo una foto → aparece en el listado de `Clients.tsx` y en el formulario de edición.
- [manual-required] Un empleado/cliente sin foto sigue mostrando el fallback (iniciales o ícono) sin errores.
- [manual-required] Quitar una foto ya cargada (botón X) y guardar → `photo_url` queda en null y se muestra el fallback.
- [manual-required] Build/lint del proyecto sin errores tras los cambios.
