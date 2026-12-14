import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { MasterCatalogPanel } from "@/components/master-data/master-catalog-panel";
import { InventoryCategoriesPanel } from "@/components/master-data/inventory-categories-panel";
import { InventoryItemTypesPanel } from "@/components/master-data/inventory-item-types-panel";
import { GarmentSizesPanel } from "@/components/master-data/garment-sizes-panel";
import { SocialSecurityProviderPanel } from "@/components/master-data/social-security-provider-panel";
import { ArlRisksPanel } from "@/components/master-data/arl-risks-panel";
import { JobPositionsPanel } from "@/components/master-data/job-positions-panel";
import { WageRatePanel } from "@/components/master-data/wage-rate-panel";
import { LegalParametersPanel } from "@/components/master-data/legal-parameters-panel";
import { PayrollPeriodSettingsPanel } from "@/components/master-data/payroll-period-settings-panel";
import { PayrollEventTypesPanel } from "@/components/master-data/payroll-event-types-panel";
import { ShiftTypesPanel } from "@/components/master-data/shift-types-panel";
import { ShiftScheduleTemplatesPanel } from "@/components/master-data/shift-schedule-templates-panel";
import { SpecialDatesPanel } from "@/components/master-data/special-dates-panel";
import { PaymentFormatFieldsPanel } from "@/components/master-data/payment-format-fields-panel";
import { CompanyProfilePanel } from "@/components/master-data/company-profile-panel";
import { ContractTypesPanel } from "@/components/master-data/contract-types-panel";
import { ContractTemplatesPanel } from "@/components/master-data/contract-templates-panel";
import { InterviewQuestionsPanel } from "@/components/master-data/interview-questions-panel";
import { InterviewTypesPanel } from "@/components/master-data/interview-types-panel";
import { LoyaltyTypesPanel } from "@/components/master-data/loyalty-types-panel";
import { LogbookTypesPanel } from "@/components/master-data/logbook-types-panel";
import { PermissionTypesPanel } from "@/components/master-data/permission-types-panel";
import { ServiceCostingPanel } from "@/components/master-data/service-costing-panel";
import { ServiceTypesPanel } from "@/components/master-data/service-types-panel";
import { AddonOptionsPanel } from "@/components/master-data/addon-options-panel";
import { ActivitiesPanel } from "@/components/master-data/activities-panel";
import { SchedulePanel } from "@/components/master-data/schedule-panel";
import { InductionTypesPanel } from "@/components/master-data/induction-types-panel";
import { InductionQuestionsPanel } from "@/components/master-data/induction-questions-panel";
import DianConfig from "@/pages/facturacion/DianConfig";
import HabilitacionDian from "@/pages/facturacion/HabilitacionDian";
import BillingConcepts from "@/pages/facturacion/BillingConcepts";
import { IcaRatesPanel } from "@/components/master-data/ica-rates-panel";
import {
  CAN_MANAGE_CLIENTS,
  CAN_MANAGE_INVENTORY,
  CAN_MANAGE_LOCATIONS,
  CAN_MANAGE_JOB_POSITIONS,
} from "@/lib/types";

