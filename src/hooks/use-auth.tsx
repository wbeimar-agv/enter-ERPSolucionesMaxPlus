import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { ProfileWithAccess } from "@/lib/types";

interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: ProfileWithAccess | null;
  loading: boolean;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<ProfileWithAccess | null>(null);
  const [loading, setLoading] = useState(true);

  const loadProfile = async (userId: string, attempt = 0) => {
    try {
      const { data, error } = await supabase
        .from("profiles")
        .select("*, access_profile:access_profile_id(*)")
        .eq("id", userId)
        .maybeSingle();
      if (error) throw error;
      if (data) {
        // Cargar la configuración de módulos del rol: si el usuario tiene un
        // rol personalizado (role_id), ese toma prioridad; si no, se usa el
        // rol base (profiles.role) buscando en role_modules por su `role`.
        const profileData = data as ProfileWithAccess;
        const roleModQuery = profileData.role_id
          ? supabase.from("role_modules").select("modules, name").eq("id", profileData.role_id).maybeSingle()
          : supabase.from("role_modules").select("modules, name").eq("role", profileData.role).maybeSingle();
        const { data: roleMods } = await roleModQuery;
        profileData.role_modules_config = (roleMods?.modules as Record<string, unknown> | null) ?? null;
        if (roleMods?.name && profileData.role_id) {
          // Para roles personalizados, usar el nombre del rol personalizado
          profileData.role_display_name = roleMods.name;
        }
      }
      setProfile((data as ProfileWithAccess) ?? null);
    } catch (err) {
      // Transient network hiccups (e.g. "Failed to fetch") shouldn't leave the app stuck
      // without a profile — retry a couple of times before giving up.
      if (attempt < 2) {
        await new Promise((resolve) => setTimeout(resolve, 1000 * (attempt + 1)));
        return loadProfile(userId, attempt + 1);
      }
      console.error("No se pudo cargar el perfil", err);
    }
  };

  useEffect(() => {
    supabase.auth.onAuthStateChange((_event, newSession) => {
      setSession(newSession);
      setUser(newSession?.user ?? null);
      if (newSession?.user) {
        setTimeout(() => {
          loadProfile(newSession.user.id);
        }, 0);
      } else {
        setProfile(null);
      }
      setLoading(false);
    });

    supabase.auth.getSession().then(({ data: { session: existingSession } }) => {
      setSession(existingSession);
      setUser(existingSession?.user ?? null);
      if (existingSession?.user) {
        loadProfile(existingSession.user.id).finally(() => setLoading(false));
      } else {
        setLoading(false);
      }
    });
  }, []);

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    return { error: error?.message ?? null };
  };

  const signOut = async () => {
    await supabase.auth.signOut();
  };

  const refreshProfile = async () => {
    if (user) await loadProfile(user.id);
  };

  return (
    <AuthContext.Provider
      value={{ session, user, profile, loading, signIn, signOut, refreshProfile }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
