import Link from "next/link";
import { Button } from "@/components/ui/button";
import { BackNavLink } from "@/components/navigation/BackNav";
import { InstallTutorialCard } from "@/components/install-app/InstallTutorialCard";
import { InstallTutorialsMobileCarousel } from "@/components/install-app/InstallTutorialsMobileCarousel";
import { landingPanelLeadClass } from "@/components/landing/landing-panel-styles";
import { INSTALL_TUTORIALS } from "@/lib/app-install-tutorials";
import { cn } from "@/lib/utils";

export default function ComoBaixarAppPage() {
  return (
    <div className="min-h-screen bg-background text-foreground ">
      <header className="border-b border-border bg-card/80 px-4 py-4 backdrop-blur dark:bg-card/80">
        <div className="container mx-auto flex max-w-5xl items-center justify-between gap-4">
          <BackNavLink href="/" />
          <Link href="/register">
            <Button className="bg-primary font-semibold hover:bg-primary/90">
              Criar conta grátis
            </Button>
          </Link>
        </div>
      </header>

      <div className="container mx-auto max-w-5xl px-4 py-10">
        <div className="mb-10 text-center">
          <h1 className="mb-2 text-3xl font-bold text-foreground">
            Como baixar o app
          </h1>
          <p className={cn(landingPanelLeadClass, "max-w-2xl")}>
            Escolha seu dispositivo e assista ao tutorial. O AI.Evolui funciona no navegador e pode ser
            instalado como aplicativo (PWA) no celular ou no computador.
          </p>
        </div>

        <InstallTutorialsMobileCarousel tutorials={INSTALL_TUTORIALS} />

        <div className="hidden gap-6 md:grid md:grid-cols-2">
          {INSTALL_TUTORIALS.map((tutorial) => (
            <InstallTutorialCard key={tutorial.id} tutorial={tutorial} />
          ))}
        </div>

        <p className="mt-10 text-center text-sm text-muted-foreground">
          Dúvidas?{" "}
          <Link href="/register" className="font-medium text-primary hover:underline dark:text-primary">
            Cadastre-se
          </Link>{" "}
          ou{" "}
          <Link href="/login" className="font-medium text-primary hover:underline dark:text-primary">
            faça login
          </Link>
          .
        </p>
      </div>
    </div>
  );
}
