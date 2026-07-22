# Plan: Completar CRUD (Eliminar) en todos los módulos — restringido a Admin/Superusuario

## Objetivo
Agregar el botón/acción "Eliminar" donde falte, en cada funcionalidad que gestiona un registro de negocio, **restringiendo la eliminación exclusivamente al rol `admin`** (superusuario). El resto de roles conserva sus permisos actuales de crear/editar/aprobar, pero **ningún otro rol podrá eliminar**.

## Alcance: constante única para reutilizar
Se agrega en `src/lib/types.ts`:
```ts
export const CAN_DELETE_RECORDS: AppRole[] = ["admin"];
```
Esta constante reemplaza los roles usados hoy para "Eliminar" en TODAS las tablas maestras (`CAN_MANAGE_MASTER_DATA`, `CAN_MANAGE_CONTRACTS`, `CAN_MANAGE_SERVICE_TYPES`, etc., que hoy incluyen `coordinador_rrhh`/`director_operativo`), de modo que el botón de eliminar en catálogos también quede restringido solo a `admin`, cumpliendo literalmente "ningún otro rol puede eliminar procesos sin él [admin]". La creación/edición en esos mismos paneles sigue usando las constantes `CAN_MANAGE_*` existentes (sin cambios).

## Módulos a los que se agrega el botón "Eliminar" (hoy ausente)

1. **Entrevistas** (caso mencionado explícitamente por el usuario)
   - `src/pages/Interviews.tsx`: botón de eliminar por fila (ícono `Trash2`, solo visible si `profile.role === "admin"`), con `AlertDialog` de confirmación. Borra la entrevista y en cascada sus respuestas (`interview_answers`, ya tiene `on delete cascade`).
   - `src/pages/InterviewDetail.tsx`: botón "Eliminar entrevista" en el encabezado (solo admin), que borra y redirige a `/entrevistas`.

2. **Programación (Assignments)** — `src/pages/Assignments.tsx`: se agrega opción "Eliminar" en el menú `DropdownMenu` que ya existe por fila (hoy solo tiene "Editar"), visible solo si `profile.role === "admin"`.

3. **Novedades de nómina (Payroll)** — `src/pages/Payroll.tsx`: botón de eliminar por fila junto a Aprobar/Rechazar, solo visible para `admin`.

4. **Dotación (UniformDeliveries)** — `src/pages/UniformDeliveries.tsx`: botón de eliminar por fila (junto a "Firmar recibido"/"PDF"), solo admin. Ítems de inventario ya tienen delete (se ajusta su rol, ver sección de catálogos).

5. **Memorandos (Memos)** — `src/pages/Memos.tsx`: botón de eliminar por fila, solo admin.

6. **Permisos (PermissionRequests)** — `src/pages/PermissionRequests.tsx`: botón de eliminar por fila, solo admin. (La política RLS `permission_requests_delete_admin` ya existe en base de datos — solo falta el botón en el frontend).

7. **Cotizaciones** — `src/pages/Quotes.tsx` (listado) y `src/pages/QuoteDetail.tsx` (ficha): botón "Eliminar cotización" solo admin.

8. **Contratos de clientes** — dentro de `src/pages/Clients.tsx` (fila expandida de contratos): botón eliminar, solo admin.

9. **Fidelización** — `src/pages/Loyalty.tsx` (listado) y `src/pages/LoyaltyPlanDetail.tsx`: botón "Eliminar plan" solo admin.

10. **Clientes con historial** — ya existe delete en `Clients.tsx` para el cliente raíz (ver tabla de exploración: SÍ tiene, roles `admin/director_operativo/coordinador_rrhh`) → se restringe a solo `admin`.

## Ajuste de roles en eliminaciones YA existentes (restringir a solo admin)
Los siguientes paneles/páginas ya tienen botón eliminar pero con roles más amplios que solo `admin`; se cambia su condición de visibilidad del botón a `profile.role === "admin"` (o el nuevo `CAN_DELETE_RECORDS`), sin tocar create/edit:
- `Employees.tsx`, `Clients.tsx` (cliente raíz)
- `MasterCatalogPanel` (genérico, usado por ~15 catálogos)
- `JobPositionsPanel`, `ContractTypesPanel`, `InterviewQuestionsPanel`, `InterviewTypesPanel`, `LoyaltyTypesPanel`, `PermissionTypesPanel`, `WageRatePanel`, `AccessProfilesPanel`, `ServiceCostingPanel`, `AddonOptionsPanel`, `CompanyProfilePanel` (cuentas bancarias), `InventoryPanel`
- `Users.tsx` (ya es solo admin — sin cambios)

