"use client";

import { useState, useTransition } from "react";
import { Loader2, Plus } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  createHealthProfile,
  setActiveHealthProfile,
  updateHealthCareProfile,
  type HealthCareProfileView,
} from "@/app/actions/b2c-health";
import {
  HEALTH_RELATIONSHIP_OPTIONS,
  relationshipLabel,
} from "@/lib/b2c/active-profile";
import {
  CARE_LIFE_STAGE_LABELS,
  type CareLifeStage,
} from "@/lib/b2c/care-context";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type Draft = {
  name: string;
  relationship: "self" | "child" | "spouse" | "parent" | "other";
  dateOfBirth: string;
  phone: string;
  insuranceName: string;
  treatments: string;
  profileNotes: string;
  lifeStage: CareLifeStage | "";
  dum: string;
  dpp: string;
  gestationalWeeks: string;
  deliveryDate: string;
};

const EMPTY_DEPENDENT: Draft = {
  name: "",
  relationship: "child",
  dateOfBirth: "",
  phone: "",
  insuranceName: "",
  treatments: "",
  profileNotes: "",
  lifeStage: "",
  dum: "",
  dpp: "",
  gestationalWeeks: "",
  deliveryDate: "",
};

function draftFromProfile(profile: HealthCareProfileView): Draft {
  const ctx = profile.careContext;
  return {
    name: profile.name,
    relationship:
      profile.relationship === "child" ||
      profile.relationship === "spouse" ||
      profile.relationship === "parent" ||
      profile.relationship === "other" ||
      profile.relationship === "self"
        ? profile.relationship
        : "other",
    dateOfBirth: profile.dateOfBirth ?? "",
    phone: profile.phone ?? "",
    insuranceName: profile.insuranceName ?? "",
    treatments: profile.treatments,
    profileNotes: profile.profileNotes,
    lifeStage: (ctx?.lifeStage as CareLifeStage | undefined) ?? "",
    dum: ctx?.dum ?? "",
    dpp: ctx?.dpp ?? "",
    gestationalWeeks:
      ctx?.gestationalWeeks != null ? String(ctx.gestationalWeeks) : "",
    deliveryDate: ctx?.deliveryDate ?? "",
  };
}

function careContextFromDraft(draft: Draft) {
  return {
    lifeStage: draft.lifeStage || null,
    dum: draft.dum || null,
    dpp: draft.dpp || null,
    gestationalWeeks: draft.gestationalWeeks
      ? Number(draft.gestationalWeeks)
      : null,
    deliveryDate: draft.deliveryDate || null,
  };
}

