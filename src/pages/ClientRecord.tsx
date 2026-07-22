import { useEffect, useMemo, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  ArrowLeft,
  Loader2,
  Mail,
  Phone,
  Building2,
  MapPin,
} from "lucide-react";
import {
  CONTRACT_STATUS_LABELS,
  QUOTE_STATUS_LABELS,
  type Client,
  type ClientContract,
  type ClientContractService,
  type ClientSite,
  type Quote,
  type ServiceType,
} from "@/lib/types";

const STATUS_BADGE: Record<string, "success" | "warning" | "secondary" | "destructive"> = {
  borrador: "secondary",
  enviada: "warning",
  aprobada: "success",
  rechazada: "destructive",
  convertida: "success",
};

const ClientRecord = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  useAuth();
  const [loading, setLoading] = useState(true);
  const [client, setClient] = useState<Client | null>(null);
  const [sites, setSites] = useState<ClientSite[]>([]);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [contracts, setContracts] = useState<ClientContract[]>([]);
  const [contractServices, setContractServices] = useState<ClientContractService[]>([]);
  const [serviceTypes, setServiceTypes] = useState<ServiceType[]>([]);

  const serviceTypesMap = useMemo(() => new Map(serviceTypes.map((s) => [s.id, s.name])), [serviceTypes]);
  const contractServicesByContract = useMemo(() => {
    const map = new Map<string, ClientContractService[]>();
    for (const row of contractServices) {
      const list = map.get(row.contract_id) ?? [];
      list.push(row);
      map.set(row.contract_id, list);
    }
    return map;
  }, [contractServices]);

  const load = async () => {
    if (!id) return;
    setLoading(true);
    const [clientRes, sitesRes, quotesRes, contractsRes, serviceTypesRes] = await Promise.all([
      supabase.from("clients").select("*").eq("id", id).maybeSingle(),
      supabase.from("client_sites").select("*").eq("client_id", id).order("name"),
      supabase.from("quotes").select("*").eq("client_id", id).order("created_at", { ascending: false }),
      supabase.from("client_contracts").select("*").eq("client_id", id).order("start_date", { ascending: false }),
      supabase.from("service_types").select("*"),
    ]);
    if (clientRes.error || !clientRes.data) {
      toast.error("No se pudo cargar el cliente", { description: clientRes.error?.message });
    } else {
      setClient(clientRes.data);
    }
    setSites(sitesRes.data ?? []);
    setQuotes(quotesRes.data ?? []);
    setContracts(contractsRes.data ?? []);
    setServiceTypes(serviceTypesRes.data ?? []);

    const contractIds = (contractsRes.data ?? []).map((c) => c.id);
    if (contractIds.length > 0) {
      const { data: servicesData } = await supabase
        .from("client_contract_services")
        .select("*")
        .in("contract_id", contractIds);
      setContractServices(servicesData ?? []);
    } else {
      setContractServices([]);
    }
    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (loading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!client) {
    return (
      <div className="py-24 text-center text-sm text-muted-foreground">
        No se encontró el cliente solicitado.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2" onClick={() => navigate("/clientes")}>
          <ArrowLeft className="h-4 w-4" />
          Volver a clientes
        </Button>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="font-display text-2xl">{client.name}</CardTitle>
            <p className="text-sm text-muted-foreground">Hoja de vida del cliente</p>
          </div>
          <Badge variant={client.status === "activo" ? "success" : "secondary"} className="w-fit">
            {client.status === "activo" ? "Activo" : "Inactivo"}
          </Badge>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Building2 className="h-4 w-4" /> NIT: {client.nit || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Phone className="h-4 w-4" /> {client.contact_mobile || client.contact_phone || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Mail className="h-4 w-4" /> {client.contact_email || "—"}
          </div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <MapPin className="h-4 w-4" /> {client.address || "—"}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardContent className="p-6">
          <Tabs defaultValue="sedes">
            <TabsList className="flex-wrap">
              <TabsTrigger value="sedes">Sedes</TabsTrigger>
              <TabsTrigger value="cotizaciones">Cotizaciones</TabsTrigger>
              <TabsTrigger value="contratos">Contratos</TabsTrigger>
            </TabsList>

            <TabsContent value="sedes" className="pt-4">
              {sites.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin sedes registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Nombre</TableHead>
                      <TableHead>Dirección</TableHead>
                      <TableHead>Ciudad</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {sites.map((s) => (
                      <TableRow key={s.id}>
                        <TableCell className="font-medium">{s.name}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{s.address ?? "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{s.city ?? "—"}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="cotizaciones" className="pt-4">
              {quotes.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin cotizaciones registradas.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N.º cotización</TableHead>
                      <TableHead>Fecha</TableHead>
                      <TableHead>Tarifa mensual</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {quotes.map((q) => (
                      <TableRow
                        key={q.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/cotizaciones/${q.id}`)}
                      >
                        <TableCell className="font-medium">{q.quote_number || "Sin número"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{q.issue_date}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">
                          {q.monthly_rate != null ? `$ ${q.monthly_rate.toLocaleString("es-CO")}` : "—"}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_BADGE[q.status] ?? "secondary"}>
                            {QUOTE_STATUS_LABELS[q.status] ?? q.status}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              )}
            </TabsContent>

            <TabsContent value="contratos" className="pt-4">
              {contracts.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">Sin contratos registrados.</p>
              ) : (
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>N.º contrato</TableHead>
                      <TableHead>Servicios</TableHead>
                      <TableHead>Vigencia</TableHead>
                      <TableHead>Estado</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {contracts.map((c) => {
                      const services = contractServicesByContract.get(c.id) ?? [];
                      const servicesLabel = services
                        .map((s) => `${serviceTypesMap.get(s.service_type_id) ?? "—"} (${s.staff_count})`)
                        .join(", ");
                      return (
                        <TableRow key={c.id}>
                          <TableCell className="font-medium">{c.contract_number || "Sin número"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">{servicesLabel || "—"}</TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {c.start_date} {c.end_date ? `→ ${c.end_date}` : ""}
                          </TableCell>
                          <TableCell>
                            <Badge variant={c.status === "vigente" ? "success" : "secondary"}>
                              {CONTRACT_STATUS_LABELS[c.status]}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>
    </div>
  );
};

export default ClientRecord;
