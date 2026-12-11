# Plan: Facturación Electrónica DIAN (software propio) + Cartera + Pagos

## Resultado, alcance y exclusiones

Construir, dentro de la app existente, el **flujo comercial electrónico de punta a punta**: facturación electrónica de venta DIAN (software propio), cartera y pagos, reutilizando los módulos de **clientes/contratos** ya existentes como fuente de datos y sin duplicarlos.

El sistema completo del documento se entrega **por fases**. Este plan detalla la **Fase 1** (facturación + cartera + pagos) como primera entrega y primer preview; las fases 2–4 quedan como hoja de ruta.

**Dentro de Fase 1 (incluido):**
- Roles nuevos (aditivos, preservando los 5 actuales y todos los usuarios).
- Catálogos DIAN y tablas maestras de facturación con vigencia.
- Emisor, resoluciones de numeración, conceptos de facturación, impuestos/retenciones, intereses de mora.
- Motor de facturación electrónica propio en **modo simulado**: XML UBL 2.1, CUFE/CUDE/SoftwareSecurityCode, firma y transmisión simulada (respuestas DIAN simuladas).
- Módulo de facturación: prefactura → factura → validación (simulada) → entrega al cliente.
- Notas crédito y débito electrónicas.
- Cartera (estados de cuenta, edades, intereses diarios, estados de factura, acuerdos de pago, provisión, paz y salvo).
- Pagos (registro con comprobante, aplicación FIFO intereses→capital, recibo de caja, reversión).

**Excluido de Fase 1 (fases posteriores):**
- Módulo de costeo por cargo y la importación automática del costo desde costeo (Fase 2). En Fase 1 el **valor costo** de un concepto se digita/carga directo (lo permite la instrucción cuando no hay cargo asociado); la validación venta ≥ costo opera contra ese costo manual.
- Nómina electrónica DSPNE, homologación de conceptos y notas de ajuste (Fase 3).
- Cobranza, automatizaciones programadas (cálculo diario automático, facturación masiva automática), tableros y reportes nuevos (Fase 4). En Fase 1 el cálculo de intereses es bajo demanda desde la cartera.
- Transmisión **real** a la DIAN y firma XAdES real: requieren el **certificado digital (.p12) y las credenciales DIAN (Software ID, PIN, TestSetId)** del usuario, que se cargan al llegar a la habilitación. Hasta entonces el motor funciona en modo simulado.
- Portal del cliente y portal del trabajador (Fase 4).
- Recepción de facturas de proveedores y OCR de comprobantes (Fase 4).

## Decisiones de arquitectura

- **Motor DIAN en funciones backend (Deno/Enter Cloud)**, no en el navegador. El certificado de firma, el PIN del software y la clave técnica son **secretos** gestionados con el flujo de secretos de Enter Cloud; nunca van en código cliente ni en texto plano. Solo el Administrador accede a la configuración DIAN.
- **Modo simulado primero**: el motor genera XML y calcula CUFE/CUDE (SHA-384 vía Web Crypto, factible en Deno) y simula la respuesta de la DIAN, para que el flujo se vea completo sin credenciales reales. La firma XAdES-EPES real y la transmisión SOAP/WS-Security a los web services de la DIAN se activan al cargar el certificado y las credenciales en la habilitación.
- **Reutilización**: las facturas nacen de `client_contracts` + `client_contract_services` existentes; el cliente/emisor salen de `clients` y `company_profile`. No se duplican.
- **Inmutabilidad**: ningún documento validado (aun simulado) se edita ni elimina; la anulación es por nota crédito total.
- **Catálogos con vigencia**: se extiende el componente genérico de tablas maestras existente (`MasterCatalogPanel`) para soportar vigencia desde/hasta y bitácora, donde la norma lo exige (impuestos, tasas, conceptos). Los catálogos simples reusan el componente tal cual.

## Roles (migración aditiva)

Se agregan al enum `app_role`, **preservando** los 5 roles actuales y todos los usuarios: `gerencia`, `contador`, `costos`, `facturador`, `tesoreria`, `gestor_cobranza`, `aprobador_nomina`, `admin_maestras`. Cada uno recibe `role_modules` por defecto para los módulos nuevos. Los roles existentes conservan su acceso actual.

## Modelo de datos (Fase 1)

