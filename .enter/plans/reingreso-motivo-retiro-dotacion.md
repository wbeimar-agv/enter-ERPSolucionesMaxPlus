# Plan: Motivo de retiro, edición de dotación, carta de renuncia y reingreso de empleados

Cuatro cambios independientes. Los tres primeros son puntuales; el cuarto (reingreso) introduce el concepto de **periodo de empleo** para que cada ingreso/reingreso del mismo empleado tenga su propia historia sin mezclarse.

---

## 1. Motivo de Retiro (lista desplegable)

Hoy, al retirar un empleado solo se registra la fecha de retiro y el estado; no hay un motivo estandarizado.

- Al retirar un empleado (pasarlo a inactivo / asignar fecha de retiro), aparece la lista **Motivo de Retiro** con: Renuncia Voluntaria, Vencimiento de Contrato, Terminación Por Justa Causa, Terminación Sin Justa Causa, Fuerza Mayor, Otro.
- Al elegir **Otro** se habilita una caja de texto de **máximo 25 caracteres** para escribir el motivo; al elegir cualquier otra opción la caja se oculta.
- El motivo (y el texto de "Otro") se guarda en el empleado como dato vigente y también en el periodo de empleo que se cierra (para el historial del reingreso).

- [ ] El formulario de retiro muestra la lista "Motivo de Retiro" con las 6 opciones.
- [ ] Al seleccionar "Otro" aparece la caja de texto de máx. 25 caracteres; se oculta con cualquier otra opción.
- [ ] El motivo y el texto de "Otro" quedan guardados en el empleado y en el periodo de empleo cerrado.

---

## 2. Edición de dotaciones

En el submenú Dotación, las entregas hoy solo se pueden crear, firmar, asignar ítems o eliminar; no se pueden editar sus datos.

- Cada entrega de dotación (en la página Dotación y en la pestaña Dotación del empleado) tiene un botón **Editar**.
- Permite modificar: periodo, fecha programada, fecha entregada, estado (pendiente/entregada), descripción de elementos, cantidad y novedad (issue type).
- Las entregas ya firmadas o entregadas también se pueden editar.
- Se reutiliza el diálogo existente de entrega manual en modo edición.

- [ ] Cada entrega muestra el botón "Editar".
- [ ] Al editar se pueden cambiar periodo, fechas, estado, descripción, cantidad y novedad, y los cambios se guardan correctamente.
- [ ] Funciona tanto en la página Dotación como en la pestaña Dotación del empleado.

---

## 3. Carta respuesta de renuncia

- En la carta respuesta de renuncia se **quita el bloque de firma del Coordinador(a) Jurídico(a)** (la "abogada"): ni la imagen de la firma, ni el nombre, ni el cargo ni la línea de firma.
- Se conserva intacta la firma del empleado y el resto del contenido de la carta.

- [ ] La carta respuesta de renuncia ya no muestra el bloque de firma del Coordinador(a) Jurídico(a); la firma del empleado se mantiene.

---

## 4. Reingreso de empleados con historias independientes

Hoy un empleado tiene un solo registro de empleo vigente (cargo, salario, fecha de ingreso, etc.). Si se retira y se vuelve a contratar, esos datos se sobrescriben y se pierde el historial del empleo anterior; la hoja de vida mezcla todo.

### Modelo: periodos de empleo
- Cada empleo del trabajador (ingreso inicial y cada reingreso) es un **periodo de empleo** independiente, con su propia fecha de ingreso, fecha de retiro, motivo de retiro, cargo, salario y tipo de contrato.
- El registro del empleado conserva sus datos personales (nombre, cédula, foto, contacto) y los datos vigentes del empleo actual (espejo del periodo activo), para que todo lo que ya funciona (nómina, portal, etc.) siga igual.
- Los contratos se asocian al periodo correspondiente. Las dotaciones, novedades y asignaciones se asignan a un periodo por su fecha.

### Reingreso
- Los empleados retirados muestran la opción **Reingreso**.
- Abre un formulario **precargado con los datos del último empleo activo** (cargo, salario, seguridad social, banco) como base editable, más una nueva fecha de ingreso.
- Al confirmar: el empleado vuelve a estar **activo**, se crea un nuevo periodo marcado como reingreso (con el motivo de retiro del periodo anterior ya cerrado), y el nuevo periodo queda como vigente. El historial anterior no se pierde.

### Cartas bajo demanda con selector de periodo
- Las cartas de plantilla (certificado laboral, carta de presentación, cuenta de nómina, retiro de cesantías, etc.) se generan **bajo demanda**.
- Un **selector de periodo** permite elegir el periodo actual o uno histórico (incluido el primer contrato). La carta usa los datos de ese periodo (cargo, salario, fechas), no los vigentes.
- El reingreso **no** genera cartas automáticamente; quedan disponibles para generarse cuando se necesiten.

### Hoja de vida (dos modos, ambos sin mezclar datos)
1. **Por periodo**: un selector elige un periodo (ingreso inicial o un reingreso) y genera la hoja de vida solo de ese periodo.
2. **Completa**: genera una hoja de vida con una **sección independiente por cada periodo**, claramente separadas.
- En ambos modos, los contratos, dotaciones, novedades y asignaciones que aparecen son **solo los del rango de fechas del periodo**; la información de un periodo no se mezcla con la de otro.

- [ ] Empleados retirados muestran la opción "Reingreso".
- [ ] El reingreso precarga los datos del último empleo activo (cargo, salario, seguridad social, banco), editables, con nueva fecha de ingreso.
- [ ] Al confirmar, el empleado queda activo con un nuevo periodo (reingreso) y conserva el historial anterior intacto.
- [ ] Cada periodo (ingreso inicial y reingresos) es independiente; los datos de un periodo no aparecen en otro.
- [ ] Las cartas se generan bajo demanda con un selector de periodo; se puede elegir el periodo actual o uno histórico (incluido el primer contrato) y la carta usa los datos de ese periodo.
- [ ] La hoja de vida permite generar la hoja de un periodo elegido o una hoja completa con una sección por periodo; en ambos, contratos/dotaciones/novedades/asignaciones se filtran al periodo sin mezclar.

---

## Supuestos y límites del alcance
- Los empleados ya existentes (con un solo empleo) quedan con un periodo "Ingreso inicial" por defecto al migrar, sin perder ningún dato.
- La separación de dotaciones, novedades y asignaciones por periodo se hace por **fecha** (cada registro pertenece al periodo cuyo rango de fechas lo contiene); los contratos se asocian directamente a su periodo.
- Los datos de seguridad social y bancarios se mantienen en el registro vigente del empleado y se usan como base editable al reingresar; no se almacenan por separado para periodos históricos (las cartas y la hoja de vida por periodo usan cargo, salario y fechas del periodo, que sí quedan registrados por periodo).
- No se modifican los flujos existentes de nómina, portal del empleado, ni asignaciones más allá de lo necesario para filtrar por periodo en cartas y hoja de vida.
- Todo cambio de base de datos es aditivo (columnas/tablas nuevas) sin borrar datos existentes; las tablas nuevas tienen seguridad por fila (RLS) por empresa.
