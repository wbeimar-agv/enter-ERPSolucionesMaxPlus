import { Navigate } from "react-router-dom";
import { useAuth } from "@/hooks/use-auth";
import type { AppRole } from "@/lib/types";
import { Loader2 } from "lucide-react";

interface RoleGuardProps {
  allow: AppRole[];
  children: React.ReactNode;
}

const RoleGuard = ({ allow, children }: RoleGuardProps) => {
  const { profile, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex h-full w-full items-center justify-center py-24">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!profile || !allow.includes(profile.role)) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
};

export default RoleGuard;
