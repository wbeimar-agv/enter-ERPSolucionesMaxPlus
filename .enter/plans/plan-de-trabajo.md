# Paginación del texto de plantilla en PDF + reorganización de Tablas maestras

## Contexto
1. **PDF de contrato**: el texto de "Cláusulas particulares" (el que se llena con `applyTemplate` desde una plantilla) se imprime con `doc.text(lines, 14, y)` de una sola vez, sin verificar espacio disponible ni agregar páginas — por eso se desborda y solo se ve en la primera hoja. El pie de página (`addFooter`) ya se ejecuta al final recorriendo `doc.getNumberOfPages()`, así que agregar páginas durante el renderizado del texto no lo rompe (confirmado en el código).
2. **Tablas maestras**: reorganización de menús solicitada:
   - Renombrar la pestaña principal **"Cargos" → "Empleados"**.
   - Mover **"Plan de trabajo"** (con sus sub-pestañas Actividades/Cronograma) **dentro de "Empleados"**, junto a "Áreas".
   - Mover **"Permisos"** dentro de **"Empleados"**.
   - Mover **"Fidelización"** dentro de **"Clientes"**.

## A. Corrección de paginación del texto de plantilla

### Nuevo helper en `src/lib/pdf.ts`
```ts
function drawWrappedText(doc, y, text, colors, maxWidth = 180, lineHeight = 4.5) {
  doc.setFontSize(9);
  doc.setTextColor(20, 20, 20);
  const lines = doc.splitTextToSize(text, maxWidth);
  for (const line of lines) {
    y = ensureSpace(doc, y, lineHeight + 2); // reutiliza ensureSpace, que ya respeta el margen del pie de página
    doc.text(line, 14, y);
    y += lineHeight;
  }
  return y;
}
```
Recorre línea por línea (no el bloque completo) y llama `ensureSpace` antes de cada una, agregando página automáticamente cuando no cabe. Mismo patrón ya usado en `drawNumberedCommitments`, aplicado ahora de forma genérica y reutilizable.

### Aplicación
En `buildContractPdf` (contrato de cliente) y `generateEmployeeContractPdf` (contrato de empleado), reemplazar los dos bloques que usan el patrón roto (`doc.text(lines, 14, y); y += lines.length * 4.5 + N;`):
- **"Condiciones de facturación" / "Condiciones"** (`billing_terms`).
- **"Cláusulas particulares"** (`custom_clause_text` — el texto de la plantilla, el reportado como roto).

Ambos se reemplazan por `y = drawWrappedText(doc, y, texto, colors); y += 8;` (o el espaciado final que ya tenían), agregando también `y = ensureSpace(doc, y, 15)` antes de imprimir el título de la sección con `addSectionTitle`, para que el título no quede solo al final de una página.

## B. Reorganización de Tablas maestras (`src/pages/MasterData.tsx`)

### Pestaña principal "Empleados" (antes "Cargos", mismo `value="cargos"` interno)
Sub-pestañas (se agregan 2 nuevas a las 2 ya existentes):
1. **Cargos** (`JobPositionsPanel`, ya existente)
2. **Áreas** (`MasterCatalogPanel` de `areas`, ya existente)
3. **Plan de trabajo** (nueva aquí, movida desde el nivel principal) → mismas sub-sub-pestañas internas sin cambios: Actividades (`ActivitiesPanel`) y Cronograma (`SchedulePanel`)
4. **Permisos** (nueva aquí, movida desde el nivel principal) → `PermissionTypesPanel`

Se eliminan las pestañas principales `plan-trabajo` y `permisos` (su contenido se reutiliza tal cual dentro de "Empleados").

### Pestaña principal "Clientes"
Pasa de contener un panel único a tener sub-pestañas:
1. **Categoría de empresa** (contenido actual: `MasterCatalogPanel` de `client_business_types`, sin cambios)
2. **Fidelización** (nueva aquí, movida desde el nivel principal) → `LoyaltyTypesPanel`

Se elimina la pestaña principal `fidelizacion` (su contenido se reutiliza tal cual dentro de "Clientes").

### Resto de pestañas
Sin cambios: Seguridad social, Ubicación, Contratos, Inventario, Tarifas, Entrevista, Solicitudes de personal, Perfiles, Roles, Mi empresa.

## Archivos a editar
- `src/lib/pdf.ts`
- `src/pages/MasterData.tsx`

## Fuera de alcance
- No se modifica el contenido/lógica interna de ningún panel (`JobPositionsPanel`, `ActivitiesPanel`, `SchedulePanel`, `PermissionTypesPanel`, `LoyaltyTypesPanel`, etc.) — solo su ubicación en la jerarquía de pestañas.
- No se cambian los `value` internos de los `TabsTrigger`/`TabsContent` que se reubican (se reutilizan tal cual dentro de su nuevo padre), salvo que sea necesario evitar colisión de valores entre pestañas anidadas del mismo nivel.
- No se toca la paginación de otros documentos PDF ya correctos (ej. `drawNumberedCommitments`, reportes por lote), solo los dos puntos señalados del contrato.

## Implementation checklist
- [passed] `pdf.ts`: nuevo helper `drawWrappedText` que pagina línea por línea usando `ensureSpace`.
- [passed] `buildContractPdf`: reemplazar el renderizado de `billing_terms` y `custom_clause_text` por `drawWrappedText`, con `ensureSpace` antes del título de sección.
- [passed] `generateEmployeeContractPdf`: mismo reemplazo para `billing_terms` y `custom_clause_text`.
- [passed] `MasterData.tsx`: renombrar label de la pestaña principal "Cargos" a "Empleados".
- [passed] `MasterData.tsx`: mover "Plan de trabajo" (con sus sub-pestañas Actividades/Cronograma) como sub-pestaña dentro de "Empleados", junto a "Áreas".
- [passed] `MasterData.tsx`: mover "Permisos" como sub-pestaña dentro de "Empleados".
- [passed] `MasterData.tsx`: convertir "Clientes" en pestañas con "Categoría de empresa" y "Fidelización" (movida) como sub-pestañas.
- [passed] `MasterData.tsx`: eliminar las pestañas principales ahora vacías (`plan-trabajo`, `permisos`, `fidelizacion` a nivel raíz).

## Verification checklist
- [manual-required] Generar el PDF de un contrato de cliente con una plantilla aplicada de texto largo (varios párrafos) → el texto de "Cláusulas particulares" se ve completo, fluye a páginas adicionales según se necesite, y cada página tiene su pie de página correcto (fecha + "Página X de Y").
- [manual-required] Repetir la misma prueba para el PDF de contrato de empleado.
- [manual-required] Un contrato con cláusula corta (cabe en una sola página) sigue viéndose igual que antes, sin páginas en blanco de más.
- [manual-required] En Tablas maestras, la pestaña principal ahora dice "Empleados" y contiene: Cargos, Áreas, Plan de trabajo (con Actividades/Cronograma) y Permisos, todos funcionando igual que antes.
- [manual-required] La pestaña "Clientes" contiene "Categoría de empresa" y "Fidelización", ambas funcionando igual que antes.
- [manual-required] Ya no existen pestañas principales sueltas "Plan de trabajo", "Permisos" ni "Fidelización" en el nivel superior.
- [passed] Build/lint del proyecto sin errores tras los cambios.
