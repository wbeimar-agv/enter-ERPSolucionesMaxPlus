# Carta de Presentación del Empleado

## Context

El usuario necesita generar una **carta de presentación del empleado** desde la hoja de vida del empleado (`EmployeeRecord`), junto a la carta de apertura de nómina existente. La carta debe incluir datos de la empresa, del cliente al que fue asignado, cargo y perfil del empleado, foto del empleado y del cliente, y debe permitir capturar la fecha de inicio de labores y el alcance (reemplazo temporal o personal permanente) antes de generarla. La carta se firma con el representante legal de la empresa.

## Datos disponibles (verificados)

| Origen | Campos clave |
|---|---|
| `company_profile` | `legal_name`, `nit`, `address`, `legal_rep_name`, `legal_rep_signature_url`, `logo_url`, `office_phone`, `email` |
| `employees` | `photo_url`, `full_name`, `document_id`, `phone`, `email`, `hire_date`, `job_position_id`, `area_id` |
| `clients` | `photo_url`, `name`, `nit`, `address`, `contact_name`, `contact_phone`, `legal_rep_name` |
| `assignments` | `client_id`, `service_type` (employee_specialty), `start_date`, `end_date`, `shift_start_time`, `shift_end_time`, `days_of_week`, `status`, `notes` |
| `job_positions` | `name` (no hay campo de perfil/descripción — se usa el nombre del cargo + especialidad) |
| `SPECIALTY_LABELS` | mapea `service_type` → etiqueta legible (Aseo, Mantenimiento, etc.) |

## Archivos a crear/modificar

### 1. Crear: `src/components/employees/employee-presentation-letter-dialog.tsx`

Dialog con formulario previo a la generación del PDF.

**Props:**
```typescript
interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employee: Employee;
  assignments: Assignment[];      // ya cargadas en EmployeeRecord
  clients: Client[];              // ya cargadas en EmployeeRecord
  jobPositions: JobPosition[];   // ya cargadas en EmployeeRecord
  areas: Area[];                  // ya cargadas en EmployeeRecord
  company: CompanyProfile | null;
}
```

**Estado del formulario:**
- `selectedAssignmentId` — select de las asignaciones del empleado (solo activas, o todas). Si solo hay una, preseleccionada.
- `startDate` — input type date, valor por defecto = `assignment.start_date` o `employee.hire_date`
- `scope` — select: `"reemplazo_temporal"` | `"personal_permanente"`. Default según si `assignment.end_date` existe (temporal) o no (permanente).

**Lógica del botón Generar:**
1. Valida que haya un cliente seleccionado y fecha de inicio.
2. Resuelve el cliente y el cargo desde los arrays.
3. Llama `generateEmployeePresentationLetterPdf({...})`.
4. Registra el documento en `employee_documents` (igual que `handleGeneratePayrollLetter`).
5. Toast de éxito y cierra el dialog.

### 2. Agregar función en `src/lib/pdf.ts`

```typescript
export interface EmployeePresentationLetterInput {
  employee: Employee;
  client: Client;
  jobPositionName: string | null;
  areaName: string | null;
  serviceTypeLabel: string;
  assignment: Assignment;
  startDate: string;
  scope: "reemplazo_temporal" | "personal_permanente";
  company: CompanyProfile | null;
}

export async function generateEmployeePresentationLetterPdf(input: EmployeePresentationLetterInput)
```

**Estructura del PDF (siguiendo el patrón de `generatePayrollAccountLetterPdf`):**

