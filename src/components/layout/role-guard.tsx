import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import type { AppRole, ModuleKey } from "@/lib/types";
import { canViewSubmodule, hasCustomModuleConfig } from "@/lib/access";
import { Loader2 } from "lucide-react";

interface RoleGuardProps {
  allow: AppRole[];
  moduleKey?: ModuleKey;
  submoduleKey?: string;
  children: React.ReactNode;
}

const RoleGuard = ({ allow, moduleKey, submoduleKey, children }: RoleGuardProps) => {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  // Si el usuario tiene rol personalizado o perfil de acceso, la autoridad es
  // la configuración de módulos (canViewSubmodule). Si no, se usa el rol base.
  const useModuleConfig = hasCustomModuleConfig(profile);
  const roleAllowed = useModuleConfig || (profile ? allow.includes(profile.role) : false);
  if (!profile || !roleAllowed || !canViewSubmodule(profile, moduleKey, submoduleKey)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default RoleGuard;
