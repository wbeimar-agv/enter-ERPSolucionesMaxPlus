import { useEffect, useState } from "react";
import { Download, Smartphone, Share } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const isStandalone = (): boolean => {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
};

const isIOS = (): boolean => {
  if (typeof navigator === "undefined") return false;
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) &&
    !(window as unknown as { MSStream?: unknown }).MSStream
  );
};

interface PwaInstallCardProps {
  variant?: "tinted" | "plain";
}

const PwaInstallCard = ({ variant = "tinted" }: PwaInstallCardProps) => {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);

  useEffect(() => {
    if (isStandalone()) {
      setInstalled(true);
      return;
    }
    const promptHandler = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const installedHandler = () => {
      setDeferredPrompt(null);
      setInstalled(true);
    };
    window.addEventListener("beforeinstallprompt", promptHandler);
    window.addEventListener("appinstalled", installedHandler);
    return () => {
      window.removeEventListener("beforeinstallprompt", promptHandler);
      window.removeEventListener("appinstalled", installedHandler);
    };
  }, []);

  const handleInstall = async () => {
    if (!deferredPrompt) return;
    await deferredPrompt.prompt();
    const choice = await deferredPrompt.userChoice;
    if (choice.outcome === "accepted") {
      setInstalled(true);
    }
    setDeferredPrompt(null);
  };

  if (installed) {
    return null;
  }

  const canInstall = !!deferredPrompt;
  const ios = isIOS();
  const cardClass =
    variant === "plain" ? "border-sidebar-border bg-card" : "border-primary/25 bg-primary/5";

  return (
    <Card className={cardClass}>
      <CardHeader className="flex flex-row items-center gap-3 space-y-0">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
          <Download className="h-5 w-5" />
        </div>
        <div className="space-y-0.5">
          <CardTitle className="text-base">Instalar aplicación</CardTitle>
          <CardDescription>
            Accede más rápido y úsala como una app nativa en tu dispositivo.
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {canInstall ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm text-muted-foreground">
              Toca para instalar la app en tu pantalla de inicio.
            </p>
            <Button onClick={handleInstall} className="sm:self-end">
              <Download className="mr-2 h-4 w-4" />
              Instalar app
            </Button>
          </div>
        ) : ios ? (
          <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 text-sm">
            <Share className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p className="text-muted-foreground">
              En iPhone/iPad: toca el botón <span className="font-medium text-foreground">Compartir</span>{" "}
              y selecciona <span className="font-medium text-foreground">Añadir a pantalla de inicio</span>.
            </p>
          </div>
        ) : (
          <div className="flex items-start gap-3 rounded-lg border border-border bg-card p-3 text-sm">
            <Smartphone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
            <p className="text-muted-foreground">
              En Android: abre el menú del navegador{" "}
              <span className="font-medium text-foreground">⋮</span> y elige{" "}
              <span className="font-medium text-foreground">Instalar aplicación</span>.
            </p>
          </div>
        )}
      </CardContent>
    </Card>
  );
};

export default PwaInstallCard;
