# Formato de compromiso del empleado (módulo Memorandos)

## Contexto
Después de emitir un memorando/llamado de atención, se necesita generar un **acta de compromiso** donde el empleado se compromete por escrito a cumplir unos puntos numerados, reconociendo el incumplimiento normativo. Se firma en una sola reunión: empleado, empleador (quien hace el llamado) y testigo opcional (con foto de los asistentes). El documento debe integrarse a la hoja de vida del empleado (`EmployeeRecord.tsx`) y ser imprimible en PDF igual que el resto de documentos.

## Modelo de datos (nueva migración)

### Tabla `memo_commitments` (1:1 con `memos`)
```sql
create table public.memo_commitments (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null default public.get_current_company_id(auth.uid()) references public.companies(id) on delete cascade,
  memo_id uuid not null unique references public.memos(id) on delete cascade,
  employee_id uuid not null references public.employees(id) on delete cascade,
  commitments_text text not null,              -- lista numerada de compromisos (texto plano, se numera en UI/PDF)
  legal_clause text not null,                  -- leyenda legal (editable, precargada con la propuesta en términos de ley colombiana)
  issuer_job_position_id uuid references public.job_positions(id) on delete set null, -- cargo de quien hace el llamado de atención
  issuer_name text not null,                   -- nombre de quien hace el llamado (empleador/representante)
  attendees_photo_url text,                    -- foto de los asistentes a la reunión
  employee_signature_data text,
  employee_signed_at timestamptz,
  employer_signature_data text,
  employer_signed_at timestamptz,
  witness_name text,                           -- testigo opcional
  witness_signature_data text,
  witness_signed_at timestamptz,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now()
);
```
- `unique (memo_id)`: un solo compromiso por memorando (confirmado con el usuario).
- RLS: mismo patrón que `memos` — `select`: staff o el propio empleado (`is_staff() or employee_id = get_current_employee_id()`); `insert`: `admin`/`coordinador_rrhh`/`supervisor` (igual que `CAN_MANAGE_MEMOS`); `update`: mismos roles (permite reabrir para corregir firma si se equivocan antes de imprimir); `delete`: solo `admin`.
- Trigger `trg_audit_log` (igual patrón que `memos`).
- Bucket de storage nuevo `memo-commitment-evidence` (público, igual patrón que `contract-evidence`/`uniform-deliveries`) para la foto de asistentes.

### Tipos (`src/lib/types.ts`)
- `MemoCommitment = Tables<"memo_commitments">`.
- Reutilizar `CAN_MANAGE_MEMOS` para permisos de creación/edición (mismos roles que gestionan memorandos: admin, coordinador_rrhh, supervisor).

## Frontend

### 1. `src/components/memos/memo-commitment-dialog.tsx` (nuevo)
Diálogo único (confirmado: todo en un solo paso) que:
- Si no existe `memo_commitments` para el memo → modo creación.
- Si ya existe → modo solo lectura/reimpresión (muestra los datos y el botón imprimir; no se permite duplicar).
- **Campos del formulario**:
  - Datos de cabecera de solo lectura: empleado, documento, cargo (ya vinculados al memo).
  - **Cargo que hace el llamado de atención**: `<Select>` de `job_positions` (reutilizando el patrón ya usado en otros formularios) + campo de texto "Nombre de quien hace el llamado" (precargado con `profile.full_name` del usuario actual, editable).
  - **Compromisos**: `<Textarea>` grande donde el usuario escribe un compromiso por línea; se numeran automáticamente en la vista previa y en el PDF (se parte el texto por saltos de línea y se antepone "1.", "2.", etc. — no se pide que el usuario numere manualmente).
  - **Leyenda legal**: `<Textarea>` precargada (editable) con el texto propuesto (ver abajo), en términos de ley colombiana.
  - **Foto de los asistentes**: mismo patrón `capture="environment"` + preview + upload a bucket `memo-commitment-evidence` (igual que `sign-delivery-dialog.tsx`).
  - **Firma del empleado**: `SignaturePad` + nombre (precargado con el nombre del empleado).
  - **Firma del empleador**: `SignaturePad` + nombre (precargado con "Nombre de quien hace el llamado").
  - **Testigo (opcional)**: nombre de texto libre + `SignaturePad` — si el nombre queda vacío, no se exige firma.
- Al guardar: sube la foto (si existe), guarda commitment con las 3 firmas, y llama a `generateMemoCommitmentPdf` para descarga inmediata (igual patrón que otros documentos firmados que se descargan tras firmar).

**Texto legal propuesto (precargado, editable)**:
> "El trabajador declara que ha sido informado y comprende el contenido del presente llamado de atención, y **reconoce haber incumplido la normatividad que rige la prestación del servicio, así como el reglamento interno de trabajo y las políticas de la empresa**. En consecuencia, el trabajador se compromete de manera libre y voluntaria a **cumplir cabalmente los acuerdos y compromisos aquí suscritos a partir de la fecha de firma del presente documento**, entendiendo que su incumplimiento podrá dar lugar a las acciones disciplinarias contempladas en el Código Sustantivo del Trabajo, el Reglamento Interno de Trabajo y demás normas concordantes vigentes en Colombia."