Nuevas tablas (con RLS por `company_id` y políticas de propiedad/rol):
- `cost_centers` (centros de costo; maestra compartida con fases futuras).
- `billing_concepts` (conceptos de facturación: código, descripción, grupo, unidad UN/ECE, código estándar, cuenta, IVA/INC, retenciones, cargo_id nullable, cost_value, min_margin, recurrente, estado, vigencia).
- `billing_concept_versions` (vigencia de concepto para no alterar históricos).
- `tax_rates` (IVA/INC/ICA/ReteFuente/ReteIVA/ReteICA con base mínima en UVT y tarifa, por vigencia).
- `dian_config` (configuración software propio por ambiente; PIN/clave técnica/certificado van como secretos, no aquí).
- `dian_resolutions` (resolución, prefijo, rango, vigencia, clave técnica, ambiente pruebas/producción/contingencia).
- `dian_sequence_counters` (consecutivos de archivo por tipo/año, tipo `000` software propio).
- `invoices` (facturas: prefijo+consecutivo, CUFE, IssueDate/Time, DueDate, InvoiceTypeCode, contract_id, client_id, resolution_id, ambiente, status, totals, rutas de XML/ZIP/PDF, respuesta DIAN).
- `invoice_lines` (concept_id, qty, unit_price, descuento, impuestos por línea, cost/margen internos).
- `invoice_allowance_charges` (descuentos/cargos con motivo maestro).
- `invoice_taxes` (totales por tributo/tarifa y retenciones informativas).
- `credit_notes` / `debit_notes` (referencian factura origen: número, CUFE, fecha; CUDE propio; concepto de corrección DIAN).
- `dian_documents` (estado y trazabilidad: generado, firmado, enviado, validado, rechazado, error comunicación, contingencia; reglas incumplidas; XML/ZIP/respuesta inmutables).
- `dian_events` (eventos RADIAN: 030/031/032/033/034).
- `interest_rates` (tasa bancaria corriente mensual, usura 1.5×, tasa moratoria aplicada).
- `client_billing_config` (check cobrar intereses, tasa pactada, días de gracia, lista de precios).
- `payments` (fecha, valor, medio, banco, referencia, cliente, comprobante_url).
- `payment_applications` (factura_id, valor a intereses, valor a capital).
- `cash_receipts` (recibo de caja numerado, consecutivo propio).
- `payment_reversals` (reversión con motivo, usuario, fecha; nunca borra).

Catálogos DIAN precargados (maestras): tipos de documento de identidad, tipos de persona, responsabilidades fiscales, regímenes, tributos, tipos de operación, medios y formas de pago, unidades de medida UN/ECE, motivos de descuento/cargo, conceptos de corrección NC/ND, monedas, países. (Departamentos/municipios DANE ya existen como `departments`/`cities`; se les añade el código DANE si falta.)

## Fase 1 — Entregables observables

- [ ] Roles nuevos visibles en el catálogo de roles/usuarios, sin alterar los 5 existentes ni los usuarios actuales.
- [ ] Pantalla "Configuración DIAN – Software propio" (solo Administrador): nombre del software, Software ID, ambiente (pruebas/producción), URLs, correo de recepción, y carga del certificado + PIN como secretos (no se muestran en texto plano).
- [ ] Maestra de resoluciones de numeración con alertas de vencimiento/agotamiento del rango y bloqueo de emisión si está vencida o agotada.
- [ ] Maestra de conceptos de facturación con IVA/INC/retenciones, costo manual, margen mínimo y precio sugerido; selección desde lista (no texto libre).
- [ ] Maestra de impuestos y retenciones con vigencia y UVT editable.
- [ ] Tabla de intereses de mora con tasa bancaria, usura (1.5×) y control que impide superar la usura.
- [ ] Formulario dinámico de factura construido desde maestras y conceptos del contrato: líneas, descuentos/cargos con motivo, observaciones, OC, anticipos; totales en tiempo real (subtotal, bases, impuestos por tarifa, retenciones informativas, total, valor en letras). Columnas internas costo/margen no se imprimen.
- [ ] Bloqueo de facturación de una línea por debajo de su costo, con mensaje de costo, valor, diferencia y margen (excepción solo Gerencia, justificada y auditada, desactivada por defecto).
- [ ] Motor simulado: genera XML UBL 2.1 con los campos del Anexo v1.9, calcula CUFE/SoftwareSecurityCode (SHA-384) y simula la validación DIAN (aceptado/rechazado con reglas).
- [ ] Flujo Borrador → Prefactura → Validada (simulada)/Rechazada → entrega al cliente por correo (ZIP + PDF) con registro de envío y reenvío manual. Las rechazadas muestran reglas, permiten corregir y reenviar sin consumir consecutivo.
- [ ] Notas crédito y débito con referencia a factura origen (número, CUFE, fecha), CUDE propio y afectación automática de cartera; anulación solo por nota crédito total.
- [ ] Cartera: estado de cuenta por cliente y contrato en tiempo real, edades por rangos maestros, intereses de mora diarios (solo si el check está activo y sin superar usura), estados de factura, acuerdos de pago con seguimiento, provisión por edades, paz y salvo y certificado de deuda en PDF.
- [ ] Pagos: registro con carga obligatoria de comprobante, aplicación automática FIFO (intereses luego capital), vista previa de distribución antes de confirmar, reasignación manual con permiso, excedente como saldo a favor, recibo de caja numerado y enviado por correo, y reversión con motivo y auditoría (nunca borra).
- [ ] Representación gráfica PDF de la factura con CUFE, QR, resolución, datos del emisor/adquirente e impuestos discriminados, **sin** mostrar costos ni márgenes.
- [ ] Auditoría inmutable de creación/modificación/aprobación/envío de cada documento; documentos validados no editables ni eliminables.

