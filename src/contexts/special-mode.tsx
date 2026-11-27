import { createContext, useContext, type ReactNode } from "react";

/**
 * Contexto que indica si la página actual se está renderizando en modo
 * "Empresas especial". Cuando es true, las consultas de empleados/clientes se
 * filtran para mostrar solo los marcados con is_special=true. Cuando es false
 * (modo normal), se filtran para excluir los especiales (is_special=false).
 *
 * Esto permite reutilizar las mismas páginas para ambos módulos, cambiando solo
 * el alcance de los datos.
 */
const SpecialModeContext = createContext(false);

export function SpecialModeProvider({ children }: { children: ReactNode }) {
  return <SpecialModeContext.Provider value={true}>{children}</SpecialModeContext.Provider>;
}

/** Devuelve true si la página está en modo "Empresas especial". */
export function useSpecialMode(): boolean {
  return useContext(SpecialModeContext);
}
