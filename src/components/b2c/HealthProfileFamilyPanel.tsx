"use client";

import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  Copy,
  Link2,
  Loader2,
  Mail,
  ShieldCheck,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import {
  inviteProfileMember,
  listFamilyMembers,
  revokeFamilyMember,
  updateFamilyMember,
} from "@/app/actions/family";
import {
  PROFILE_ROLE_LABELS,
  PROFILE_SCOPES,
  PROFILE_SCOPE_LABELS,
  scopesForRole,
  type ProfileMemberRole,
  type ProfileMemberStatus,
  type ProfileScope,
} from "@/lib/b2c/profile-access/schemas";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

/**
 * Espelho de `ProfileMemberView` (server). Declarado aqui porque importar
 * de `profile-access/access` puxaria `node:crypto` para o bundle de cliente
 * via `access → token`.
 */
type ProfileMemberView = {
  id: string;
  memberPatientId: string | null;
  invitedEmail: string | null;
  invitedName: string | null;
  role: ProfileMemberRole;
  status: ProfileMemberStatus;
  scopes: ProfileScope[];
  acceptedAt: string | null;
  createdAt: string;
  inviteExpiresAt: string | null;
};

type Props = {
  healthProfileId: string;
  profileName: string;
  initialMembers: ProfileMemberView[];
  canManage: boolean;
};

const ROLE_OPTIONS: Array<Exclude<ProfileMemberRole, "OWNER">> = [
  "GUARDIAN",
  "CAREGIVER",
  "VIEWER",
];

function formatDate(iso: string | null): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("pt-BR");
}

