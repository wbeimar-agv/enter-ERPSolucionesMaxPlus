import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, type AppRole } from "@/lib/types";

const ROLE_ORDER: AppRole[] = ["admin", "director_operativo", "coordinador_rrhh", "supervisor", "empleado"];

export function RolesPanel() {
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Roles disponibles en el sistema. Son fijos y no se pueden crear ni eliminar; para afinar el
        acceso de un usuario dentro de su rol, usa un Perfil de acceso en la pestaña correspondiente.
      </p>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Rol</TableHead>
            <TableHead>Alcance de acceso</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {ROLE_ORDER.map((role) => (
            <TableRow key={role}>
              <TableCell className="font-medium">{ROLE_LABELS[role]}</TableCell>
              <TableCell className="text-sm text-muted-foreground">{ROLE_DESCRIPTIONS[role]}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