const MasterData = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Tablas maestras</h1>
        <p className="text-sm text-muted-foreground">
          Catálogos usados en Empleados, Clientes, Contratos, Dotación y Facturación electrónica.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <Tabs defaultValue="seguridad-social">
            <TabsList className="flex-wrap">
              <TabsTrigger value="seguridad-social">Seguridad social</TabsTrigger>
              <TabsTrigger value="ubicacion">Ubicación</TabsTrigger>
              <TabsTrigger value="clientes">Clientes</TabsTrigger>
              <TabsTrigger value="cargos">Empleados</TabsTrigger>
              <TabsTrigger value="contratos">Contratos</TabsTrigger>
              <TabsTrigger value="inventario">Inventario</TabsTrigger>
              <TabsTrigger value="nomina">Nómina</TabsTrigger>
              <TabsTrigger value="entrevistas">Entrevista</TabsTrigger>
              <TabsTrigger value="sgsst">SGSST</TabsTrigger>
              <TabsTrigger value="facturacion">Facturación E.</TabsTrigger>
              <TabsTrigger value="mi-empresa">Mi empresa</TabsTrigger>
            </TabsList>

            <TabsContent value="seguridad-social" className="pt-4">
              <Tabs defaultValue="eps">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="eps">EPS</TabsTrigger>
                  <TabsTrigger value="pension">Fondo de pensión</TabsTrigger>
                  <TabsTrigger value="arl">ARL</TabsTrigger>
                  <TabsTrigger value="cesantias">Fondo de cesantías</TabsTrigger>
                  <TabsTrigger value="bienestar">Fondo de bienestar</TabsTrigger>
                </TabsList>
                <TabsContent value="eps" className="pt-4">
                  <SocialSecurityProviderPanel
                    table="eps_providers"
                    title="EPS"
                    description="Entidades Promotoras de Salud disponibles para asignar a los empleados."
                  />
                </TabsContent>
                <TabsContent value="pension" className="pt-4">
                  <SocialSecurityProviderPanel
                    table="pension_funds"
                    title="Fondo de pensión"
                    description="Administradoras de fondos de pensión (AFP) disponibles."
                  />
                </TabsContent>
                <TabsContent value="arl" className="space-y-6 pt-4">
                  <SocialSecurityProviderPanel
                    table="arl_providers"
                    title="ARL"
                    description="Administradoras de Riesgos Laborales disponibles."
                  />
                  <ArlRisksPanel />
                </TabsContent>
                <TabsContent value="cesantias" className="pt-4">
                  <SocialSecurityProviderPanel
                    table="severance_funds"
                    title="Fondo de cesantías"
                    description="Administradoras de cesantías disponibles."
                  />
                </TabsContent>
                <TabsContent value="bienestar" className="pt-4">
                  <SocialSecurityProviderPanel
                    table="wellness_funds"
                    title="Fondo de bienestar"
                    description="Cajas de compensación familiar / fondos de bienestar disponibles."
                  />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="ubicacion" className="pt-4">
              <Tabs defaultValue="departamentos">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="departamentos">Departamentos</TabsTrigger>
                  <TabsTrigger value="ciudades">Ciudades</TabsTrigger>
                  <TabsTrigger value="barrios">Barrios</TabsTrigger>
                </TabsList>
                <TabsContent value="departamentos" className="pt-4">
                  <MasterCatalogPanel
                    table="departments"
                    submoduleKey="ubicacion"
                    title="Departamentos"
                    description="Departamentos de Colombia usados en la ubicación de clientes."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_LOCATIONS}
                  />
                </TabsContent>
                <TabsContent value="ciudades" className="pt-4">
                  <MasterCatalogPanel
                    table="cities"
                    submoduleKey="ubicacion"
                    title="Ciudades"
                    description="Ciudades o municipios, agrupados por departamento. El porcentaje de ICA se usa en Facturación E. → ICA por municipio."
                    hasCode={false}
                    parent={{ table: "departments", fkField: "department_id", label: "Departamento" }}
                    extraFields={[{ key: "ica_pct", label: "ICA %", type: "number", default: "0", placeholder: "Ej. 0.8" }]}
                    allowedRoles={CAN_MANAGE_LOCATIONS}
                  />
                </TabsContent>
                <TabsContent value="barrios" className="pt-4">
                  <MasterCatalogPanel
                    table="neighborhoods"
                    submoduleKey="ubicacion"
                    title="Barrios"
                    description="Barrios o sectores, agrupados por ciudad."
                    hasCode={false}
                    parent={{ table: "cities", fkField: "city_id", label: "Ciudad" }}
                    allowedRoles={CAN_MANAGE_LOCATIONS}
                  />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="clientes" className="pt-4">
              <Tabs defaultValue="categoria-empresa">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="categoria-empresa">Categoría de empresa</TabsTrigger>
                  <TabsTrigger value="fidelizacion">Fidelización</TabsTrigger>
                </TabsList>
                <TabsContent value="categoria-empresa" className="pt-4">
                  <MasterCatalogPanel
                    table="client_business_types"
                    submoduleKey="clientes"
                    title="Categoría / tipo de empresa"
                    description="Clasificación del cliente según su tipo de empresa, seleccionable al crear un cliente."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_CLIENTS}
                  />
                </TabsContent>
                <TabsContent value="fidelizacion" className="pt-4">
                  <LoyaltyTypesPanel />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="cargos" className="pt-4">
              <Tabs defaultValue="lista-cargos">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="lista-cargos">Cargos</TabsTrigger>
                  <TabsTrigger value="areas">Áreas</TabsTrigger>
                  <TabsTrigger value="permisos">Permisos</TabsTrigger>
                  <TabsTrigger value="solicitudes-personal">Solicitudes de personal</TabsTrigger>
                  <TabsTrigger value="entidades-bancarias">Entidades bancarias</TabsTrigger>
                  <TabsTrigger value="tipos-identificacion">Tipos de identificación</TabsTrigger>
                  <TabsTrigger value="tipos-documento">Tipos de documento</TabsTrigger>
                </TabsList>
                <TabsContent value="lista-cargos" className="pt-4">
                  <JobPositionsPanel />
                </TabsContent>
                <TabsContent value="areas" className="pt-4">
                  <MasterCatalogPanel
                    table="areas"
                    submoduleKey="empleados"
                    title="Áreas / dependencias"
                    description="Áreas o dependencias de la organización, asignables a los cargos."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_JOB_POSITIONS}
                  />
                </TabsContent>
                <TabsContent value="permisos" className="pt-4">
                  <PermissionTypesPanel />
                </TabsContent>
                <TabsContent value="solicitudes-personal" className="pt-4">
                  <MasterCatalogPanel
                    table="personnel_request_types"
                    submoduleKey="empleados"
                    title="Tipos de solicitud"
                    description="Tipos de solicitud de personal disponibles al radicar una solicitud (ej. Reemplazo, Vacante nueva, Incremento de dotación)."
                    hasCode={false}
                  />
                </TabsContent>
                <TabsContent value="entidades-bancarias" className="pt-4">
                  <MasterCatalogPanel
                    table="bank_entities"
                    submoduleKey="empleados"
                    title="Entidades bancarias"
                    description="Bancos disponibles para asignar como banco de pago a los empleados. Incluye código ACH."
                    hasCode={true}
                  />
                </TabsContent>
                <TabsContent value="tipos-identificacion" className="pt-4">
                  <MasterCatalogPanel
                    table="document_types"
                    submoduleKey="empleados"
                    title="Tipos de identificación"
                    description="Tipos de documento de identidad del empleado (ej. Cédula, Cédula de extranjería, NIT, Tarjeta de Identidad, Pasaporte)."
                    hasCode={true}
                  />
                </TabsContent>
                <TabsContent value="tipos-documento" className="pt-4">
                  <MasterCatalogPanel
                    table="employee_document_types"
                    submoduleKey="empleados"
                    title="Tipo de documento"
                    description="Tipos de documento soporte que se pueden cargar a la hoja de vida del empleado (ej. Cédula, Contrato, Certificado, Referencias)."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_JOB_POSITIONS}
                  />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="contratos" className="pt-4">
              <Tabs defaultValue="tipos-contrato">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="tipos-contrato">Tipos de contrato</TabsTrigger>
                  <TabsTrigger value="plantillas">Plantillas de contrato</TabsTrigger>
                  <TabsTrigger value="valores-agregados">Valores agregados</TabsTrigger>
                  <TabsTrigger value="tiempo-asignacion">Tiempo de asignación</TabsTrigger>
                  <TabsTrigger value="tipos-servicio">Tipos de servicio</TabsTrigger>
                  <TabsTrigger value="costeo">Costeo</TabsTrigger>
                </TabsList>
                <TabsContent value="tipos-contrato" className="pt-4">
                  <ContractTypesPanel />
                </TabsContent>
                <TabsContent value="plantillas" className="pt-4">
                  <ContractTemplatesPanel />
                </TabsContent>
                <TabsContent value="valores-agregados" className="pt-4">
                  <AddonOptionsPanel />
                </TabsContent>
                <TabsContent value="tiempo-asignacion" className="pt-4">
                  <MasterCatalogPanel
                    table="addon_durations"
                    submoduleKey="contratos"
                    title="Tiempo de asignación"
                    description="Duraciones parametrizables para los valores agregados (ej. 3 meses, 6 meses, Indefinido)."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_CLIENTS}
                  />
                </TabsContent>
                <TabsContent value="tipos-servicio" className="pt-4">
                  <ServiceTypesPanel />
                </TabsContent>
                <TabsContent value="costeo" className="pt-4">
                  <ServiceCostingPanel />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="inventario" className="pt-4">
              <Tabs defaultValue="categorias">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="categorias">Categoría</TabsTrigger>
                  <TabsTrigger value="tipos">Tipo</TabsTrigger>
                  <TabsTrigger value="tipos-bitacora">Tipos de bitácora</TabsTrigger>
                  <TabsTrigger value="responsables">Responsable</TabsTrigger>
                  <TabsTrigger value="tallas">Talla/Referencia</TabsTrigger>
                  <TabsTrigger value="novedades-dotacion">Novedades de dotación</TabsTrigger>
                </TabsList>
                <TabsContent value="categorias" className="pt-4">
                  <InventoryCategoriesPanel moduleKey="tablas_maestras" submoduleKey="inventario" />
                </TabsContent>
                <TabsContent value="tipos" className="pt-4">
                  <InventoryItemTypesPanel moduleKey="tablas_maestras" submoduleKey="inventario" />
                </TabsContent>
                <TabsContent value="tipos-bitacora" className="pt-4">
                  <LogbookTypesPanel moduleKey="tablas_maestras" submoduleKey="inventario" />
                </TabsContent>
                <TabsContent value="responsables" className="pt-4">
                  <MasterCatalogPanel
                    table="inventory_responsibles"
                    submoduleKey="inventario"
                    title="Responsable de inventario"
                    description="Persona o área encargada de custodiar el inventario."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_INVENTORY}
                  />
                </TabsContent>
                <TabsContent value="tallas" className="pt-4">
                  <GarmentSizesPanel moduleKey="tablas_maestras" submoduleKey="inventario" />
                </TabsContent>
                <TabsContent value="novedades-dotacion" className="pt-4">
                  <MasterCatalogPanel
                    table="uniform_issue_types"
                    submoduleKey="inventario"
                    title="Novedades de dotación"
                    description="Motivos para registrar entregas manuales/adicionales (ej. Daño, Pérdida, Cambio de talla)."
                    hasCode={false}
                    allowedRoles={CAN_MANAGE_INVENTORY}
                  />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="nomina" className="pt-4">
              <Tabs defaultValue="tarifas">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="tarifas">Tarifas</TabsTrigger>
                  <TabsTrigger value="jornadas">Jornadas</TabsTrigger>
                  <TabsTrigger value="tipos-novedad">Tipos de novedad</TabsTrigger>
                  <TabsTrigger value="tipos-turno">Tipos de turno</TabsTrigger>
                  <TabsTrigger value="plantillas-turno">Plantillas de turno</TabsTrigger>
                  <TabsTrigger value="plan-trabajo">Plan de trabajo</TabsTrigger>
                  <TabsTrigger value="dias-especiales">Días especiales</TabsTrigger>
                  <TabsTrigger value="formatos-pago">Formatos de pago</TabsTrigger>
                  <TabsTrigger value="parametros-legales">Parámetros legales</TabsTrigger>
                </TabsList>
                <TabsContent value="tarifas" className="pt-4">
                  <WageRatePanel />
                </TabsContent>
                <TabsContent value="jornadas" className="pt-4">
                  <PayrollPeriodSettingsPanel />
                </TabsContent>
                <TabsContent value="tipos-novedad" className="pt-4">
                  <PayrollEventTypesPanel />
                </TabsContent>
                <TabsContent value="tipos-turno" className="pt-4">
                  <ShiftTypesPanel />
                </TabsContent>
                <TabsContent value="plantillas-turno" className="pt-4">
                  <ShiftScheduleTemplatesPanel />
                </TabsContent>
                <TabsContent value="plan-trabajo" className="pt-4">
                  <Tabs defaultValue="actividades">
                    <TabsList className="flex-wrap">
                      <TabsTrigger value="actividades">Actividades</TabsTrigger>
                      <TabsTrigger value="cronograma">Cronograma</TabsTrigger>
                    </TabsList>
                    <TabsContent value="actividades" className="pt-4">
                      <ActivitiesPanel submoduleKey="nomina" />
                    </TabsContent>
                    <TabsContent value="cronograma" className="pt-4">
                      <SchedulePanel submoduleKey="nomina" />
                    </TabsContent>
                  </Tabs>
                </TabsContent>
                <TabsContent value="dias-especiales" className="pt-4">
                  <SpecialDatesPanel />
                </TabsContent>
                <TabsContent value="formatos-pago" className="pt-4">
                  <PaymentFormatFieldsPanel moduleKey="tablas_maestras" submoduleKey="nomina" />
                </TabsContent>
                <TabsContent value="parametros-legales" className="pt-4">
                  <LegalParametersPanel />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="entrevistas" className="pt-4">
              <Tabs defaultValue="tipos-entrevista">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="tipos-entrevista">Tipo de entrevista</TabsTrigger>
                  <TabsTrigger value="banco-preguntas">Banco de preguntas</TabsTrigger>
                </TabsList>
                <TabsContent value="tipos-entrevista" className="pt-4">
                  <InterviewTypesPanel />
                </TabsContent>
                <TabsContent value="banco-preguntas" className="pt-4">
                  <InterviewQuestionsPanel />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="sgsst" className="pt-4">
              <Tabs defaultValue="tipos-induccion">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="tipos-induccion">Tipos de inducción</TabsTrigger>
                  <TabsTrigger value="preguntas-induccion">Preguntas de inducción</TabsTrigger>
                </TabsList>
                <TabsContent value="tipos-induccion" className="pt-4">
                  <InductionTypesPanel />
                </TabsContent>
                <TabsContent value="preguntas-induccion" className="pt-4">
                  <InductionQuestionsPanel />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="facturacion" className="pt-4">
              <Tabs defaultValue="conceptos-fact">
                <TabsList className="flex-wrap">
                  <TabsTrigger value="conceptos-fact">Conceptos e impuestos</TabsTrigger>
                  <TabsTrigger value="ica-municipio">ICA por municipio</TabsTrigger>
                  <TabsTrigger value="config-dian">Configuración DIAN</TabsTrigger>
                  <TabsTrigger value="habilitacion">Habilitación DIAN</TabsTrigger>
                </TabsList>
                <TabsContent value="conceptos-fact" className="pt-4">
                  <BillingConcepts />
                </TabsContent>
                <TabsContent value="ica-municipio" className="pt-4">
                  <IcaRatesPanel />
                </TabsContent>
                <TabsContent value="config-dian" className="pt-4">
                  <DianConfig />
                </TabsContent>
                <TabsContent value="habilitacion" className="pt-4">
                  <HabilitacionDian />
                </TabsContent>
              </Tabs>
            </TabsContent>

            <TabsContent value="mi-empresa" className="pt-4">
              <CompanyProfilePanel />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default MasterData;
