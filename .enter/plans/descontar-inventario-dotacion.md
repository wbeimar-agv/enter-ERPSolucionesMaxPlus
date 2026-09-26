# Plan: Anexos de contrato "Otro Sí" para clientes y empleados

## Contexto

El usuario necesita crear anexos de contrato ("otrosí") tanto para clientes como para empleados. Un otrosí es un documento adicional que modifica, aclara o adiciona cláusulas al contrato original. Debe:
- Tomar los datos del contrato original (cliente/empleado, tarifas, vigencia, etc.)
- Usar una plantilla de "otro sí" configurable (desde tablas maestras > contratos > plantillas)
- Tener las mismas funcionalidades de firmas, fotos y enlaces de firma remota que el contrato original
- Aparecer en la hoja de vida del empleado y del cliente
- Poder ejecutarse desde el módulo de empleado y cliente

## Estructura de datos

### Migración: tabla `contract_annexes`

Tabla única para ambos tipos (cliente y empleado), con `applies_to` para distinguir:

```sql
CREATE TABLE contract_annexes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL DEFAULT get_current_company_id(auth.uid()),
  applies_to text NOT NULL CHECK (applies_to IN ('cliente', 'empleado')),
  -- Referencia al contrato original (cualquiera de los dos)
  client_contract_id uuid REFERENCES client_contracts(id) ON DELETE CASCADE,
  employee_contract_id uuid REFERENCES employee_contracts(id) ON DELETE CASCADE,
  -- Datos del anexo
  annex_number text,
  annex_date date NOT NULL,
  template_id uuid REFERENCES contract_templates(id) ON DELETE SET NULL,
  title text NOT NULL,
  content text,
  status text NOT NULL DEFAULT 'borrador' CHECK (status IN ('borrador','firmado','anulado')),
  -- Firmas (mismo patrón que contratos originales)
  company_rep_signature_data text,
  company_rep_signed_by_name text,
  company_rep_signed_at timestamptz,
  counterpart_signature_data text,
  counterpart_signed_by_name text,
  counterpart_signed_at timestamptz,
  counterpart_photo_url text,
  public_token text UNIQUE,
  link_disabled boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- RLS + policies company-scoped
```

### Tipo `ContractTemplateAppliesTo`
Agregar valor `"otro_si"` al enum/check de `contract_templates.applies_to`, o usar un valor existente. **Decisión:** reutilizar `applies_to` con un nuevo valor `"otro_si"` para filtrar plantillas de otrosí en el panel de plantillas.

## Archivos a modificar/crear

### 1. Migración BD
- `supabase/migrations/...` — Crear tabla `contract_annexes` con RLS

### 2. Tipos (autogenerado, no editar directamente)
- `src/integrations/supabase/types.ts` — Se regenera automáticamente

### 3. Tipos manuales
- `src/lib/types.ts` — Agregar `export type ContractAnnex = Tables<"contract_annexes">`

### 4. Componente de diálogo
- **Nuevo:** `src/components/contracts/annex-form-dialog.tsx` — Diálogo para crear/editar anexos
  - Props: `open`, `onOpenChange`, `appliesTo` ("cliente" | "empleado"), `contractId`, `contractNumber`, `templates` (filtradas por `applies_to = "otro_si"`), `onSaved`
  - Precarga datos del contrato original al abrir
  - Campos: título, fecha, plantilla (select), contenido (textarea con texto de plantilla), estado
  - Botones de firma (igual que contract-form-dialog): generar enlace público con `public_token`, mostrar estado de firmas, permitir firmar
  - Foto del contratante (counterpart_photo_url)

### 5. Función PDF
- `src/lib/pdf.ts` — Agregar `generateAnnexPdf(annex, contractData, company, appliesTo)`
  - Reutiliza `addHeader`, `addClientPhoto`/`addEmployeePhoto`, `drawMatrix`, `drawWrappedText`, `drawContractSignatures`
  - Título: "Anexo de Contrato — Otro Sí"
  - Muestra datos del contrato original + contenido del anexo + firmas

