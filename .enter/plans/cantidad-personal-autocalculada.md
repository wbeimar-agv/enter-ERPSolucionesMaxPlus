# Plan: "Cantidad de personal pactado" autocalculado y no editable en Contrato de cliente

## Contexto
Hoy "Cantidad de personal pactado" (`staff_count`) es un input numérico libre a nivel de todo el contrato. El usuario pide que este campo deje de digitarse manualmente y en su lugar sume automáticamente la "Cantidad" de cada línea agregada en la sección "Servicios contratados" (el mismo patrón ya usado para la Tarifa mensual total, que se autocalcula y es de solo lectura).

## Archivo a modificar
`src/components/clients/contract-form-dialog.tsx`

## Cambios
1. Nuevo `useMemo` `serviceLinesStaffTotal` que suma `Number(line.staff_count) || 0` de todas las `serviceLines` (mismo patrón que `serviceLinesTotal` ya existente para la tarifa).
2. Nuevo `useEffect` que sincroniza `form.setValue("staff_count", String(serviceLinesStaffTotal))` cada vez que `serviceLinesStaffTotal` cambia (igual patrón que el `useEffect` que ya sincroniza `monthly_rate`).
3. En el JSX, el input de "Cantidad de personal pactado" (línea ~373-378) pasa de `<Input type="number" ... {...form.register("staff_count")} />` a un campo deshabilitado (`disabled`) que muestra el valor calculado, igual estilo que ya se usa para "Número de contrato" (input disabled) o el bloque de "Tarifa mensual total" (recuadro de solo lectura). Se usará un `<Input disabled value={...} />` para mantener consistencia con el campo "Número de contrato" ya presente en el mismo formulario.
4. No se toca el payload de `onSubmit` (ya usa `values.staff_count`, que ahora vendrá del cálculo automático vía `form.setValue`), ni la base de datos, ni ningún otro archivo.

## Verificación
- Abrir "Nuevo contrato" para un cliente, agregar dos líneas de servicio con cantidades 5 y 3 → "Cantidad de personal pactado" debe mostrar 8 automáticamente y no permitir edición manual.
- Eliminar una línea o cambiar su cantidad → el total se recalcula al instante.
- Guardar el contrato y confirmar que `staff_count` se guarda correctamente con el valor sumado.
