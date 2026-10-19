"use client";

import { useState, useTransition } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { updateB2cPatientProfile } from "@/app/actions/b2c-health";

type Props = {
  initialName: string;
  initialPhone: string | null;
  initialDateOfBirth: string | null;
  compact?: boolean;
};

export function PatientProfileForm({
  initialName,
  initialPhone,
  initialDateOfBirth,
  compact = false,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(initialName);
  const [phone, setPhone] = useState(initialPhone ?? "");
  const [dateOfBirth, setDateOfBirth] = useState(initialDateOfBirth ?? "");

  function onSubmit(event: React.FormEvent) {
    event.preventDefault();
    startTransition(async () => {
      const result = await updateB2cPatientProfile({
        name,
        phone,
        dateOfBirth,
      });
      if (!result.success) {
        toast.error(result.error);
        return;
      }
      toast.success("Perfil atualizado.");
      router.refresh();
    });
  }

  return (
    <form
      onSubmit={onSubmit}
      className={
        compact
          ? "space-y-3"
          : "space-y-4 rounded-xl border border-border bg-card p-4 shadow-[var(--shadow-elevation-1)] sm:p-5"
      }
    >
      {!compact ? (
        <div className="space-y-1">
          <h2 className="text-base font-semibold text-foreground">
            Seus dados
          </h2>
          <p className="text-sm text-muted-foreground">
            Complete telefone e data de nascimento para personalizar o Mapa de
            Saúde.
          </p>
        </div>
      ) : null}
      <div className="space-y-2">
        <Label htmlFor="b2c-profile-name">Nome</Label>
        <Input
          id="b2c-profile-name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          className="h-11 min-touch"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="b2c-profile-phone">Telefone</Label>
        <Input
          id="b2c-profile-phone"
          type="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
          className="h-11 min-touch"
          required
        />
      </div>
      <div className="space-y-2">
        <Label htmlFor="b2c-profile-dob">Data de nascimento</Label>
        <Input
          id="b2c-profile-dob"
          type="date"
          value={dateOfBirth}
          onChange={(event) => setDateOfBirth(event.target.value)}
          className="h-11 min-touch"
          required
        />
      </div>
      <Button
        type="submit"
        disabled={isPending}
        variant="clinical"
        className="min-h-[2.75rem] w-full"
      >
        {isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
        ) : null}
        Salvar perfil
      </Button>
    </form>
  );
}
