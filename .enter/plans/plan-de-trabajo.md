# Plan de trabajo: impresión calendarizada + menú de acciones (kebab) + reubicar "Solicitudes de personal"

## Contexto
1. **Impresión calendarizada**: hoy `generateWorkPlanPdf` imprime el plan como una tabla plana (filas: actividad/días/horas). Se pide que el PDF luzca como la "Vista semanal" (columnas por día de la semana, actividades ubicadas en su día correspondiente), igual que ya se ve en pantalla con `WeeklyScheduleView`.
2. **Menú de acciones (kebab)**: en `WorkPlans.tsx` cada fila solo tiene un botón "Editar/Crear plan". Se pide el mismo patrón de menú "..." (⋮) con Editar, Eliminar, Imprimir, Ver, etc. que ya existe en `Clients.tsx`/`Employees.tsx` (`DropdownMenu` + `DropdownMenuItem` con íconos).
3. **Reubicar "Solicitudes de personal"**: hoy es una pestaña raíz de Tablas maestras (`MasterCatalogPanel` de `personnel_request_types`). Se pide moverla dentro del menú "Empleados" (pestaña `cargos`), junto a Cargos/Áreas/Plan de trabajo/Permisos — mismo patrón ya aplicado para Plan de trabajo y Permisos.

## Diseño

### A. PDF calendarizado (`src/lib/pdf.ts`)
Nueva función interna `drawWeeklyScheduleGrid(doc, y, colors, lines)` que dibuja 7 columnas (una por día, `DAYS_OF_WEEK`) en orientación horizontal dentro de la página, replicando la agrupación de `WeeklyScheduleView`:
- Agrupa `lines` por día (una actividad puede aparecer en varias columnas si tiene varios días), ordenadas por hora de inicio, igual lógica que `WeeklyScheduleView`.
- Por columna: encabezado con el nombre del día, y debajo tarjetas con nombre de actividad + horario (`HH:MM - HH:MM`), usando `autoTable` con una fila de encabezados (los 7 días) y usando celdas que listan las actividades de ese día (texto multilínea vía `\n`), reutilizando el estilo `theme: "grid"` y `colors.brand`/`colors.zebra` ya usados en el resto de `pdf.ts`. Esto evita reimplementar manejo de salto de página a mano (lo delega a `autoTable`, que ya pagina solo).
- Si un día no tiene actividades, la celda muestra "Sin actividades" (texto gris), igual que en pantalla.
- `generateWorkPlanPdf` reemplaza su tabla actual (`head: ["Actividad","Días","Hora inicio","Hora fin"]`) por una llamada a `drawWeeklyScheduleGrid`, sin tocar las demás secciones (datos del empleado, recomendaciones, pie de página).

### B. Menú de acciones en `WorkPlans.tsx`
Se reemplaza el botón único "Editar/Crear plan" por un `DropdownMenu` (mismo patrón exacto de `Clients.tsx`/`Employees.tsx`: `DropdownMenuTrigger` con botón `MoreVertical`, `DropdownMenuContent align="end"`, `DropdownMenuItem` con ícono + texto), con las siguientes acciones:
- **Ver / Editar plan** (o "Crear plan" si no existe) → abre `WorkPlanEditorDialog` (comportamiento actual).
- **Imprimir PDF** (solo si existe plan con actividades) → genera el PDF directamente desde la fila, sin abrir el editor. Requiere cargar en `WorkPlans.tsx` las `work_plan_activities` de ese plan bajo demanda al hacer clic (consulta puntual a Supabase), reutilizando `generateWorkPlanPdf` ya existente.
- **Eliminar plan** (solo si existe plan, solo rol `CAN_DELETE_RECORDS` = admin) → `AlertDialog` de confirmación (mismo patrón ya usado en `WorkPlanEditorDialog`), llama `supabase.from("work_plans").delete()`.
- Los ítems se habilitan/deshabilitan según exista o no un plan y según permisos (`canManage` para editar, `canDelete` para eliminar), igual criterio que hoy.

### C. Mover "Solicitudes de personal" dentro de "Empleados"
En `MasterData.tsx`:
- Se agrega una 5ª sub-pestaña **"Solicitudes de personal"** dentro de la pestaña principal `cargos` (Empleados), junto a Cargos/Áreas/Plan de trabajo/Permisos, con el mismo `MasterCatalogPanel` de `personnel_request_types` que ya existe (sin cambios de props).
- Se elimina la pestaña raíz `solicitudes-personal` del nivel superior.

## Archivos a editar
- `src/lib/pdf.ts`
- `src/pages/WorkPlans.tsx`
- `src/pages/MasterData.tsx`

## Fuera de alcance
- No se modifica `WeeklyScheduleView` (la vista en pantalla ya cumple lo pedido; solo se replica su lógica de agrupación en el PDF).
- No se toca `work-plan-editor-dialog.tsx` (su botón "Imprimir / PDF" interno sigue igual, solo cambia el layout que genera `generateWorkPlanPdf` internamente).
- No se agregan nuevas acciones más allá de Ver/Editar, Imprimir e Eliminar (no se pidió "duplicar" ni otras).

## Implementation checklist
- [passed] `pdf.ts`: nueva función `drawWeeklyScheduleGrid` que agrupa actividades por día de la semana y las dibuja en una tabla de 7 columnas vía `autoTable`.
- [passed] `generateWorkPlanPdf`: reemplazar la tabla plana actual por `drawWeeklyScheduleGrid`, manteniendo el resto de secciones (datos del empleado, recomendaciones, pie de página) sin cambios.
- [passed] `WorkPlans.tsx`: reemplazar el botón único por `DropdownMenu` con Ver/Editar (o Crear plan), Imprimir PDF (condicional a que exista plan con actividades) y Eliminar (condicional a rol `CAN_DELETE_RECORDS`), con `AlertDialog` de confirmación para eliminar.
- [passed] `MasterData.tsx`: mover "Solicitudes de personal" como sub-pestaña dentro de "Empleados" (`cargos`), eliminando la pestaña raíz.

## Verification checklist
- [manual-required] Descargar el PDF de un plan de trabajo con actividades en varios días → el documento muestra columnas por día de la semana con las actividades ubicadas correctamente, igual que la vista semanal en pantalla.
- [manual-required] Un plan sin actividades en un día muestra "Sin actividades" en esa columna del PDF, sin errores.
- [manual-required] En `WorkPlans.tsx`, el menú "..." de un empleado sin plan solo ofrece "Crear plan"; uno con plan ofrece Ver/Editar, Imprimir e Eliminar (este último solo visible para admin).
- [manual-required] "Imprimir PDF" desde el menú genera el mismo documento calendarizado sin necesidad de abrir el editor.
- [manual-required] "Eliminar" desde el menú borra el plan tras confirmar, y la fila vuelve a mostrar "Sin plan"/"Crear plan".
- [manual-required] En Tablas maestras, "Solicitudes de personal" ya no aparece como pestaña raíz y sí aparece dentro de "Empleados", funcionando igual que antes (crear/editar/eliminar tipos de solicitud).
- [manual-required] Build/lint del proyecto sin errores tras los cambios.