### 6. Páginas — Hojas de vida
- `src/pages/EmployeeRecord.tsx` — En la pestaña "Contratos":
  - Cargar anexos de empleados (`contract_annexes` donde `employee_contract_id IN (contratos del empleado)`)
  - Agregar botón "Nuevo otro sí" por cada contrato
  - Mostrar tabla de anexos con: número, fecha, título, estado, firmado
  - Abrir `AnnexFormDialog` al hacer clic

- `src/pages/ClientRecord.tsx` — En la pestaña "Contratos":
  - Cargar anexos de cliente (`contract_annexes` donde `client_contract_id IN (contratos del cliente)`)
  - Agregar botón "Nuevo otro sí" por cada contrato
  - Mostrar tabla de anexos debajo de la tabla de contratos
  - Abrir `AnnexFormDialog` al hacer clic

### 7. Página de firma pública
- **Nuevo:** `src/pages/PublicAnnexSign.tsx` — Página pública para firma remota del anexo
  - Ruta: `/firma-anexo/:token`
  - Similar a `PublicClientContractSign.tsx` y `PublicEmployeeContractSign.tsx`
  - Carga el anexo por `public_token`, muestra el PDF, captura firma y foto

### 8. Router
- `src/router.tsx` — Agregar ruta `/firma-anexo/:token` → `PublicAnnexSign`

### 9. Plantillas — permitir "otro_si"
- `src/components/master-data/contract-templates-panel.tsx` — Agregar opción "Otro sí" en el select de `applies_to`

## Implementación

### Implementation checklist

- [ ] Migración: crear tabla `contract_annexes` con RLS company-scoped y policies de select/insert/update/delete
- [ ] Agregar valor `"otro_si"` al check de `contract_templates.applies_to` (migración ALTER)
- [ ] `src/lib/types.ts`: agregar `export type ContractAnnex = Tables<"contract_annexes">`
- [ ] `src/components/contracts/annex-form-dialog.tsx`: crear diálogo con campos (título, fecha, plantilla select, contenido textarea), precarga de datos del contrato original, generación de `public_token`, botones de firma remota, captura de foto del contratante
- [ ] `src/lib/pdf.ts`: agregar `generateAnnexPdf()` que reutiliza `addHeader`, `drawMatrix`, `drawWrappedText`, `drawContractSignatures`, `addClientPhoto`
- [ ] `src/pages/PublicAnnexSign.tsx`: crear página de firma pública en `/firma-anexo/:token`
- [ ] `src/router.tsx`: agregar ruta `public-annex-sign` → `/firma-anexo/:token`
- [ ] `src/components/master-data/contract-templates-panel.tsx`: agregar "Otro sí" en select de `applies_to`
- [ ] `src/pages/EmployeeRecord.tsx`: cargar anexos por `employee_contract_id`, agregar botón "Nuevo otro sí" por contrato, mostrar tabla de anexos en pestaña Contratos
- [ ] `src/pages/ClientRecord.tsx`: cargar anexos por `client_contract_id`, agregar botón "Nuevo otro sí" por contrato, mostrar tabla de anexos en pestaña Contratos

### Verification checklist

- [ ] Build pasa sin errores (`pnpm run build`)
- [ ] Tipos autogenerados incluyen `contract_annexes` con todas las columnas
- [ ] En Empleado > Hoja de vida > Contratos: aparece botón "Nuevo otro sí" por cada contrato
- [ ] Al crear un otrosí de empleado: precarga datos del contrato original, permite elegir plantilla, guardar, generar enlace de firma
- [ ] En Cliente > Hoja de vida > Contratos: aparece botón "Nuevo otro sí" por cada contrato
- [ ] Al crear un otrosí de cliente: mismo flujo, con foto del cliente en el PDF
- [ ] El enlace de firma remota `/firma-anexo/:token` funciona: muestra el anexo, captura firma y foto
- [ ] El PDF del anexo muestra: header corporativo, datos del contrato original, contenido del anexo, firmas
- [ ] En tablas maestras > contratos > plantillas: se puede seleccionar "Otro sí" como `applies_to`
