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
        // Cargar la configuración de módulos del rol (role_modules) para que el
        // sistema de permisos la use cuando el usuario no tiene perfil de acceso personal.
        const { data: roleMods } = await supabase
          .from("role_modules")
          .select("modules")
          .eq("role", (data as ProfileWithAccess).role)
          .maybeSingle();
        (data as ProfileWithAccess).role_modules_config = (roleMods?.modules as Record<string, unknown> | null) ?? null;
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
