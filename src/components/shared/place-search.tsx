import { useEffect, useRef, useState } from "react";
import { Loader2, Search, MapPin } from "lucide-react";
import { searchPlaces, formatPlaceAddress, type PlaceResult } from "@/lib/geocode";

interface PlaceSearchProps {
  /** Sesga los resultados hacia una ubicación (p. ej. coordenadas actuales). */
  near?: { latitude: number; longitude: number };
  placeholder?: string;
  onSelect: (place: PlaceResult) => void;
}

/**
 * Caja de autocompletado de direcciones/lugares basada en Photon (OpenStreetMap).
 * Devuelve varios resultados clasificados y permite elegir el más preciso antes
 * de fijar el punto en el mapa. No requiere API key.
 */
export function PlaceSearch({ near, placeholder = "Buscar dirección, barrio o lugar…", onSelect }: PlaceSearchProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setResults([]);
      setLoading(false);
      setOpen(false);
      return;
    }
    setLoading(true);
    const t = window.setTimeout(async () => {
      abortRef.current?.abort();
      const ac = new AbortController();
      abortRef.current = ac;
      try {
        const r = await searchPlaces(q, { near, signal: ac.signal });
        setResults(r);
        setOpen(true);
      } catch {
        setResults([]);
      } finally {
        setLoading(false);
      }
    }, 400);
    return () => window.clearTimeout(t);
  }, [query, near]);

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const choose = (p: PlaceResult) => {
    onSelect(p);
    setQuery(formatPlaceAddress(p));
    setOpen(false);
  };

  return (
    <div ref={boxRef} className="relative">
      <div className="flex items-center gap-2 rounded-md border border-border bg-background px-2.5">
        <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
        <input
          className="h-9 flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          placeholder={placeholder}
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => {
            if (results.length) setOpen(true);
          }}
        />
        {loading && <Loader2 className="h-4 w-4 shrink-0 animate-spin text-muted-foreground" />}
      </div>
      {open && results.length > 0 && (
        <div className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-md border border-border bg-popover shadow-lg">
          {results.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => choose(r)}
              className="flex w-full items-start gap-2 px-3 py-2 text-left text-sm hover:bg-muted"
            >
              <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary" />
              <span className="flex flex-col">
                <span className="text-foreground">{r.name}</span>
                <span className="text-xs text-muted-foreground">{formatPlaceAddress(r)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
