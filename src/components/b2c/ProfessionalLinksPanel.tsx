"use client";

import { useState, useTransition, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  answerProfessionalInvite,
  linkProfessional,
  searchProfessionalsToLink,
  unlinkProfessional,
  type getMyProfessionalLinks,
} from "@/app/actions/professional-link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type LinkRow = Awaited<ReturnType<typeof getMyProfessionalLinks>> extends infer R
  ? R extends { success: true; links: infer L }
    ? L extends Array<infer Item>
      ? Item
      : never
    : never
  : never;

export function ProfessionalLinksPanel({ links }: { links: LinkRow[] }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<
    { professionalProfileId: string; name: string; specialty: string | null }[]
  >([]);

  function search(event: FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await searchProfessionalsToLink({ query });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setResults(result.professionals);
    });
  }

  function connect(professionalProfileId: string) {
    startTransition(async () => {
      const result = await linkProfessional({ professionalProfileId });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Profissional vinculado.");
      router.refresh();
    });
  }

  function answer(linkId: string, accept: boolean) {
    startTransition(async () => {
      const result = await answerProfessionalInvite({ linkId, accept });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(accept ? "Convite aceito." : "Convite recusado.");
      router.refresh();
    });
  }

  function remove(linkId: string) {
    startTransition(async () => {
      const result = await unlinkProfessional({ linkId });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Vínculo encerrado.");
      router.refresh();
    });
  }

  const active = links.filter((link) => link.status === "ACTIVE");
  const pendingInvites = links.filter(
    (link) => link.status === "PENDING" && link.initiatedBy === "PROFESSIONAL",
  );

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-8">
      <header className="rounded-2xl border border-white/80 bg-card px-4 py-5 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 dark:border-border dark:ring-0 sm:px-6">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Mapa de saúde
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-foreground">Profissionais vinculados</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Vincule quem já te atende. Nada é enviado sozinho: em cada relato, exame ou
          consulta você escolhe com quem compartilhar.
        </p>
      </header>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5">
        <form onSubmit={search} className="space-y-2">
          <Label htmlFor="pro-search">Buscar pelo nome</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="pro-search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            className="h-11"
              placeholder="Nome do profissional"
            />
            <Button type="submit" className="min-h-11" disabled={pending}>
              Buscar
            </Button>
          </div>
        </form>
        {results.length > 0 ? (
          <ul className="mt-3 space-y-2">
            {results.map((row) => (
              <li
                key={row.professionalProfileId}
                className="flex items-center justify-between gap-3 rounded-xl border border-border px-3 py-2"
              >
                <span>
                  <span className="block text-sm font-medium text-foreground">{row.name}</span>
                  {row.specialty ? (
                    <span className="block text-xs text-muted-foreground">{row.specialty}</span>
                  ) : null}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={pending}
                  onClick={() => connect(row.professionalProfileId)}
                >
                  Vincular
                </Button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>

      {pendingInvites.length > 0 ? (
        <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <h2 className="text-base font-semibold text-foreground">Convites</h2>
          <ul className="mt-3 space-y-2">
            {pendingInvites.map((link) => (
              <li key={link.id} className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm text-foreground">
                  {link.name}
                  {link.specialty ? ` · ${link.specialty}` : ""}
                </span>
                <span className="flex gap-2">
                  <Button type="button" className="min-h-11" disabled={pending} onClick={() => answer(link.id, true)}>
                    Aceitar
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    className="min-h-11"
                    disabled={pending}
                    onClick={() => answer(link.id, false)}
                  >
                    Recusar
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
        <h2 className="text-base font-semibold text-foreground">Sua lista</h2>
        {active.length === 0 ? (
          <p className="mt-2 text-sm text-muted-foreground">Nenhum profissional vinculado ainda.</p>
        ) : (
          <ul className="mt-3 space-y-2">
            {active.map((link) => (
              <li key={link.id} className="flex items-center justify-between gap-3">
                <span className="text-sm text-foreground">
                  {link.name}
                  {link.specialty ? ` · ${link.specialty}` : ""}
                </span>
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11"
                  disabled={pending}
                  onClick={() => remove(link.id)}
                >
                  {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                  Desvincular
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
