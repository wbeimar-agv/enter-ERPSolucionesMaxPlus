import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { useLocation } from "react-router-dom";
import { PublicWorkPlanSign } from "@/pages/PublicWorkPlanSign";

const NotFound = () => {
  const location = useLocation();
  const { t } = useTranslation();

  useEffect(() => {
    console.error(
      "404 Error: User attempted to access non-existent route:",
      location.pathname
    );
  }, [location.pathname]);

  // Fallback: si la ruta de firma de plan de trabajo llegó al catch-all (p. ej.
  // por una versión desplegada sin las rutas registradas), renderiza la página
  // de firma directamente en lugar del 404.
  const pathMatch = location.pathname.match(/^\/firma-plan-(cliente|empleado)\/(.+)$/);
  if (pathMatch) {
    return <PublicWorkPlanSign mode={pathMatch[1] as "client" | "employee"} />;
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-gray-100">
      <div className="text-center">
        <h1 className="mb-4 text-4xl font-bold">404</h1>
        <p className="mb-4 text-xl text-gray-600">{t("notFound.title")}</p>
        <a href="/" className="text-blue-500 underline hover:text-blue-700">
          {t("notFound.actions.backHome")}
        </a>
      </div>
    </div>
  );
};

export default NotFound;
