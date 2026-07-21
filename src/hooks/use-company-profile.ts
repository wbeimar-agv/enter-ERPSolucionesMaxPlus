import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { CompanyProfile } from "@/lib/types";

/** Fetches the current company's profile (logo, legal name, contact info) for use in PDFs, etc. */
export function useCompanyProfile() {
  const [profile, setProfile] = useState<CompanyProfile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase
      .from("company_profile")
      .select("*")
      .maybeSingle()
      .then(({ data }) => {
        setProfile(data ?? null);
        setLoading(false);
      });
  }, []);

  return { companyProfile: profile, loading };
}
