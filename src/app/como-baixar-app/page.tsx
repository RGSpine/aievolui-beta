import Link from "next/link";
import { Button } from "@/components/ui/button";
import { InstallTutorialCard } from "@/components/install-app/InstallTutorialCard";
import { INSTALL_TUTORIALS } from "@/lib/app-install-tutorials";

export default function ComoBaixarAppPage() {
  return (
    <div className="min-h-screen bg-background text-foreground ">
      <header className="border-b border-border bg-card/80 px-4 py-4 backdrop-blur dark:bg-card/80">
        <div className="container mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link
            href="/"
            className="text-sm font-medium text-muted-foreground hover:text-foreground dark:text-muted-foreground hover:text-foreground"
          >
            ← Voltar ao início
          </Link>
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
          <p className="mx-auto max-w-2xl text-muted-foreground">
            Escolha seu dispositivo e assista ao tutorial. O AI.Evolui funciona no navegador e pode ser
            instalado como aplicativo (PWA) no celular ou no computador.
          </p>
        </div>

        <div className="grid gap-6 sm:grid-cols-2">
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
