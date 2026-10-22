"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { shareHealthItem, getMyProfessionalLinks } from "@/app/actions/professional-link";
import { Button } from "@/components/ui/button";

type Kind = "JOURNAL" | "CONSULTATION" | "EXAM";

export function ShareHealthUpdateButton({
  healthProfileId,
  sourceId,
  kind,
  label = "Compartilhar",
}: {
  healthProfileId: string;
  sourceId: string;
  kind: Kind;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  const [links, setLinks] = useState<
    { professionalProfileId: string; name: string; specialty: string | null }[] | null
  >(null);
  const [selected, setSelected] = useState<string[]>([]);

  function openPicker() {
    setOpen(true);
    if (links) return;
    startTransition(async () => {
      const result = await getMyProfessionalLinks();
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setLinks(
        result.links
          .filter((link) => link.status === "ACTIVE")
          .map((link) => ({
            professionalProfileId: link.professionalProfileId,
            name: link.name,
            specialty: link.specialty,
          })),
      );
    });
  }

  function send() {
    startTransition(async () => {
      const result = await shareHealthItem({
        healthProfileId,
        sourceId,
        kind,
        professionalProfileIds: selected,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success(
        result.sent === 1
          ? "Informação enviada ao profissional."
          : `Informação enviada a ${result.sent} profissionais.`,
      );
      setOpen(false);
      setSelected([]);
    });
  }

  return (
    <div className="mt-2">
      <button
        type="button"
        onClick={openPicker}
        className="inline-flex min-h-11 items-center text-sm font-medium text-primary"
      >
        {label}
      </button>
      {open ? (
        <div className="mt-2 space-y-2 rounded-xl border border-border bg-muted/30 p-3">
          {links === null || pending && links === null ? (
            <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-hidden />
          ) : links.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              Vincule um profissional em Vinculações para poder compartilhar.
            </p>
          ) : (
            <ul className="space-y-1">
              {links.map((link) => {
                const checked = selected.includes(link.professionalProfileId);
                return (
                  <li key={link.professionalProfileId}>
                    <label className="flex min-h-11 items-center gap-2 text-sm text-foreground">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() =>
                          setSelected((current) =>
                            checked
                              ? current.filter((id) => id !== link.professionalProfileId)
                              : [...current, link.professionalProfileId],
                          )
                        }
                      />
                      <span>
                        {link.name}
                        {link.specialty ? ` · ${link.specialty}` : ""}
                      </span>
                    </label>
                  </li>
                );
              })}
            </ul>
          )}
          <Button
            type="button"
            className="min-h-11"
            disabled={pending || selected.length === 0}
            onClick={send}
          >
            Enviar
          </Button>
        </div>
      ) : null}
    </div>
  );
}
