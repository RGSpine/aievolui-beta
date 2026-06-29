"use client";

import { useCallback, useEffect, useState } from "react";
import { Clock, Loader2, ShieldCheck, Upload } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  getMyFiscalIssuerStatus,
  syncMyFiscalIssuerWithNotaas,
  uploadMyFiscalIssuerCertificate,
  type FiscalIssuerStatusPayload,
} from "@/app/actions/fiscal-issuer";
import { getFiscalNfseClientConfig, type FiscalNfseClientConfig } from "@/app/actions/fiscal-nfse";
import { maskApiKeyPrefix } from "@/lib/fiscal/secrets-crypto";
import { cn } from "@/lib/utils";

interface FiscalIssuerPanelProps {
  enabled: boolean;
  reloadKey?: number;
}

export function FiscalIssuerPanel({ enabled, reloadKey = 0 }: FiscalIssuerPanelProps) {
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [status, setStatus] = useState<FiscalIssuerStatusPayload | null>(null);
  const [nfseConfig, setNfseConfig] = useState<FiscalNfseClientConfig | null>(null);
  const [certFile, setCertFile] = useState<File | null>(null);
  const [certPassword, setCertPassword] = useState("");

  const load = useCallback(async () => {
    if (!enabled) {
      setLoading(false);
      setStatus(null);
      setNfseConfig(null);
      return;
    }
    setLoading(true);
    try {
      const [issuerRes, nfseCfg] = await Promise.all([
        getMyFiscalIssuerStatus(),
        getFiscalNfseClientConfig(),
      ]);
      setNfseConfig(nfseCfg);
      if (issuerRes.success && issuerRes.data) setStatus(issuerRes.data);
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    void load();
  }, [load, reloadKey]);

  if (!enabled) return null;

  const comingSoon = Boolean(nfseConfig?.comingSoon);

  async function handleSync() {
    setSyncing(true);
    try {
      const res = await syncMyFiscalIssuerWithNotaas();
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Emitente registado no Notaas.");
      await load();
    } finally {
      setSyncing(false);
    }
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!certFile) {
      toast.error("Selecione o ficheiro .pfx ou .p12.");
      return;
    }
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append("certificate", certFile);
      fd.append("password", certPassword);
      const res = await uploadMyFiscalIssuerCertificate(fd);
      if (!res.success) {
        toast.error(res.error);
        return;
      }
      toast.success("Certificado enviado. Emissão NFS-e disponível.");
      setCertFile(null);
      setCertPassword("");
      await load();
    } finally {
      setUploading(false);
    }
  }

  if (loading) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" /> A carregar emitente NFS-e…
      </p>
    );
  }

  if (comingSoon) {
    return (
      <div className="space-y-3 rounded-lg border border-primary/30 bg-primary/10 p-4 dark:border-primary/30 dark:bg-primary/15">
        <div className="flex flex-wrap items-center gap-2">
          <ShieldCheck className="h-5 w-5 text-primary" />
          <h3 className="font-medium text-foreground">Emitente NFS-e (seu consultório)</h3>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-sm text-primary dark:text-primary">
          <Clock className="h-4 w-4 shrink-0" />
          <span className="font-medium">{nfseConfig?.message ?? "Função será ativada em breve"}</span>
        </div>
        <p className="text-sm text-muted-foreground">
          A emissão de NFS-e por consultório estará disponível em breve. Enquanto isso, continue a
          preencher os dados fiscais PJ acima.
        </p>
      </div>
    );
  }

  const badgeClass =
    status?.canEmit
      ? "bg-clinical/15 text-clinical dark:bg-clinical/15 dark:text-clinical"
      : "bg-warning/15 text-warning dark:bg-warning/15 dark:text-warning";

  return (
    <div className="space-y-4 rounded-lg border border-border bg-muted/80 p-4 dark:border-border dark:bg-muted/40">
      <div className="flex flex-wrap items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-primary" />
        <h3 className="font-medium text-foreground">Emitente NFS-e (seu consultório)</h3>
        {status && (
          <Badge variant="outline" className={cn("text-xs", badgeClass)}>
            {status.statusLabel}
          </Badge>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        O certificado A1 é enviado <strong>diretamente ao Notaas</strong> e não fica guardado no
        AI.Evolui. Cada consultório PJ emite notas em nome do próprio CNPJ.
      </p>

      {!status?.orgApiEnabled && (
        <p className="text-sm text-warning">
          Multi-emitente ainda não activo no servidor (falta NOTAAS_ORG_TOKEN). Contacte o suporte
          AI.Evolui.
        </p>
      )}

      {status && status.missingSteps.length > 0 && (
        <p className="text-xs text-warning">
          Falta: {status.missingSteps.join(" · ")}
        </p>
      )}

      {status?.apiKeyPrefix && (
        <p className="text-xs text-muted-foreground">
          Chave de emissão: {maskApiKeyPrefix(status.apiKeyPrefix)}
        </p>
      )}

      {status?.certificateValidUntil && (
        <p className="text-xs text-muted-foreground">
          Certificado válido até{" "}
          {new Date(status.certificateValidUntil).toLocaleDateString("pt-BR")}
          {status.certificateDaysUntilExp != null && status.certificateDaysUntilExp <= 30
            ? ` (${status.certificateDaysUntilExp} dias)`
            : ""}
        </p>
      )}

      {status?.lastError && (
        <p className="text-xs text-destructive dark:text-destructive">{status.lastError}</p>
      )}

      {status?.orgApiEnabled && !status.canEmit && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={syncing}
          onClick={() => void handleSync()}
          className="gap-2"
        >
          {syncing ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          Registar emitente no Notaas
        </Button>
      )}

      {status?.orgApiEnabled && (
        <form onSubmit={handleUpload} className="space-y-3 border-t border-border pt-4 dark:border-border">
          <Label htmlFor="fiscal-cert-file">Certificado digital A1 (.pfx / .p12)</Label>
          <Input
            id="fiscal-cert-file"
            type="file"
            accept=".pfx,.p12"
            onChange={(e) => setCertFile(e.target.files?.[0] ?? null)}
          />
          <div className="space-y-2">
            <Label htmlFor="fiscal-cert-pass">Senha do certificado</Label>
            <Input
              id="fiscal-cert-pass"
              type="password"
              autoComplete="off"
              value={certPassword}
              onChange={(e) => setCertPassword(e.target.value)}
            />
          </div>
          <Button type="submit" size="sm" disabled={uploading} className="gap-2">
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Upload className="h-4 w-4" />
            )}
            Enviar certificado ao Notaas
          </Button>
        </form>
      )}
    </div>
  );
}
