# Código de autorización para registrar nueva empresa + favicon de publicación

## Contexto
1. Hoy cualquiera puede crear una empresa nueva desde la pestaña "Registrar mi empresa" en `/login` (`src/pages/Login.tsx`), llamando directamente a `supabase.auth.signUp(...)`. El trigger `handle_new_user()` (migración `migration_20260721_010252000`) detecta que no viene `role` en los metadatos y automáticamente crea una fila en `companies` + un perfil `admin` para el usuario. No hay ninguna validación de por medio.
2. Se pide agregar un código de autorización (dado por el administrador/propietario del sistema) que se debe ingresar para poder completar ese registro.
3. Se pide ocultar la marca "Build With </> Enter" del sitio publicado — esto es un toggle de la plataforma (Settings del proyecto → "Watermark"), no código editable en el repo; no requiere cambios de código, solo se le indica al usuario dónde desactivarlo (requiere plan pago Basic+).
4. Se pide colocar el logo del propietario del proyecto (adjuntado: `Logo2.jpeg`, un logo tipo "HTC" en bloques) como favicon del sitio publicado. Esto es un favicon de plataforma/branding a nivel de `index.html`, distinto al logo por-empresa-cliente (`company_profile.logo_url`, usado en PDFs).

## Diseño de la validación por código

Como el endpoint público `supabase.auth.signUp` no puede validar un secreto de servidor (el anon key es público), la única forma de garantizar el control es:

1. **Deshabilitar el registro público directo** con `supabase_configure_auth({ disable_signup: true })`. Esto bloquea el endpoint `/auth/v1/signup` para cualquier llamada directa, pero **no afecta** `admin.auth.admin.createUser(...)` (usa `service_role`, como ya hace `create-employee-user` y `manage-user`), así que la creación de usuarios "empleado" (que ya usa una función backend) sigue funcionando igual.
2. **Nueva función backend `signup-company`** que:
   - Recibe `{ company_name, full_name, email, password, code }`.
   - Compara `code` contra el secreto `COMPANY_SIGNUP_CODE` (guardado con `supabase_add_secret`, el administrador define su valor una sola vez).
   - Si no coincide → responde 403 "Código de autorización inválido".
   - Si coincide → llama `admin.auth.admin.createUser({ email, password, email_confirm: true, user_metadata: { full_name, company_name } })` (sin `role`, igual que el flujo actual), lo que dispara `handle_new_user()` y crea la empresa + el perfil admin automáticamente, tal como sucede hoy.
   - Devuelve `{ success: true }`.
3. **Frontend (`src/pages/Login.tsx`)**: en la pestaña "Registrar mi empresa" se agrega el campo **"Código de autorización"** (requerido). `handleSignup` deja de llamar `supabase.auth.signUp` directamente y en su lugar invoca `supabase.functions.invoke("signup-company", { body: {...} })`; si es exitoso, hace `signIn(email, password)` (ya expuesto por `useAuth`) y navega a `/`.

Este enfoque reutiliza el mismo mecanismo de auditoría/roles ya usado por `create-employee-user` y `manage-user` (mismo patrón de función backend con `service_role`), sin tocar el trigger `handle_new_user()` existente.

## Favicon del sitio publicado

- Descargar la imagen adjunta (`Logo2.jpeg`) a `public/favicon-logo.jpeg` dentro del repo (para no depender de un dominio externo de adjuntos a futuro).
- Editar `index.html`: reemplazar `<link href="/favicon.ico" rel="icon shortcut">` por `<link rel="icon" type="image/jpeg" href="/favicon-logo.jpeg">` (y opcionalmente `<link rel="apple-touch-icon" href="/favicon-logo.jpeg">`).

## Marca "Build With Enter"

No es editable desde el código del proyecto — se controla desde **Settings del proyecto → pestaña "Project" → toggle "Watermark"** (requiere plan Basic o superior; los usuarios Free no pueden desactivarlo). Se le indicará esto al usuario en la respuesta final; no se incluye como tarea de código.

## Archivos a crear / editar
- **Crear**: `supabase/functions/signup-company/index.ts` (función backend, patrón igual a `create-employee-user/index.ts`).
- **Editar**: `src/pages/Login.tsx` — agregar campo "Código de autorización" y cambiar `handleSignup` para usar la función backend + `signIn`.
- **Editar**: `index.html` — favicon.
- **Crear**: `public/favicon-logo.jpeg` (descarga del logo adjunto).
- **Acción de plataforma**: `supabase_add_secret` para `COMPANY_SIGNUP_CODE`; `supabase_configure_auth({ disable_signup: true })`.

## Implementation checklist
- [passed] Guardar secreto `COMPANY_SIGNUP_CODE` vía `supabase_add_secret` (el usuario ingresa el código que quiere exigir).
- [passed] Deshabilitar registro público directo con `supabase_configure_auth({ disable_signup: true })`.
- [passed] Crear función backend `supabase/functions/signup-company/index.ts`: valida `code` contra `Deno.env.get("COMPANY_SIGNUP_CODE")`, y si es válido crea el usuario con `admin.auth.admin.createUser` sin `role` en los metadatos (mismo shape que usa hoy `supabase.auth.signUp`), devolviendo error 403 claro si el código no coincide o si falta.
- [passed] Actualizar `src/pages/Login.tsx`: agregar input "Código de autorización" (requerido) al formulario de registro; `handleSignup` invoca `supabase.functions.invoke("signup-company", {...})`, maneja errores (código inválido, email duplicado, etc.), y en éxito llama `signIn(email, password)` de `useAuth` + navega a `/`.
- [blocked] Descargar el logo adjunto a `public/favicon-logo.jpeg`.
- [passed] Editar `index.html` para usar `public/favicon-logo.jpeg` como `<link rel="icon">` (y `apple-touch-icon`).

## Verification checklist
- [manual-required] Intentar registrar una empresa sin código o con código incorrecto → debe rechazarse con mensaje claro, sin crear empresa ni usuario.
- [manual-required] Registrar una empresa con el código correcto → se crea la empresa, el perfil queda con rol `admin`, y el usuario inicia sesión automáticamente.
- [manual-required] Confirmar que la creación de usuarios "empleado" desde `create-employee-user` sigue funcionando (no afectada por `disable_signup`).
- [blocked] Confirmar visualmente (pestaña del navegador / `website_screenshot`) que el favicon del proyecto muestra el logo HTC adjuntado.
- [passed] Indicar al usuario en la respuesta final cómo desactivar la marca de agua "Build With Enter" desde Settings → Project → Watermark (plan Basic+).
