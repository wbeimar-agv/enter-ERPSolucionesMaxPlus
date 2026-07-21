import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent } from "@/components/ui/card";
import { MasterCatalogPanel } from "@/components/master-data/master-catalog-panel";

const MasterData = () => {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground">Tablas maestras</h1>
        <p className="text-sm text-muted-foreground">
          Catálogos de EPS, fondos de pensión, ARL, fondos de cesantías y fondos de bienestar,
          usados en el formulario de empleados.
        </p>
      </div>

      <Card>
        <CardContent className="p-6">
          <Tabs defaultValue="eps">
            <TabsList className="flex-wrap">
              <TabsTrigger value="eps">EPS</TabsTrigger>
              <TabsTrigger value="pension">Fondo de pensión</TabsTrigger>
              <TabsTrigger value="arl">ARL</TabsTrigger>
              <TabsTrigger value="cesantias">Fondo de cesantías</TabsTrigger>
              <TabsTrigger value="bienestar">Fondo de bienestar</TabsTrigger>
            </TabsList>
            <TabsContent value="eps" className="pt-4">
              <MasterCatalogPanel
                table="eps_providers"
                title="EPS"
                description="Entidades Promotoras de Salud disponibles para asignar a los empleados."
              />
            </TabsContent>
            <TabsContent value="pension" className="pt-4">
              <MasterCatalogPanel
                table="pension_funds"
                title="Fondo de pensión"
                description="Administradoras de fondos de pensión (AFP) disponibles."
              />
            </TabsContent>
            <TabsContent value="arl" className="pt-4">
              <MasterCatalogPanel
                table="arl_providers"
                title="ARL"
                description="Administradoras de Riesgos Laborales disponibles."
              />
            </TabsContent>
            <TabsContent value="cesantias" className="pt-4">
              <MasterCatalogPanel
                table="severance_funds"
                title="Fondo de cesantías"
                description="Administradoras de cesantías disponibles."
              />
            </TabsContent>
            <TabsContent value="bienestar" className="pt-4">
              <MasterCatalogPanel
                table="wellness_funds"
                title="Fondo de bienestar"
                description="Cajas de compensación familiar / fondos de bienestar disponibles."
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default MasterData;