function CareFields({
  draft,
  setDraft,
  idPrefix,
  lockRelationship,
}: {
  draft: Draft;
  setDraft: (next: Draft) => void;
  idPrefix: string;
  lockRelationship: boolean;
}) {
  return (
    <div className="space-y-3">
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-name`}>Nome</Label>
        <Input
          id={`${idPrefix}-name`}
          value={draft.name}
          onChange={(event) => setDraft({ ...draft, name: event.target.value })}
          className="h-11 min-touch"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-rel`}>Parentesco</Label>
        {lockRelationship ? (
          <p id={`${idPrefix}-rel`} className="text-sm text-foreground">
            Eu (titular)
          </p>
        ) : (
          <select
            id={`${idPrefix}-rel`}
            value={draft.relationship === "self" ? "child" : draft.relationship}
            onChange={(event) =>
              setDraft({
                ...draft,
                relationship: event.target.value as Draft["relationship"],
              })
            }
            className="h-11 min-touch w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {HEALTH_RELATIONSHIP_OPTIONS.filter((option) => option.value !== "self").map(
              (option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ),
            )}
          </select>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-dob`}>Data de nascimento</Label>
          <Input
            id={`${idPrefix}-dob`}
            type="date"
            value={draft.dateOfBirth}
            onChange={(event) => setDraft({ ...draft, dateOfBirth: event.target.value })}
            className="h-11 min-touch"
          />
        </div>
        <div className="space-y-2">
          <Label htmlFor={`${idPrefix}-phone`}>Telefone</Label>
          <Input
            id={`${idPrefix}-phone`}
            value={draft.phone}
            onChange={(event) => setDraft({ ...draft, phone: event.target.value })}
            className="h-11 min-touch"
            inputMode="tel"
          />
        </div>
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-insurance`}>Convênio</Label>
        <Input
          id={`${idPrefix}-insurance`}
          value={draft.insuranceName}
          onChange={(event) => setDraft({ ...draft, insuranceName: event.target.value })}
          className="h-11 min-touch"
          placeholder="Nome do plano"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-treatments`}>Tratamentos em andamento</Label>
        <textarea
          id={`${idPrefix}-treatments`}
          value={draft.treatments}
          onChange={(event) => setDraft({ ...draft, treatments: event.target.value })}
          className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="Um tratamento por linha"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-notes`}>Outras informações</Label>
        <textarea
          id={`${idPrefix}-notes`}
          value={draft.profileNotes}
          onChange={(event) => setDraft({ ...draft, profileNotes: event.target.value })}
          className="min-h-24 w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
          placeholder="Alergias, contatos ou o que quiser lembrar"
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor={`${idPrefix}-life`}>Ciclo de vida (opcional)</Label>
        <select
          id={`${idPrefix}-life`}
          value={draft.lifeStage}
          onChange={(event) =>
            setDraft({
              ...draft,
              lifeStage: event.target.value as Draft["lifeStage"],
            })
          }
          className="h-11 min-touch w-full rounded-md border border-input bg-background px-3 text-sm"
        >
          <option value="">Não informado</option>
          {(Object.keys(CARE_LIFE_STAGE_LABELS) as CareLifeStage[]).map(
            (stage) => (
              <option key={stage} value={stage}>
                {CARE_LIFE_STAGE_LABELS[stage]}
              </option>
            ),
          )}
        </select>
        <p className="text-xs text-muted-foreground">
          Ajuda o assessor a contextualizar (gestação, puerpério, criança…). O
          produto continua aberto a outros ciclos.
        </p>
      </div>
      {(draft.lifeStage === "pregnancy" ||
        draft.lifeStage === "postpartum" ||
        draft.dum ||
        draft.deliveryDate) && (
        <div className="grid gap-3 sm:grid-cols-2">
          {draft.lifeStage !== "postpartum" && (
            <>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-dum`}>DUM</Label>
                <Input
                  id={`${idPrefix}-dum`}
                  type="date"
                  value={draft.dum}
                  onChange={(event) =>
                    setDraft({ ...draft, dum: event.target.value })
                  }
                  className="h-11 min-touch"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-dpp`}>DPP</Label>
                <Input
                  id={`${idPrefix}-dpp`}
                  type="date"
                  value={draft.dpp}
                  onChange={(event) =>
                    setDraft({ ...draft, dpp: event.target.value })
                  }
                  className="h-11 min-touch"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor={`${idPrefix}-ig`}>Semanas gestacionais</Label>
                <Input
                  id={`${idPrefix}-ig`}
                  type="number"
                  min={0}
                  max={45}
                  value={draft.gestationalWeeks}
                  onChange={(event) =>
                    setDraft({ ...draft, gestationalWeeks: event.target.value })
                  }
                  className="h-11 min-touch"
                />
              </div>
            </>
          )}
          {(draft.lifeStage === "postpartum" || draft.lifeStage === "pregnancy") && (
            <div className="space-y-2">
              <Label htmlFor={`${idPrefix}-delivery`}>Data do parto</Label>
              <Input
                id={`${idPrefix}-delivery`}
                type="date"
                value={draft.deliveryDate}
                onChange={(event) =>
                  setDraft({ ...draft, deliveryDate: event.target.value })
                }
                className="h-11 min-touch"
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

type Props = {
  email: string | null;
  activeProfileId: string;
  profiles: HealthCareProfileView[];
};

export function HealthCareProfiles({ email, activeProfileId, profiles }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [selectedId, setSelectedId] = useState(activeProfileId);
  const selected = profiles.find((profile) => profile.id === selectedId) ?? profiles[0];
  const [draft, setDraft] = useState<Draft>(
    selected ? draftFromProfile(selected) : EMPTY_DEPENDENT,
  );
  const [creating, setCreating] = useState(false);
  const [dependent, setDependent] = useState<Draft>(EMPTY_DEPENDENT);

  function selectProfile(profile: HealthCareProfileView) {
    setCreating(false);
    setSelectedId(profile.id);
    setDraft(draftFromProfile(profile));
  }

  function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    if (!selected) return;
    startTransition(async () => {
      const result = await updateHealthCareProfile({
        healthProfileId: selected.id,
        name: draft.name,
        relationship: selected.isPrimary ? "self" : draft.relationship,
        dateOfBirth: draft.dateOfBirth,
        phone: draft.phone,
        insuranceName: draft.insuranceName,
        treatments: draft.treatments,
        profileNotes: draft.profileNotes,
        careContext: careContextFromDraft(draft),
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Perfil salvo.");
      router.refresh();
    });
  }

  function useProfile() {
    if (!selected || selected.id === activeProfileId) return;
    startTransition(async () => {
      const result = await setActiveHealthProfile({ healthProfileId: selected.id });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Perfil ativo atualizado.");
      router.refresh();
    });
  }

  function createDependent(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const relationship =
        dependent.relationship === "self" ? "child" : dependent.relationship;
      const result = await createHealthProfile({
        name: dependent.name,
        relationship,
        dateOfBirth: dependent.dateOfBirth,
        phone: dependent.phone,
        insuranceName: dependent.insuranceName,
        treatments: dependent.treatments,
        profileNotes: dependent.profileNotes,
        careContext: careContextFromDraft(dependent),
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Dependente adicionado.");
      setDependent(EMPTY_DEPENDENT);
      setCreating(false);
      router.refresh();
    });
  }

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-5 pb-8">
      <header className="rounded-2xl border border-white/80 bg-card px-4 py-5 shadow-[var(--shadow-elevation-2)] ring-1 ring-white/70 sm:px-6 dark:border-border dark:ring-0">
        <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-primary">
          Conta
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-foreground">Meu perfil</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Estes dados ficam salvos nesta conta
          {email ? ` (${email})` : ""}. O mesmo formulário vale para você e para
          cada dependente.
        </p>
      </header>

      <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-base font-semibold text-foreground">Perfis</h2>
          <Button
            type="button"
            variant="outline"
            className="min-h-11"
            onClick={() => setCreating((value) => !value)}
          >
            <Plus className="h-4 w-4" aria-hidden />
            Dependente
          </Button>
        </div>
        <ul className="mt-3 flex flex-wrap gap-2" aria-label="Perfis desta conta">
          {profiles.map((profile) => {
            const active = profile.id === selectedId && !creating;
            return (
              <li key={profile.id}>
                <button
                  type="button"
                  onClick={() => selectProfile(profile)}
                  className={cn(
                    "min-h-11 rounded-full border px-3 text-sm",
                    active
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-border bg-background text-foreground hover:bg-muted",
                  )}
                >
                  {profile.name}
                  <span className="ml-1.5 text-xs opacity-80">
                    {relationshipLabel(profile.relationship)}
                    {profile.id === activeProfileId ? " · em uso" : ""}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>

        {creating ? (
          <form onSubmit={createDependent} className="mt-4 space-y-4">
            <h3 className="text-sm font-semibold text-foreground">Novo dependente</h3>
            <CareFields
              draft={dependent}
              setDraft={setDependent}
              idPrefix="new-dep"
              lockRelationship={false}
            />
            <Button type="submit" className="min-h-11" disabled={pending}>
              {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
              Salvar dependente
            </Button>
          </form>
        ) : selected ? (
          <form onSubmit={saveProfile} className="mt-4 space-y-4">
            <CareFields
              draft={draft}
              setDraft={setDraft}
              idPrefix={selected.id}
              lockRelationship={selected.isPrimary}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="submit" className="min-h-11 flex-1" disabled={pending}>
                {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : null}
                Salvar
              </Button>
              {selected.id !== activeProfileId ? (
                <Button
                  type="button"
                  variant="outline"
                  className="min-h-11 flex-1"
                  disabled={pending}
                  onClick={useProfile}
                >
                  Usar este perfil
                </Button>
              ) : null}
            </div>
          </form>
        ) : null}
      </section>
    </div>
  );
}