### 2. `src/pages/Memos.tsx`
- Agregar botón "Generar compromiso" (ícono `FileSignature` o similar) en la fila de cada memorando, visible cuando `canManage` (mismo rol que gestiona memorandos) y el memo ya fue creado (no depende del estado de firma del memo en sí, ya que el compromiso es un documento adicional posterior al llamado).
- Si ya existe `memo_commitments` para ese memo, el botón cambia a "Ver / Reimprimir compromiso".
- Se necesita cargar `memo_commitments` junto con `memos` en el `fetchData()` para saber cuáles ya tienen compromiso generado.

### 3. `src/pages/EmployeeRecord.tsx`
- En la pestaña "Memorandos", agregar columna/indicador "Compromiso" (badge "Generado"/"—") y botón de descarga de PDF individual del compromiso si existe.
- Cargar `memo_commitments` filtrados por los memos del empleado en el `load()`.
- Incluir el/los compromiso(s) dentro de `generateEmployeeFullRecordPdf` (hoja de vida completa) como sección adicional dentro de cada memorando que tenga compromiso asociado.

### 4. `src/lib/pdf.ts`
Nueva función `generateMemoCommitmentPdf(commitment, memo, employee, company)`:
- Reutiliza `addHeader`/`addFooter`/`addSectionTitle`/`loadImageAsDataUrl` ya existentes.
- Secciones: datos del empleado y del memorando de referencia; lista numerada de compromisos; leyenda legal (texto en párrafo, con `doc.splitTextToSize`); foto de asistentes (si existe, usando el patrón `drawSignatureAndPhotoRow`/`loadImageAsDataUrl`); bloque de 3 firmas (empleado / empleador / testigo) — se extiende el patrón de `drawContractSignatures` (que dibuja 2 firmas lado a lado) a un layout de 3 columnas más angostas para incluir el testigo cuando exista, u omitir su columna si no hay testigo.

## Archivos a crear
- `supabase/migrations/migration_<timestamp>` (tabla `memo_commitments`, RLS, trigger de auditoría, bucket de storage).
- `src/components/memos/memo-commitment-dialog.tsx`

## Archivos a editar
- `src/lib/types.ts` (tipo `MemoCommitment`, entrada en `AUDIT_TABLE_LABELS`).
- `src/pages/Memos.tsx` (botón "Generar/Ver compromiso" por fila).
- `src/pages/EmployeeRecord.tsx` (indicador de compromiso en la pestaña Memorandos + inclusión en el PDF de hoja de vida completa).
- `src/lib/pdf.ts` (nueva función `generateMemoCommitmentPdf` + helper de firmas a 3 columnas).

## Fuera de alcance
- Envío automático por correo del acta de compromiso (los memorandos ya tienen `send-memo-email`; se puede agregar después si se solicita).
- Permitir múltiples actas de compromiso por memorando (el usuario confirmó una sola).

## Implementation checklist
- [passed] Migración: tabla `memo_commitments` con RLS (select staff-or-self, insert/update `CAN_MANAGE_MEMOS`, delete admin), trigger de auditoría, bucket `memo-commitment-evidence`.
- [passed] `src/lib/types.ts`: tipo `MemoCommitment`, entrada de auditoría `memo_commitments` → módulo Personal.
- [passed] `memo-commitment-dialog.tsx`: formulario con compromisos numerados automáticamente, leyenda legal editable precargada, selector de cargo + nombre de quien hace el llamado, foto de asistentes, y 3 `SignaturePad` (empleado/empleador/testigo opcional).
- [passed] `Memos.tsx`: botón "Generar compromiso" / "Ver compromiso" por fila, cargando `memo_commitments` en el fetch inicial.
- [passed] `EmployeeRecord.tsx`: indicador de compromiso en la pestaña Memorandos + carga de `memo_commitments` + inclusión en `generateEmployeeFullRecordPdf`.
- [passed] `pdf.ts`: función `generateMemoCommitmentPdf` con numeración automática de compromisos, leyenda legal, foto de asistentes y bloque de 3 firmas (testigo condicional).

## Verification checklist
- [manual-required] Generar un compromiso para un memorando sin testigo → se guarda y el PDF omite la columna de testigo sin dejar espacio en blanco roto.
- [manual-required] Generar un compromiso con testigo (nombre + firma) → aparecen las 3 firmas en el PDF.
- [manual-required] Intentar generar un segundo compromiso para el mismo memorando → el botón cambia a "Ver/Reimprimir" y no permite duplicar (constraint `unique(memo_id)`).
- [manual-required] El compromiso aparece en la hoja de vida del empleado (`EmployeeRecord.tsx`) y se puede descargar/imprimir individualmente y dentro del PDF completo.
- [manual-required] Un usuario con rol `empleado` puede ver (no editar) su propio compromiso vía RLS `select staff-or-self`.
- [manual-required] Build/lint del proyecto sin errores tras los cambios.
