"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus, Users } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  createHealthProfile,
  setActiveHealthProfile,
  type HealthMapProfileView,
} from "@/app/actions/b2c-health";
import {
  HEALTH_RELATIONSHIP_OPTIONS,
  relationshipLabel,
} from "@/lib/b2c/active-profile";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Props = {
  profiles: HealthMapProfileView[];
  activeProfileId: string;
};

export function HealthProfileSwitcher({ profiles, activeProfileId }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState("");
  const [relationship, setRelationship] = useState<"child" | "spouse" | "parent" | "other">(
    "child",
  );
  const [dateOfBirth, setDateOfBirth] = useState("");

  function selectProfile(healthProfileId: string) {
    if (healthProfileId === activeProfileId || pending) return;
    startTransition(async () => {
      const result = await setActiveHealthProfile({ healthProfileId });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      router.refresh();
    });
  }

  function onCreate(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await createHealthProfile({
        name,
        relationship,
        dateOfBirth: dateOfBirth || undefined,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Perfil adicionado.");
      setShowForm(false);
      setName("");
      setDateOfBirth("");
      setRelationship("child");
      router.refresh();
    });
  }

  return (
    <section className="clinical-grouped rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-2">
          <Users className="mt-0.5 h-5 w-5 shrink-0 text-clinical" aria-hidden />
          <div>
            <h2 className="text-base font-semibold text-foreground">
              Quem estamos acompanhando?
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Troque entre você e dependentes. Tarefas, resumos e o assistente
              mudam conforme o perfil.
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="min-h-[2.75rem] shrink-0"
          disabled={pending}
          onClick={() => setShowForm((value) => !value)}
        >
          <Plus className="h-4 w-4" aria-hidden />
          Dependente
        </Button>
      </div>

      <ul
        className="mt-4 flex flex-wrap gap-2"
        aria-label="Perfis de saúde da conta"
      >
        {profiles.map((profile) => {
          const active = profile.id === activeProfileId;
          return (
            <li key={profile.id}>
              <button
                type="button"
                disabled={pending}
                onClick={() => selectProfile(profile.id)}
                className={cn(
                  "min-h-[2.75rem] rounded-full border px-3 py-1.5 text-left text-sm transition-colors",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                  active
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-background text-foreground hover:bg-muted",
                )}
              >
                <span className="font-medium">{profile.name}</span>
                <span
                  className={cn(
                    "ml-1.5 text-xs",
                    active ? "text-primary-foreground/80" : "text-muted-foreground",
                  )}
                >
                  {relationshipLabel(profile.relationship)}
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {showForm ? (
        <form
          onSubmit={onCreate}
          className="mt-4 space-y-3 rounded-lg border border-border bg-muted/30 p-3"
        >
          <div className="space-y-2">
            <Label htmlFor="dep-name">Nome</Label>
            <Input
              id="dep-name"
              value={name}
              onChange={(event) => setName(event.target.value)}
              className="h-11 min-touch"
              required
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dep-rel">Parentesco</Label>
            <select
              id="dep-rel"
              value={relationship}
              onChange={(event) =>
                setRelationship(
                  event.target.value as "child" | "spouse" | "parent" | "other",
                )
              }
              className="h-11 min-touch w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {HEALTH_RELATIONSHIP_OPTIONS.filter(
                (option) => option.value !== "self",
              ).map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-2">
            <Label htmlFor="dep-dob">Data de nascimento (opcional)</Label>
            <Input
              id="dep-dob"
              type="date"
              value={dateOfBirth}
              onChange={(event) => setDateOfBirth(event.target.value)}
              className="h-11 min-touch"
            />
          </div>
          <Button
            type="submit"
            variant="clinical"
            disabled={pending}
            className="min-h-[2.75rem] w-full"
          >
            {pending ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
            ) : null}
            Salvar dependente
          </Button>
        </form>
      ) : null}
    </section>
  );
}
