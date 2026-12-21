import { Calendar, Filter } from "lucide-react";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import type { AnalyticsFilters } from "@/lib/gerencial-types";
import { PERIOD_OPTIONS } from "@/lib/gerencial-period";
import { SERVICE_TYPE_LABELS } from "@/lib/gerencial-types";
import type { Client, JobPosition } from "@/lib/types";

interface FilterBarProps {
  filters: AnalyticsFilters;
  onChange: (f: AnalyticsFilters) => void;
  clients: Client[];
  jobPositions: JobPosition[];
  supervisors: Array<{ id: string; name: string }>;
}

export default function FilterBar({ filters, onChange, clients, jobPositions, supervisors }: FilterBarProps) {
  const set = <K extends keyof AnalyticsFilters>(key: K, value: AnalyticsFilters[K]) =>
    onChange({ ...filters, [key]: value });

  return (
    <Card>
      <CardContent className="flex flex-wrap items-end gap-3 p-3">
        <div className="flex items-center gap-1.5 text-sm font-medium text-muted-foreground">
          <Filter className="h-4 w-4" />
          Filtros
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Periodo</Label>
          <Select value={filters.period} onValueChange={(v) => set("period", v as AnalyticsFilters["period"])}>
            <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PERIOD_OPTIONS.map((p) => (
                <SelectItem key={p.value} value={p.value}>{p.label}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Fecha de referencia</Label>
          <div className="relative">
            <Calendar className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              type="date"
              value={filters.refDate}
              onChange={(e) => set("refDate", e.target.value)}
              className="w-44 pl-8"
            />
          </div>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Cliente</Label>
          <Select value={filters.clientId} onValueChange={(v) => set("clientId", v)}>
            <SelectTrigger className="w-48"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {clients.map((c) => (
                <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Tipo de servicio</Label>
          <Select value={filters.serviceType} onValueChange={(v) => set("serviceType", v)}>
            <SelectTrigger className="w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {Object.entries(SERVICE_TYPE_LABELS).map(([k, v]) => (
                <SelectItem key={k} value={k}>{v}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Supervisor</Label>
          <Select value={filters.supervisorId} onValueChange={(v) => set("supervisorId", v)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {supervisors.map((s) => (
                <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-1">
          <Label className="text-xs">Cargo</Label>
          <Select value={filters.jobPositionId} onValueChange={(v) => set("jobPositionId", v)}>
            <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              {jobPositions.map((j) => (
                <SelectItem key={j.id} value={j.id}>{j.name}</SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </CardContent>
    </Card>
  );
}