## Base de datos (RLS)
Se revisan las políticas `for delete` / `for all` de cada tabla afectada; donde el `delete` esté agrupado dentro de una policy `for all` que permite `coordinador_rrhh`/`director_operativo`/`supervisor`, se separa en dos policies: una `for select/insert/update` con los roles actuales, y una `for delete` exclusiva de `admin`. Esto asegura que la restricción no dependa solo del botón en el frontend (defensa en profundidad), cubriendo:
- `employees`, `clients`, `client_contracts`, `client_sites`, `assignments`, `memos`, `interviews`, `interview_questions`, `interview_question_options`, `quotes`, `client_loyalty_plans`, `client_loyalty_events`, `job_positions`, `areas`, `contract_types`, `employee_contracts`, `service_types`, `service_costing`, `loyalty_types`, `interview_types`, `permission_types`, `access_profiles`, `wage_rate_parameters`, `client_business_types`, `addon_durations`, `contract_addon_options`, `inventory_items` (y catálogos de inventario/seguridad social que ya son de `admin`+`coordinador_rrhh` para todo — se separa igual).
- Tablas que ya son 100% admin en `delete` (`profiles`, `payroll_events`, `uniform_deliveries`) quedan sin cambios en RLS.
- `permission_requests` ya tiene `delete` solo-admin en RLS — no requiere cambio en BD, solo falta el botón.

## Patrón de implementación (idéntico en todas las páginas)
Reutilizar exactamente el patrón ya usado en `master-catalog-panel.tsx`:
```tsx
const [deleteTarget, setDeleteTarget] = useState<T | null>(null);
const isAdmin = profile?.role === "admin";
...
{isAdmin && (
  <Button variant="ghost" size="icon" className="text-destructive hover:text-destructive" onClick={() => setDeleteTarget(row)}>
    <Trash2 className="h-3.5 w-3.5" />
  </Button>
)}
...
<AlertDialog open={!!deleteTarget} onOpenChange={(open) => !open && setDeleteTarget(null)}>
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>¿Eliminar [registro]?</AlertDialogTitle>
      <AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancelar</AlertDialogCancel>
      <AlertDialogAction onClick={handleDelete}>Eliminar</AlertDialogAction>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
```
El `handleDelete` llama `supabase.from(table).delete().eq("id", deleteTarget.id)`, muestra toast y refresca la lista (mismo patrón que ya usa toda la app).

## Archivos modificados (resumen)
- `src/lib/types.ts` (nueva constante `CAN_DELETE_RECORDS`)
- `src/pages/Interviews.tsx`, `src/pages/InterviewDetail.tsx`
- `src/pages/Assignments.tsx`, `src/pages/Payroll.tsx`, `src/pages/UniformDeliveries.tsx`
- `src/pages/Memos.tsx`, `src/pages/PermissionRequests.tsx`
- `src/pages/Quotes.tsx`, `src/pages/QuoteDetail.tsx`
- `src/pages/Clients.tsx` (contratos + cliente raíz), `src/pages/Employees.tsx`
- `src/pages/Loyalty.tsx`, `src/pages/LoyaltyPlanDetail.tsx`
- Todos los paneles de `src/components/master-data/*.tsx` y `src/components/uniform/inventory-panel.tsx` (cambiar la condición `canManage` del botón eliminar a `isAdmin`, dejando `canManage` intacto para crear/editar)
- `supabase/migrations/migration_<ts>` (separar policies `for all` en `for insert/update/select` + `for delete` solo-admin, tabla por tabla)

## Fuera de alcance
- No se toca la lógica de creación/edición/aprobación existente (solo se añade o restringe la acción de eliminar).
- `RolesPanel` y `AuditLog` siguen sin CRUD (son de solo lectura por diseño).
- Los registros con `on delete cascade` seguirán arrastrando sus hijos (ej. borrar una entrevista borra sus respuestas); se advertirá en el texto del `AlertDialog` cuando aplique.
