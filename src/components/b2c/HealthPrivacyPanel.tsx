"use client";

import { useState, useTransition } from "react";
import { Download, Loader2, Trash2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import {
  deleteMyB2cAccount,
  deleteMyHealthSubProfile,
  exportMyHealthData,
} from "@/app/actions/privacy";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ProfileOption = {
  id: string;
  name: string;
  isPrimary: boolean;
};

/**
 * Direitos do titular (LGPD art. 18) no Mapa de Saúde:
 * - exportar os dados clínicos do perfil em JSON (portabilidade);
 * - excluir um perfil dependente (eliminação) — o perfil principal fica de
 *   fora desta tela (só sai com a exclusão da conta).
 */
export function HealthPrivacyPanel({
  profiles,
  activeProfileId,
  accountEmail,
}: {
  profiles: ProfileOption[];
  activeProfileId: string;
  accountEmail: string | null;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [deletingAccount, startAccountDelete] = useTransition();
  const selected =
    profiles.find((profile) => profile.id === activeProfileId) ?? profiles[0];

  if (!selected) return null;

  const handleExport = () => {
    startTransition(async () => {
      const res = await exportMyHealthData({ healthProfileId: selected.id });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      const blob = new Blob([JSON.stringify(res.data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      const slug = selected.name
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-zA-Z0-9]+/g, "-")
        .toLowerCase()
        .slice(0, 40) || "perfil";
      a.href = url;
      a.download = `mapa-saude-${slug}-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast.success("Exportação gerada.");
    });
  };

  const handleDelete = () => {
    if (selected.isPrimary) return;
    const ok = window.confirm(
      `Excluir definitivamente o perfil "${selected.name}" e todos os dados ligados a ele (consultas, relatos, tarefas, check-ins)? Esta ação não pode ser desfeita.`,
    );
    if (!ok) return;
    startTransition(async () => {
      const res = await deleteMyHealthSubProfile({
        healthProfileId: selected.id,
      });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Perfil excluído.");
      router.refresh();
    });
  };

  const handleDeleteAccount = () => {
    if (!accountEmail) return;
    startAccountDelete(async () => {
      const res = await deleteMyB2cAccount({ confirmEmail });
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Conta excluída.");
      router.replace("/");
      router.refresh();
    });
  };

  return (
    <section className="rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5">
      <h2 className="text-base font-semibold text-foreground">
        Privacidade e seus dados
      </h2>
      <p className="mt-1 text-sm text-muted-foreground">
        Direitos do titular (LGPD). Ações valem para o perfil em uso:{" "}
        <strong className="text-foreground">{selected.name}</strong>.
      </p>
      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1"
          disabled={pending}
          onClick={handleExport}
        >
          {pending ? (
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
          ) : (
            <Download className="h-4 w-4" aria-hidden />
          )}
          Exportar dados (JSON)
        </Button>
        <Button
          type="button"
          variant="outline"
          className="min-h-11 flex-1 text-destructive hover:text-destructive"
          disabled={pending || selected.isPrimary}
          onClick={handleDelete}
          title={
            selected.isPrimary
              ? "O perfil principal só é removido com a exclusão da conta."
              : undefined
          }
        >
          <Trash2 className="h-4 w-4" aria-hidden />
          Excluir perfil dependente
        </Button>
      </div>
      {selected.isPrimary ? (
        <p className="mt-2 text-xs text-muted-foreground">
          O perfil principal guarda o histórico clínico do titular e não pode ser
          excluído aqui. Para removê-lo, use a exclusão de conta abaixo.
        </p>
      ) : null}

      <div className="mt-6 border-t border-border pt-4">
        <h3 className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
          <AlertTriangle className="h-4 w-4 text-destructive" aria-hidden />
          Excluir minha conta
        </h3>
        <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
          Apaga todos os dados do seu Mapa de Saúde (perfis, consultas, relatos,
          tarefas e check-ins) e encerra o seu login. Se algum profissional já
          atendia você, a ficha dele é mantida sem os seus dados pessoais, por
          obrigação legal de guarda de prontuário. Esta ação é{" "}
          <strong className="text-foreground">irreversível</strong>.
        </p>
        {!accountEmail ? (
          <p className="mt-2 text-xs text-muted-foreground">
            Sua conta não tem e-mail vinculado. Fale com o suporte para excluir.
          </p>
        ) : !confirmOpen ? (
          <Button
            type="button"
            variant="outline"
            className="mt-3 min-h-11 text-destructive hover:text-destructive"
            onClick={() => setConfirmOpen(true)}
          >
            <Trash2 className="h-4 w-4" aria-hidden />
            Excluir minha conta
          </Button>
        ) : (
          <div className="mt-3 space-y-3 rounded-xl border border-destructive/40 bg-destructive/5 p-3">
            <Label htmlFor="confirm-account-email" className="text-xs">
              Para confirmar, digite o e-mail da sua conta:{" "}
              <strong className="text-foreground">{accountEmail}</strong>
            </Label>
            <Input
              id="confirm-account-email"
              type="email"
              autoComplete="off"
              value={confirmEmail}
              onChange={(event) => setConfirmEmail(event.target.value)}
              placeholder={accountEmail}
              disabled={deletingAccount}
            />
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button
                type="button"
                variant="destructive"
                className="min-h-11 flex-1"
                disabled={
                  deletingAccount ||
                  confirmEmail.trim().toLowerCase() !==
                    accountEmail.trim().toLowerCase()
                }
                onClick={handleDeleteAccount}
              >
                {deletingAccount ? (
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                ) : (
                  <Trash2 className="h-4 w-4" aria-hidden />
                )}
                Confirmar exclusão
              </Button>
              <Button
                type="button"
                variant="outline"
                className="min-h-11 flex-1"
                disabled={deletingAccount}
                onClick={() => {
                  setConfirmOpen(false);
                  setConfirmEmail("");
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
