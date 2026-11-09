import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";

const initialsOf = (name: string) =>
  name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join("");

interface EmployeeAvatarProps {
  name: string;
  photoUrl?: string | null;
  /** Texto secundario bajo el nombre (documento, cargo, cliente, etc.). */
  subtitle?: string | null;
  size?: "sm" | "md";
}

/**
 * Avatar del empleado (foto o iniciales) + nombre + subtítulo opcional.
 * Uso estándar para cualquier lista/tabla que muestre empleados, igual que la
 * vista de detalle del empleado.
 */
export function EmployeeAvatar({ name, photoUrl, subtitle, size = "sm" }: EmployeeAvatarProps) {
  const dim = size === "md" ? "h-10 w-10" : "h-8 w-8";
  return (
    <div className="flex items-center gap-2">
      <Avatar className={`${dim} shrink-0`}>
        {photoUrl && <AvatarImage src={photoUrl} alt={name} />}
        <AvatarFallback className="bg-muted text-xs text-muted-foreground">
          {initialsOf(name) || "?"}
        </AvatarFallback>
      </Avatar>
      <div className="flex min-w-0 flex-col leading-tight">
        <span className="truncate font-medium text-foreground">{name}</span>
        {subtitle && <span className="truncate text-[11px] font-normal text-muted-foreground">{subtitle}</span>}
      </div>
    </div>
  );
}