export function HealthProfileFamilyPanel({
  healthProfileId,
  profileName,
  initialMembers,
  canManage,
}: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [members, setMembers] = useState(initialMembers);
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [role, setRole] = useState<Exclude<ProfileMemberRole, "OWNER">>("CAREGIVER");
  const [scopes, setScopes] = useState<ProfileScope[]>(
    scopesForRole("CAREGIVER"),
  );
  const [inviteLink, setInviteLink] = useState<string | null>(null);

  useEffect(() => {
    setMembers(initialMembers);
  }, [initialMembers]);

  function toggleScope(scope: ProfileScope) {
    if (scope === "VIEW") return; // sempre
    setScopes((current) =>
      current.includes(scope)
        ? current.filter((item) => item !== scope)
        : [...current, scope],
    );
  }

  function applyRole(next: Exclude<ProfileMemberRole, "OWNER">) {
    setRole(next);
    setScopes(scopesForRole(next));
  }

  function refreshMembers() {
    startTransition(async () => {
      const result = await listFamilyMembers({ healthProfileId });
      if (result.success) setMembers(result.data);
    });
  }

  function onInvite(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await inviteProfileMember({
        healthProfileId,
        email,
        name: name || undefined,
        role,
        scopes,
        expiresInDays: 7,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      setInviteLink(result.inviteUrl);
      setEmail("");
      setName("");
      toast.success("Convite criado. Envie o link para a pessoa.");
      refreshMembers();
      router.refresh();
    });
  }

  function onCopy() {
    if (!inviteLink) return;
    void navigator.clipboard.writeText(inviteLink).then(
      () => toast.success("Link copiado."),
      () => toast.error("Não foi possível copiar o link."),
    );
  }

  function onRevoke(member: ProfileMemberView) {
    startTransition(async () => {
      const result = await revokeFamilyMember({
        healthProfileId,
        memberId: member.id,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Acesso revogado.");
      refreshMembers();
      router.refresh();
    });
  }

  function onChangeRole(
    member: ProfileMemberView,
    next: Exclude<ProfileMemberRole, "OWNER">,
  ) {
    startTransition(async () => {
      const result = await updateFamilyMember({
        healthProfileId,
        memberId: member.id,
        role: next,
        scopes: scopesForRole(next),
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Papel atualizado.");
      refreshMembers();
      router.refresh();
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-start gap-3 rounded-xl border border-border bg-muted/30 px-4 py-3">
        <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden />
        <div className="text-sm leading-relaxed text-muted-foreground">
          <p className="font-medium text-foreground">
            Quem cuida de {profileName} junto com você
          </p>
          <p className="mt-1">
            Convide pai, mãe ou avós com conta própria. Cada pessoa entra com o
            próprio login e vê somente este perfil — nunca a sua ficha privada.
            Você pode revogar o acesso a qualquer momento.
          </p>
        </div>
      </div>

      {canManage ? (
        <form onSubmit={onInvite} className="rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-primary" aria-hidden />
            <h3 className="text-sm font-semibold text-foreground">
              Convidar cuidador
            </h3>
          </div>

          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="family-email">E-mail da pessoa</Label>
              <Input
                id="family-email"
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="mae@exemplo.com"
                autoComplete="email"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="family-name">Nome (opcional)</Label>
              <Input
                id="family-name"
                value={name}
                onChange={(event) => setName(event.target.value)}
                placeholder="Ex.: Ana (mãe)"
                maxLength={200}
              />
            </div>
          </div>

          <div className="mt-3 space-y-1.5">
            <Label htmlFor="family-role">Papel</Label>
            <select
              id="family-role"
              value={role}
              onChange={(event) =>
                applyRole(event.target.value as Exclude<ProfileMemberRole, "OWNER">)
              }
              className="min-h-[2.75rem] w-full rounded-md border border-input bg-background px-3 text-sm"
            >
              {ROLE_OPTIONS.map((option) => (
                <option key={option} value={option}>
                  {PROFILE_ROLE_LABELS[option]}
                </option>
              ))}
            </select>
          </div>

          <fieldset className="mt-3">
            <legend className="text-sm font-medium text-foreground">
              O que essa pessoa pode fazer
            </legend>
            <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {PROFILE_SCOPES.map((scope) => {
                const checked = scopes.includes(scope);
                const disabled = scope === "VIEW";
                return (
                  <label
                    key={scope}
                    className={cn(
                      "flex cursor-pointer items-center gap-2 rounded-lg border px-3 py-2 text-sm",
                      checked
                        ? "border-primary/40 bg-primary/5 text-foreground"
                        : "border-border bg-background text-muted-foreground",
                      disabled && "cursor-not-allowed opacity-70",
                    )}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      disabled={disabled}
                      onChange={() => toggleScope(scope)}
                      className="h-4 w-4 accent-[var(--primary)]"
                    />
                    {PROFILE_SCOPE_LABELS[scope]}
                  </label>
                );
              })}
            </div>
          </fieldset>

          <Button type="submit" disabled={pending} className="mt-4 w-full sm:w-auto">
            {pending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden />
            ) : (
              <Mail className="mr-2 h-4 w-4" aria-hidden />
            )}
            Criar convite
          </Button>
        </form>
      ) : null}

      {inviteLink ? (
        <div className="rounded-xl border border-primary/30 bg-primary/5 p-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <Link2 className="h-4 w-4 text-primary" aria-hidden />
            Link do convite (válido por 7 dias)
          </p>
          <p className="mt-2 break-all rounded-md bg-background px-3 py-2 text-xs text-muted-foreground">
            {inviteLink}
          </p>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" onClick={onCopy}>
              <Copy className="mr-2 h-3.5 w-3.5" aria-hidden />
              Copiar link
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setInviteLink(null)}
            >
              Ocultar
            </Button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Envie por WhatsApp ou e-mail. O convite só é aceito pela conta com o
            e-mail informado.
          </p>
        </div>
      ) : null}

      <div>
        <div className="mb-2 flex items-center gap-2">
          <Users className="h-4 w-4 text-primary" aria-hidden />
          <h3 className="text-sm font-semibold text-foreground">
            Cuidadores deste perfil
          </h3>
        </div>

        {members.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border bg-muted/20 px-4 py-4 text-sm text-muted-foreground">
            Nenhum cuidador além de você. Convide quem participa do cuidado
            diário.
          </p>
        ) : (
          <ul className="space-y-2">
            {members.map((member) => (
              <li
                key={member.id}
                className="rounded-xl border border-border bg-background px-3 py-3"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-foreground">
                      {member.invitedName || member.invitedEmail || "Cuidador"}
                    </p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {member.invitedName && member.invitedEmail
                        ? `${member.invitedEmail} · `
                        : ""}
                      {member.status === "ACTIVE"
                        ? `ativo desde ${formatDate(member.acceptedAt)}`
                        : `convite pendente · expira em ${formatDate(member.inviteExpiresAt)}`}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {member.scopes
                        .map((scope) => PROFILE_SCOPE_LABELS[scope])
                        .join(" · ")}
                    </p>
                  </div>

                  {canManage ? (
                    <div className="flex shrink-0 items-center gap-1.5">
                      <select
                        aria-label="Papel do cuidador"
                        value={member.role}
                        disabled={pending}
                        onChange={(event) =>
                          onChangeRole(
                            member,
                            event.target.value as Exclude<ProfileMemberRole, "OWNER">,
                          )
                        }
                        className="min-h-[2rem] rounded-md border border-input bg-background px-2 text-xs"
                      >
                        {ROLE_OPTIONS.map((option) => (
                          <option key={option} value={option}>
                            {PROFILE_ROLE_LABELS[option]}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        disabled={pending}
                        onClick={() => onRevoke(member)}
                        aria-label="Revogar acesso"
                        title="Revogar acesso"
                        className="rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden />
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                      {PROFILE_ROLE_LABELS[member.role]}
                    </span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      <p className="text-[11px] leading-relaxed text-muted-foreground">
        Dados de menores só são compartilhados com profissionais ou outros
        cuidadores com o consentimento do responsável (LGPD art. 14). Perfis
        marcados como “Eu (titular)” permanecem privados por padrão.
      </p>
    </div>
  );
}
