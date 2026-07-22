# Plan: Enlace de firma de un solo uso (se reactiva solo si cambia el contenido) + Firma de la empresa automática + Foto también al firmar el contrato

## Contexto
Tres ajustes al flujo de Cotizaciones/Contratos ya construido:
1. Hoy el enlace público de firma de la cotización sigue "abierto" incluso después de que el cliente ya firmó. Debe desactivarse tras la firma, y solo reactivarse automáticamente si la cotización se edita y su contenido realmente cambia (no por cualquier edición).
2. Al firmar el contrato (`SignContractDialog`), el nombre y la firma del representante legal deben traerse automáticamente desde "Mi empresa" (`company_profile`), sin tener que pulsar el botón manual como hoy.
3. Al firmar tanto la cotización (enlace público) como el contrato (`SignContractDialog`), debe poder activarse la cámara o cargar una imagen para tomar la foto del cliente — la cotización pública ya lo tiene; falta agregarlo al lado "contraparte" del diálogo de firma de contrato.

## 1. Base de datos
```sql
alter table public.quotes add column link_disabled boolean not null default false;
alter table public.client_contracts add column counterpart_photo_url text;
alter table public.employee_contracts add column counterpart_photo_url text;

insert into storage.buckets (id, name, public) values ('contract-evidence', 'contract-evidence', true) on conflict (id) do nothing;
create policy "contract_evidence_read" on storage.objects for select using (bucket_id = 'contract-evidence');
create policy "contract_evidence_insert" on storage.objects for insert with check (bucket_id = 'contract-evidence');
```

## 2. Edge Functions
- **`sign-public-quote`**: al guardar la firma exitosa, además de `status='aprobada'`/`approved_at`, setea `link_disabled = true`.
- **`get-public-quote`**: si `quote.link_disabled` es `true`, devuelve un error controlado ("Esta cotización ya fue firmada. Solicita un nuevo enlace a la empresa si necesitas actualizarla.") en vez de los datos, bloqueando reingresos al enlace ya usado.

## 3. Frontend — `src/components/clients/quote-form-dialog.tsx`
- Al guardar una edición (`isEdit`), compara el contenido "firmable" actual contra el que se cargó al abrir el diálogo: líneas de servicio (tipo, cantidad, horario, días), valores agregados seleccionados, `billing_terms`, `custom_clause_text`, `notes`, `valid_until`.
- Si `quote.link_disabled` era `true` (ya se había firmado) **y** el contenido cambió: el payload de actualización agrega `link_disabled: false`, `status: 'enviada'`, `approved_at: null`, `client_signature_data: null`, `client_signed_by_name: null`, `client_signed_at: null`, `client_photo_url: null` — esto reactiva el enlace y limpia la firma anterior (que ya no corresponde a los nuevos términos), obligando al cliente a firmar de nuevo.
- Si no cambió nada relevante, no se tocan esos campos (el enlace sigue igual que estaba).

## 4. Frontend — `src/components/clients/sign-contract-dialog.tsx`
- Al abrir el diálogo (o cuando carga `companyProfile`), se autocompletan `repName`/`repSignature` desde `company_profile.legal_rep_name`/`legal_rep_signature_url` automáticamente (sin requerir clic); se conserva el botón "Usar firma registrada" solo como acción de refrescar/restaurar si el usuario la había limpiado.
- Se agrega al bloque "Firma de {contraparte}" un campo de foto (mismo patrón que `sign-delivery-dialog.tsx`: `input type="file" accept="image/*" capture="environment"`, previsualización, botón para quitarla).
- Al guardar (`handleSubmit`), si hay foto y hay firma de la contraparte, se sube a Supabase Storage (bucket `contract-evidence`, ruta `${contractId}-${Date.now()}.${ext}`) y se agrega `counterpart_photo_url` al payload junto con las demás columnas de la contraparte.

## 5. Frontend — otros ajustes menores
- `QuoteDetail.tsx`: el botón "Copiar enlace de firma" muestra una nota/badge distinta si `quote.link_disabled` (ej. "Ya firmado — edita la cotización para reactivar el enlace"), y si existe `contract.counterpart_photo_url` se muestra la foto del cliente junto a las firmas del contrato.

## Archivos a modificar
- Migración SQL: `quotes.link_disabled`, `client_contracts.counterpart_photo_url`, `employee_contracts.counterpart_photo_url`, bucket `contract-evidence`.
- `supabase/functions/sign-public-quote/index.ts`, `supabase/functions/get-public-quote/index.ts`.
- `src/components/clients/quote-form-dialog.tsx` (detección de cambio + reactivación del enlace).
- `src/components/clients/sign-contract-dialog.tsx` (firma automática de empresa + foto de la contraparte).
- `src/pages/QuoteDetail.tsx` (indicador de enlace desactivado + mostrar foto del contrato).

## Verificación
- Cliente firma la cotización por el enlace público → el enlace deja de funcionar (mensaje de "ya fue firmada") si se vuelve a abrir.
- Se edita la cotización sin cambiar nada relevante (ej. solo se corrige un typo en notas idéntico) → el enlace sigue desactivado.
- Se edita la cotización agregando/quitando un servicio o cambiando cantidades → el enlace se reactiva y la firma anterior desaparece; el cliente puede volver a firmar la versión nueva.
- Al abrir "Firmar contrato", el nombre y la firma del representante legal ya aparecen precargados desde Mi empresa sin necesidad de clic.
- Al firmar como contraparte (cliente) en el contrato, aparece la opción de tomar/cargar foto, se guarda y se puede ver después en el detalle del contrato/cotización.