## Hoja de ruta (fases posteriores)

- **Fase 2 – Costeo:** maestra de cargos (amplía `job_positions` con salario base, tipo de salario, jornada, riesgo ARL, centro de costo, auxilio de transporte), conceptos de costeo, parámetros legales anuales (SMMLV, UVT, ARL, parafiscales, prestaciones; reutiliza `wage_rate_parameters`/`legal_parameters`), hoja de costeo por cargo con versiones por vigencia, costo estándar vs real. El valor costo de conceptos con cargo asociado pasa a importarse automáticamente del costeo.
- **Fase 3 – Nómina electrónica (DSPNE):** informe de brechas del módulo de nómina existente, campos faltantes en personal (tipo/subtipo trabajador, salario integral, alto riesgo pensión, municipio DANE, código interno), homologación de conceptos con la DIAN, consolidador mensual por trabajador, XML NominaIndividual + CUNE (simulado luego real), notas de ajuste (reemplazo/eliminación), transmisión (simulada luego real), asistente de habilitación de nómina, certificado 220 y base exógena 2276.
- **Fase 4 – Cobranza, automatizaciones, tableros, reportes:** cobranza preventiva y etapas, bitácora de gestiones, promesas, agenda del gestor, cumplimiento Ley 2300/2023 (bloqueo fuera de horario legal), reporte a centrales (Ley 1266), automatizaciones programadas (intereses diarios, facturación masiva, nómina electrónica mensual, recálculo anual), tableros en tiempo real, reportes exportables, portales del cliente y del trabajador, recepción de facturas de proveedores.

## Reglas de negocio y restricciones

- Venta unitaria neta ≥ costo × cantidad (bloqueo, salvo excepción Gerencia auditada).
- Intereses de mora solo si el check está activo; nunca superan la usura; cálculo diario sobre capital vencido sin IVA, con días de gracia.
- Pago aplica FIFO a la factura más antigua; dentro de cada factura, intereses primero y luego capital (orden parametrizable).
- Idempotencia DIAN: antes de reenviar se consulta estado por CUFE para no duplicar.
- Rechazos DIAN no consumen ni saltan consecutivo; reintentos solo ante errores de comunicación.
- Contingencia tipo 4 (caída DIAN): expedir sin validación y transmitir dentro de 48 h; tipo 3 con numeración de contingencia.
- Eventos RADIAN: 030/031/032/033 del adquirente; 034 aceptación tácita automática; un reclamo bloquea la factura en cartera.
- Ningún campo clasificable acepta texto libre: todo sale de maestras.

## Permisos, datos sensibles y auditoría

- Configuración DIAN, certificado, PIN y clave técnica: solo Administrador; todo cambio auditado.
- Costos y márgenes: ocultos para roles sin permiso y nunca en el PDF al cliente.
- Datos sensibles (certificado, PIN, salarios cuando llegue nómina) cifrados/secretos.
- `audit_logs` existente se reutiliza para todas las acciones de los nuevos módulos.

## Integraciones y costos

- **DIAN web services SOAP** (SendBillSync, SendBillAsync, GetStatus, GetNumberingRange, GetXmlByDocumentKey, SendEventUpdateStatus, SendTestSetAsync, SendNominaSync): transmisión real diferida a la habilitación; modo simulado en Fase 1. No implica costo de proveedor (software propio).
- **Correo**: reutiliza el servicio de email existente (Resend) para entrega al cliente y recibo de caja.
- **Pasarela de pago en línea (PSE)** y **OCR de comprobantes**: diferidos (Fase 4). En Fase 1 los pagos se registran manualmente con comprobante cargado.

## Limitaciones y supuestos

- En Fase 1 el motor DIAN opera en **modo simulado**; la firma XAdES real y la transmisión a producción requieren que el usuario aporte certificado (.p12) + Software ID + PIN + TestSetId al llegar a la habilitación.
- El valor costo es manual en Fase 1 (costeo es Fase 2); la regla venta ≥ costo opera contra ese costo.
- El cálculo de intereses es bajo demanda en Fase 1 (la automatización diaria es Fase 4).
- Se asume idioma único español (consistente con la app actual).

## Preview inicial

Primer preview (Fase 1, primera parte visible): pantalla de configuración DIAN (software propio, certificado como secreto), maestras de facturación (conceptos, impuestos, resoluciones, intereses), formulario dinámico de factura desde un contrato con totales en tiempo real y validación venta ≥ costo, emisión en modo simulado (XML + CUFE + respuesta DIAN simulada + PDF con QR), y la vista de cartera y registro de pagos. Lo que sigue: notas crédito/débito, acuerdos de pago, provisión, paz y salvo, recibo de caja y reversión.
