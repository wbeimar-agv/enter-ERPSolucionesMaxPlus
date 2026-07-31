import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import type { AppRole, ModuleKey } from "@/lib/types";
import { canViewSubmodule } from "@/lib/access";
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

  if (!profile || !allow.includes(profile.role) || !canViewSubmodule(profile, moduleKey, submoduleKey)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default RoleGuard;
