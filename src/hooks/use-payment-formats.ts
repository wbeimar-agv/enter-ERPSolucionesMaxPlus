import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import type { PaymentFormatRow } from "@/lib/payment-formats";

/**
 * Carga los formatos de pago bancario de la empresa desde `payment_formats`.
 * Incluye los formatos built-in (Bancolombia, AV Villas) y los creados por el admin.
 */
export function usePaymentFormats() {
  const [formats, setFormats] = useState<PaymentFormatRow[]>([]);
  const [loading, setLoading] = useState(true);

  const reload = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase
      .from("payment_formats")
      .select("*")
      .order("label", { ascending: true });
    if (!error) {
      setFormats((data ?? []) as PaymentFormatRow[]);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    reload();
  }, [reload]);

  return { formats, loading, reload };
}
