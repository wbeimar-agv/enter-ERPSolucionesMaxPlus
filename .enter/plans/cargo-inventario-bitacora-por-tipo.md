# Plan de trabajo: documento de instrucciones, firma doble y versionado

## Objetivo
Convertir el plan de trabajo de cada colaborador en un **documento formal** que concatena las instrucciones de todas sus actividades, se envía a firmar por separado al **cliente** (aceptación del plan) y al **empleado** (conocimiento del mismo), y queda **versionado**: cada vez que el plan cambia (actividades añadidas u horarios modificados) y se vuelve a publicar, se conserva el historial de planes anteriores.

## Experiencia que se construye
- En **Plan de trabajo**, sobre cada colaborador con plan, aparece la acción **"Publicar para firma"**. Al publicar:
  - Se arma un documento que reúne, en el encabezado, los **datos del cliente** y los **datos básicos del empleado** (nombre, cédula, celular y **foto**), seguido de las recomendaciones del plan + el cronograma (días y horarios por actividad) + las **instrucciones de cada actividad concatenadas** (campo `description` de cada actividad del catálogo).
  - Se genera el PDF con membrete de la empresa y se guarda en el almacenamiento del proyecto.
  - Se generan **dos enlaces de firma independientes**: uno para el cliente y otro para el empleado.
- El cliente recibe su enlace y firma en **aceptación del plan**; el empleado recibe el suyo y firma en **conocimiento**. Cada enlace abre una página pública (sin inicio de sesión) que muestra el plan completo, las instrucciones y el pad de firma.
- El estado de firma se ve en la lista de planes: pendiente, firmado por cliente, firmado por empleado, o **completado** (ambas firmas).
- Cuando el plan cambia (nuevas actividades u horarios) y se vuelve a publicar, se crea una **nueva versión**, conservando las anteriores. Se puede abrir el **historial** del colaborador para ver todas las versiones, su estado de firma y descargar cada PDF.
- Una vez firmado por ambos, el PDF firmado se **guarda como documento del empleado** (aparece en los documentos del empleado), cumpliendo "que se genere desde documentos del empleado".

## Alcance
- **Base de datos (migración nueva, no destructiva):** tabla `work_plan_versions` que guarda cada versión publicada: snapshot de actividades/recomendaciones/instrucciones, número de versión, URL del PDF, dos tokens públicos (`client_token`, `employee_token`), campos de firma del cliente y del empleado (fecha, nombre, imagen de firma), estado (`pendiente` / `firmada_cliente` / `firmada_empleado` / `completada`) y referencia al documento del empleado creado al completarse. RLS con alcance por empresa para el personal, y lectura/actualización pública por token (mismo patrón ya usado para contratos y dotación).
- **Generación de PDF:** extender la generación actual del plan para incluir, en el encabezado, los **datos del cliente** y los **datos básicos del empleado** (nombre, cédula, celular y foto), además del bloque "Instrucciones" concatenando la descripción de cada actividad, el cronograma y las recomendaciones existentes. El PDF se sube al bucket `employee-documents` (ya existe) y su URL queda en la versión.
- **Páginas públicas de firma (nuevas):**
  - `/firma-plan-cliente/:token` — aceptación del cliente.
  - `/firma-plan-empleado/:token` — conocimiento del empleado.
  Ambas muestran plan + instrucciones + cronograma, pad de firma y, al firmar, actualizan la versión. Al quedar ambas firmas, el estado pasa a **completado** y se crea el registro en documentos del empleado.
- **Página Plan de trabajo (WorkPlans):** nuevas acciones por colaborador — Publicar para firma, Copiar enlace cliente, Copiar enlace empleado, Ver historial (dialogo con la lista de versiones y descarga de cada PDF), y badge de estado de firma.
- **Editor del plan (WorkPlanEditorDialog):** sin cambios funcionales; sigue editando el plan actual. El versionado ocurre al publicar.

## Comportamiento clave y reglas
- **Versionado:** al "Publicar para firma", si el plan actual difiere del último snapshot publicado (o no existe ninguno), se crea una nueva versión con número incremental. Si es idéntico al último, se reutiliza ese enlace. Así el historial refleja cada estado distinto enviado a firma.
- **Firma:** cada firma es independiente; el cliente firma aceptación y el empleado firma conocimiento. No se requiere orden. Cuando ambas existen → estado `completada` y se crea el documento del empleado (tipo "Plan de trabajo" si existe, o genérico).
- **Enlaces:** dos enlaces separados e independientes, copiables al portapapeles, listos para enviar por correo/WhatsApp.
- **Permisos:** publicar, copiar enlaces y ver historial quedan restringidos a los roles que ya gestionan planes de trabajo (admin, coordinador_rrhh, supervisor). Las páginas públicas de firma no requieren inicio de sesión (acceso por token).
- **Conservación:** no se eliminan versiones al publicar una nueva; el historial se conserva. Eliminar el plan (acción existente de admin) no se altera.

## Supuestos (no bloqueantes)
- "Guardar el documento / generar desde documentos del empleado" se resuelve creando un registro en **documentos del empleado** con el PDF firmado cuando ambas partes firman.
- El historial se versiona por **publicación para firma** (cada estado distinto enviado a firmar), no por cada edición intermedia sin publicar.
- Las instrucciones concatenadas provienen del campo `description` de cada actividad del catálogo (donde hoy se registran las instrucciones).

## Tareas observables
- [ ] "Publicar para firma" genera un PDF con membrete que muestra en el encabezado los datos del cliente y los datos básicos del empleado (nombre, cédula, celular y foto), seguido del cronograma + recomendaciones + instrucciones concatenadas de cada actividad, y lo guarda en el almacenamiento.
- [ ] Se generan dos enlaces independientes (cliente y empleado), copiables, que abren páginas públicas de firma sin inicio de sesión.
- [ ] El cliente firma aceptación y el empleado firma conocimiento, cada uno desde su enlace; el estado en la lista refleja el avance (pendiente / cliente / empleado / completado).
- [ ] Al completarse ambas firmas, el PDF queda registrado en los documentos del empleado.
- [ ] Al cambiar actividades u horarios y volver a publicar, se crea una nueva versión y las anteriores permanecen accesibles en el historial con su estado y descarga.
- [ ] La validación final (lint + build) pasa sin errores nuevos.

## Fuera de alcance
- Notificaciones automáticas por correo al generar los enlaces (los enlaces se copian para envío manual; el envío por correo no se incluye ahora).
- Firmas masivas o reasignación de tokens; cada versión publica un par de enlaces nuevos.