1. **Header** — `addHeader(doc, "Carta de Presentación", employee.full_name, colors, company, logo)`
2. **Título centrado** — "Carta de Presentación de Personal"
3. **Fecha** — alineada a la derecha
4. **Destinatario** — "Señores: [client.name]" con NIT
5. **Fotos** — lado a lado: foto del empleado (izquierda) y foto del cliente (derecha), usando `loadImageAsDataUrl`. Si no hay foto, omite.
6. **Texto de presentación** — párrafo tipo:
   > "Por medio de la presente, [company.legal_name] con NIT [company.nit], se permite presentar al señor(a) [employee.full_name], identificado(a) con cédula de ciudadanía No. [employee.document_id], quien desempeñará el cargo de [jobPositionName] en las instalaciones de [client.name]. Es un gusto para nuestra empresa presentar a este profesional, quien cuenta con el perfil y la experiencia necesarios para desarrollar las funciones inherentes al cargo."
7. **Matriz de datos** — `drawMatrix(doc, y, [...], colors)` con:
   - Empleado: nombre, cédula, teléfono, correo, cargo, área, especialidad
   - Cliente: nombre, NIT, dirección, contacto
   - Asignación: tipo de servicio, horario, días
   - Fecha de inicio de labores (del formulario)
   - Alcance: "Reemplazo temporal" o "Personal asignado permanente"
8. **Condición de alcance** — párrafo:
   - Reemplazo temporal: "El presente contrato tiene carácter de reemplazo temporal, vigente desde el [startDate] hasta el [endDate]."
   - Permanente: "El personal asignado tiene carácter permanente, con jornada laboral según el horario establecido."
9. **Cierre cordial** — "Cordialmente,"
10. **Firma del representante legal** — igual que payroll letter: `legal_rep_signature_url` como imagen, línea, nombre, NIT.
11. **Footer** — `addFooter(doc, company)`

### 3. Modificar: `src/pages/EmployeeRecord.tsx`

- Importar `EmployeePresentationLetterDialog` y el icono `UserCheck` (o `FileUser`).
- Agregar estado `presentationLetterOpen`.
- Agregar botón "Carta de presentación" junto al botón "Carta apertura de nómina" (línea ~512).
- Renderizar el dialog al final del componente, pasando `employee`, `assignments`, `clients`, `jobPositions`, `areas`, `companyProfile`.

## Implementación

```typescript
// EmployeeRecord.tsx — nuevo botón (junto al de nómina)
<Button size="sm" variant="outline" onClick={() => setPresentationLetterOpen(true)}>
  <UserCheck className="h-4 w-4" />
  Carta de presentación
</Button>

// EmployeeRecord.tsx — al final, junto a los demás dialogs
<EmployeePresentationLetterDialog
  open={presentationLetterOpen}
  onOpenChange={setPresentationLetterOpen}
  employee={employee}
  assignments={assignments}
  clients={clients}
  jobPositions={jobPositions}
  areas={areas}
  company={companyProfile}
/>
```

## Verification checklist

- [ ] El botón "Carta de presentación" aparece junto al de "Carta apertura de nómina" en la hoja de vida del empleado
- [ ] El dialog muestra un selector de asignación/cliente cuando hay múltiples asignaciones
- [ ] El campo "Fecha de inicio de labores" se precarga con `assignment.start_date` o `employee.hire_date`
- [ ] El selector de "Alcance" precarga "Reemplazo temporal" si la asignación tiene `end_date`, "Permanente" si no
- [ ] El PDF generado incluye el logo y nombre de la empresa
- [ ] El PDF incluye foto del empleado (si `employee.photo_url` existe)
- [ ] El PDF incluye foto del cliente (si `client.photo_url` existe)
- [ ] El PDF incluye texto de presentación con nombre, cédula y cargo del empleado
- [ ] El PDF incluye datos del cliente (nombre, NIT, dirección, contacto)
- [ ] El PDF incluye datos de la asignación (servicio, horario, días)
- [ ] El PDF incluye la fecha de inicio y el alcance seleccionados en el formulario
- [ ] El PDF termina con la firma del representante legal (si `legal_rep_signature_url` está configurada)
- [ ] El PDF se descarga con el nombre `carta-presentacion-[nombre].pdf`
- [ ] Se registra el documento en `employee_documents` tras generar la carta
- [ ] `pnpm run build` compila sin errores
