 import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createBrowserRouter, RouterProvider } from "react-router-dom";
import { AuthProvider } from "@/hooks/use-auth";
import { routers } from "./router";

// Las páginas públicas de firma (plan de trabajo, dotación, contratos, etc.)
// usan enlaces con hash (#/firma-...) para garantizar que el host estático
// sirva index.html. Aquí convertimos el hash a una ruta real antes de que
// arranque el enrutador, para que createBrowserRouter la resuelva normalmente.
const hash = window.location.hash;
if (hash.startsWith("#/")) {
  const hashPath = hash.substring(1);
  window.history.replaceState(null, "", hashPath);
}

const queryClient = new QueryClient();

const App = () => {
  const router = createBrowserRouter(routers);
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <Sonner />
          <RouterProvider router={router} />
        </TooltipProvider>
      </AuthProvider>
    </QueryClientProvider>
  );
};

export default App;
