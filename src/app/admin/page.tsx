"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { 
  Users, 
  Shield, 
  Stethoscope, 
  FileText, 
  Trash2, 
  Loader2, 
  Crown,
  Zap,
  User as UserIcon,
  Ban,
  CheckCircle,
  Lock,
  Unlock,
  Phone,
  Mail,
  Download,
  Filter,
  Copy,
  Check,
  Megaphone
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { 
  getCurrentAdmin, 
  getAllUsers, 
  getAdminStats, 
  deleteUser,
  updateUserRole,
  toggleUserBlockStatus,
  getAvailableProfessions,
  exportContactsByProfession,
  setUserInfluencerStatus,
  type AdminUser,
  type AdminStats,
  type ContactExport
} from "@/app/actions/admin";
import {
  CARD_ENTITY_HEADER_ROW_CLASS,
  CARD_ENTITY_NAME_CLASS,
  CARD_ENTITY_TEXT_COLUMN_CLASS,
} from "@/lib/card-entity-name";
import { cn } from "@/lib/utils";
import { formatAdminDateTime } from "@/lib/admin-user-activity";
import { planDisplayName } from "@/lib/plan-tier";

function formatUserPlanLabel(user: {
  plan: string | null;
  accountStatus?: string;
  isInfluencer: boolean;
  basicoCheckoutRequired: boolean;
  stripeSubscriptionId: string | null;
}): string {
  if (user.isInfluencer) return planDisplayName("PREMIUM");
  // Sem Stripe = sem plano. Nunca exibir "Básico".
  if (!user.stripeSubscriptionId?.trim()) {
    return "Sem plano";
  }
  return planDisplayName(user.plan);
}

export default function AdminDashboard() {
  const router = useRouter();
  const [isLoading, setIsLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [updatingRoleId, setUpdatingRoleId] = useState<string | null>(null);
  const [togglingBlockId, setTogglingBlockId] = useState<string | null>(null);
  const [togglingInfluencerId, setTogglingInfluencerId] = useState<string | null>(null);
  
  // Estados para exportação de contatos
  const [availableProfessions, setAvailableProfessions] = useState<string[]>([]);
  const [selectedProfessions, setSelectedProfessions] = useState<string[]>([]);
  const [exportType, setExportType] = useState<'email' | 'phone' | 'both'>('both');
  const [isExporting, setIsExporting] = useState(false);
  const [exportedContacts, setExportedContacts] = useState<ContactExport[] | null>(null);
  const [showExportPanel, setShowExportPanel] = useState(false);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Verificar se é admin e carregar dados
  useEffect(() => {
    const loadData = async () => {
      try {
        // Verificar se é admin
        const adminResult = await getCurrentAdmin();

        // Layout /admin já validou acesso no servidor — só redireciona se confirmado não-admin
        if (adminResult.success && !adminResult.isAdmin) {
          toast.error("Acesso negado", {
            description: "Você não tem permissão para acessar esta página.",
          });
          router.push("/");
          return;
        }

        if (!adminResult.success) {
          console.warn(
            "[admin] getCurrentAdmin falhou (layout já autorizou):",
            adminResult.error,
          );
        }

        setIsAdmin(true);

        // Carregar dados em paralelo
        const [usersResult, statsResult, professionsResult] = await Promise.all([
          getAllUsers(),
          getAdminStats(),
          getAvailableProfessions(),
        ]);

        if (usersResult.success && usersResult.users) {
          setUsers(usersResult.users);
        } else if (!usersResult.success) {
          toast.error(usersResult.error ?? "Não foi possível carregar a lista de usuários.");
        }

        if (statsResult.success && statsResult.stats) {
          setStats(statsResult.stats);
        }

        if (professionsResult.success && professionsResult.professions) {
          setAvailableProfessions(professionsResult.professions);
        }
      } catch (error) {
        console.error("Erro ao carregar dados:", error);
        toast.error("Erro ao carregar dados do painel");
      } finally {
        setIsLoading(false);
      }
    };

    loadData();
  }, [router]);

  // Função para deletar usuário
  const handleDeleteUser = async (userId: string, userName: string | null) => {
    if (!confirm(`Tem certeza que deseja deletar o usuário "${userName || 'Sem nome'}"? Esta ação não pode ser desfeita.`)) {
      return;
    }

    setDeletingId(userId);
    try {
      const result = await deleteUser(userId);
      
      if (!result.success) {
        toast.error(result.error || "Erro ao deletar usuário");
        return;
      }

      // Atualizar lista local
      setUsers(prev => prev.filter(u => u.id !== userId));
      
      // Atualizar stats
      if (stats) {
        setStats({
          ...stats,
          totalUsers: stats.totalUsers - 1,
        });
      }

      toast.success("Usuário deletado com sucesso!");
    } catch (error) {
      console.error("Erro ao deletar:", error);
      toast.error("Erro ao deletar usuário");
    } finally {
      setDeletingId(null);
    }
  };

  // Função para alterar role
  const handleToggleRole = async (userId: string, currentRole: string) => {
    const newRole = currentRole === "ADMIN" ? "USER" : "ADMIN";
    const action = newRole === "ADMIN" ? "promover a Admin" : "rebaixar a Usuário";
    
    if (!confirm(`Tem certeza que deseja ${action} este usuário?`)) {
      return;
    }

    setUpdatingRoleId(userId);
    try {
      const result = await updateUserRole(userId, newRole as "USER" | "ADMIN");
      
      if (!result.success) {
        toast.error(result.error || "Erro ao alterar cargo");
        return;
      }

      // Atualizar lista local
      setUsers(prev => prev.map(u => 
        u.id === userId ? { ...u, role: newRole as "USER" | "ADMIN" } : u
      ));

      // Atualizar stats
      if (stats) {
        setStats({
          ...stats,
          totalAdmins: newRole === "ADMIN" ? stats.totalAdmins + 1 : stats.totalAdmins - 1,
        });
      }

      toast.success(`Cargo alterado para ${newRole}!`);
    } catch (error) {
      console.error("Erro ao alterar role:", error);
      toast.error("Erro ao alterar cargo");
    } finally {
      setUpdatingRoleId(null);
    }
  };

  const handleToggleInfluencer = async (user: AdminUser) => {
    const next = !user.isInfluencer;
    const action = next
      ? "marcar como Influencer (Premium; pausa a cobrança Stripe e mantém o mês já pago)"
      : "remover parceria Influencer (retoma a cobrança Stripe se ainda houver assinatura)";
    if (!confirm(`Confirma ${action} para "${user.name || user.email || "usuário"}"?`)) {
      return;
    }
    setTogglingInfluencerId(user.id);
    try {
      const res = await setUserInfluencerStatus(user.id, next);
      if (!res.success) {
        toast.error(res.error || "Erro ao atualizar");
        return;
      }
      setUsers((prev) =>
        prev.map((u) =>
          u.id === user.id
            ? {
                ...u,
                isInfluencer: next,
                plan: next ? "PREMIUM" : null,
                accountStatus: next ? "ACTIVE" : "INCOMPLETE",
                basicoCheckoutRequired: !next,
                stripeSubscriptionId: next ? u.stripeSubscriptionId : null,
              }
            : u
        )
      );
      toast.success(
        next
          ? "Influencer ativado. Cobrança Stripe pausada; o acesso Premium continua."
          : "Influencer removido.",
      );
    } catch {
      toast.error("Erro ao atualizar influenciador");
    } finally {
      setTogglingInfluencerId(null);
    }
  };

  // Função para bloquear/desbloquear usuário
  const handleToggleBlock = async (userId: string, currentStatus: boolean, userName: string | null) => {
    const action = currentStatus ? "liberar acesso" : "bloquear";
    
    if (!confirm(`Tem certeza que deseja ${action} o usuário "${userName || 'Sem nome'}"?`)) {
      return;
    }

    setTogglingBlockId(userId);
    try {
      const result = await toggleUserBlockStatus(userId, currentStatus);
      
      if (!result.success) {
        toast.error(result.error || "Erro ao alterar status");
        return;
      }

      // Atualizar lista local
      setUsers(prev => prev.map(u => 
        u.id === userId ? { ...u, isBlocked: !currentStatus } : u
      ));

      toast.success(currentStatus ? "Acesso liberado!" : "Usuário bloqueado!");
    } catch (error) {
      console.error("Erro ao alterar bloqueio:", error);
      toast.error("Erro ao alterar status do usuário");
    } finally {
      setTogglingBlockId(null);
    }
  };

  // Formatar data
  const formatDate = (date: Date) => {
    return new Date(date).toLocaleDateString("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });
  };

  // Toggle seleção de profissão
  const toggleProfession = (profession: string) => {
    setSelectedProfessions(prev => 
      prev.includes(profession)
        ? prev.filter(p => p !== profession)
        : [...prev, profession]
    );
  };

  // Exportar contatos
  const handleExportContacts = async () => {
    setIsExporting(true);
    try {
      const result = await exportContactsByProfession(selectedProfessions, exportType);
      
      if (!result.success) {
        toast.error(result.error || "Erro ao exportar contatos");
        return;
      }

      if (result.contacts && result.contacts.length > 0) {
        setExportedContacts(result.contacts);
        toast.success(`${result.count} contato(s) encontrado(s)!`);
      } else {
        toast.info("Nenhum contato encontrado com os filtros selecionados");
        setExportedContacts([]);
      }
    } catch (error) {
      console.error("Erro ao exportar:", error);
      toast.error("Erro ao exportar contatos");
    } finally {
      setIsExporting(false);
    }
  };

  // Copiar lista para clipboard
  const copyToClipboard = async (type: 'emails' | 'phones' | 'all') => {
    if (!exportedContacts) return;

    let text = '';
    
    if (type === 'emails') {
      text = exportedContacts
        .filter(c => c.email)
        .map(c => c.email)
        .join('\n');
    } else if (type === 'phones') {
      text = exportedContacts
        .filter(c => c.phone)
        .map(c => c.phone)
        .join('\n');
    } else {
      text = exportedContacts
        .map(c => `${c.name || 'Sem nome'}\t${c.email || '-'}\t${c.phone || '-'}\t${c.profession || '-'}`)
        .join('\n');
      text = `Nome\tE-mail\tTelefone\tProfissão\n${text}`;
    }

    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(type);
      toast.success('Copiado para a área de transferência!');
      setTimeout(() => setCopiedField(null), 2000);
    } catch (error) {
      toast.error('Erro ao copiar');
    }
  };

  // Loading state
  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-primary" />
          <p className="text-muted-foreground">Verificando permissões...</p>
        </div>
      </div>
    );
  }

  // Não é admin (redundante, mas por segurança)
  if (!isAdmin) {
    return null;
  }

  return (
    <>
        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Total de Usuários
              </CardTitle>
              <Users className="h-5 w-5 text-primary" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">
                {stats?.totalUsers ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Administradores
              </CardTitle>
              <Shield className="h-5 w-5 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">
                {stats?.totalAdmins ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Pacientes
              </CardTitle>
              <Stethoscope className="h-5 w-5 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">
                {stats?.totalPatients ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-card border-border">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">
                Evoluções
              </CardTitle>
              <FileText className="h-5 w-5 text-success" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-foreground">
                {stats?.totalEvolutions ?? 0}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Export Contacts Panel */}
        <Card className="bg-card border-border mb-8">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-primary" />
                <CardTitle className="text-lg font-semibold text-foreground">
                  Exportar Contatos para Remarketing
                </CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowExportPanel(!showExportPanel)}
                className="text-muted-foreground hover:text-foreground"
              >
                {showExportPanel ? "Fechar" : "Abrir"}
              </Button>
            </div>
          </CardHeader>
          
          {showExportPanel && (
            <CardContent className="space-y-4">
              {/* Seleção de profissões */}
              <div>
                <label className="text-sm font-medium text-foreground/90 mb-2 block">
                  Filtrar por Profissão (deixe vazio para todos):
                </label>
                <div className="flex flex-wrap gap-2">
                  {availableProfessions.map((profession) => (
                    <Button
                      key={profession}
                      variant="outline"
                      size="sm"
                      onClick={() => toggleProfession(profession)}
                      className={`${
                        selectedProfessions.includes(profession)
                          ? "border-primary bg-primary/20 text-primary"
                          : "border-border text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {profession}
                      {selectedProfessions.includes(profession) && (
                        <Check className="h-3 w-3 ml-1" />
                      )}
                    </Button>
                  ))}
                </div>
                {selectedProfessions.length > 0 && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setSelectedProfessions([])}
                    className="mt-2 text-muted-foreground text-xs"
                  >
                    Limpar seleção
                  </Button>
                )}
              </div>

              {/* Tipo de exportação */}
              <div>
                <label className="text-sm font-medium text-foreground/90 mb-2 block">
                  Tipo de contato:
                </label>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setExportType('email')}
                    className={`${
                      exportType === 'email'
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    <Mail className="h-4 w-4 mr-1" />
                    Apenas E-mails
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setExportType('phone')}
                    className={`${
                      exportType === 'phone'
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    <Phone className="h-4 w-4 mr-1" />
                    Apenas Telefones
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setExportType('both')}
                    className={`${
                      exportType === 'both'
                        ? "border-primary bg-primary/20 text-primary"
                        : "border-border text-muted-foreground"
                    }`}
                  >
                    Ambos
                  </Button>
                </div>
              </div>

              {/* Botão de exportar */}
              <Button
                onClick={handleExportContacts}
                disabled={isExporting}
                className="bg-primary hover:bg-primary/90 text-primary-foreground"
              >
                {isExporting ? (
                  <Loader2 className="h-4 w-4 animate-spin mr-2" />
                ) : (
                  <Filter className="h-4 w-4 mr-2" />
                )}
                Buscar Contatos
              </Button>

              {/* Resultados */}
              {exportedContacts && (
                <div className="mt-4 border-t border-border pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm text-muted-foreground">
                      <span className="font-semibold text-foreground">{exportedContacts.length}</span> contato(s) encontrado(s)
                    </p>
                    <div className="flex gap-2">
                      {(exportType === 'email' || exportType === 'both') && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard('emails')}
                          className="border-border text-muted-foreground hover:text-foreground"
                        >
                          {copiedField === 'emails' ? (
                            <Check className="h-4 w-4 mr-1 text-success" />
                          ) : (
                            <Copy className="h-4 w-4 mr-1" />
                          )}
                          Copiar E-mails
                        </Button>
                      )}
                      {(exportType === 'phone' || exportType === 'both') && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard('phones')}
                          className="border-border text-muted-foreground hover:text-foreground"
                        >
                          {copiedField === 'phones' ? (
                            <Check className="h-4 w-4 mr-1 text-success" />
                          ) : (
                            <Copy className="h-4 w-4 mr-1" />
                          )}
                          Copiar Telefones
                        </Button>
                      )}
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => copyToClipboard('all')}
                        className="border-border text-muted-foreground hover:text-foreground"
                      >
                        {copiedField === 'all' ? (
                          <Check className="h-4 w-4 mr-1 text-success" />
                        ) : (
                          <Copy className="h-4 w-4 mr-1" />
                        )}
                        Copiar Tudo (TSV)
                      </Button>
                    </div>
                  </div>
                  
                  {/* Tabela de resultados */}
                  <div className="max-h-60 overflow-y-auto border border-border rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-muted sticky top-0">
                        <tr>
                          <th className="text-left p-2 text-foreground/90 font-medium">Nome</th>
                          {(exportType === 'email' || exportType === 'both') && (
                            <th className="text-left p-2 text-foreground/90 font-medium">E-mail</th>
                          )}
                          {(exportType === 'phone' || exportType === 'both') && (
                            <th className="text-left p-2 text-foreground/90 font-medium">Telefone</th>
                          )}
                          <th className="text-left p-2 text-foreground/90 font-medium">Profissão</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exportedContacts.map((contact, idx) => (
                          <tr key={idx} className="border-t border-border hover:bg-muted/50">
                            <td className="p-2 text-muted-foreground">{contact.name || '-'}</td>
                            {(exportType === 'email' || exportType === 'both') && (
                              <td className="p-2 text-muted-foreground">{contact.email || '-'}</td>
                            )}
                            {(exportType === 'phone' || exportType === 'both') && (
                              <td className="p-2 text-muted-foreground">{contact.phone || '-'}</td>
                            )}
                            <td className="p-2 text-muted-foreground">{contact.profession || '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </CardContent>
          )}
        </Card>

        {/* Users Section Title */}
        <div className="flex items-center gap-2 mb-6">
          <Users className="h-6 w-6 text-primary" />
          <h2 className="text-xl font-semibold text-foreground">
            Usuários Cadastrados ({users.length})
          </h2>
        </div>

        {/* Users Grid */}
        {users.length === 0 ? (
          <Card className="bg-card border-border">
            <CardContent className="flex items-center justify-center py-12">
              <p className="text-muted-foreground">Nenhum usuário encontrado</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {users.map((user) => {
              // ATIVO só com Stripe (ou influencer). accountStatus/plan text não bastam.
              const awaitingCheckout =
                !user.isInfluencer && !user.stripeSubscriptionId?.trim();
              const productActive =
                !user.isBlocked &&
                (user.isInfluencer || Boolean(user.stripeSubscriptionId?.trim()));
              const planLabel = formatUserPlanLabel(user);
              const statusLabel = user.isBlocked
                ? "BLOQUEADO"
                : awaitingCheckout
                  ? "INCOMPLETE"
                  : productActive
                    ? "ATIVO"
                    : "INCOMPLETE";
              return (
              <Card 
                key={user.id} 
                className={`bg-card border-border transition-all hover:shadow-lg ${
                  user.isBlocked ? "opacity-75 border-destructive/30" : ""
                }`}
              >
                {/* Header: Avatar e Nome */}
                <CardHeader className="pb-3">
                  <div className={CARD_ENTITY_HEADER_ROW_CLASS}>
                    <div className="w-12 h-12 rounded-full bg-muted flex items-center justify-center overflow-hidden flex-shrink-0">
                      {user.avatarUrl || user.image ? (
                        <img 
                          src={user.avatarUrl || user.image || ""} 
                          alt={user.name || "Avatar"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="h-6 w-6 text-muted-foreground" />
                      )}
                    </div>
                    <div className={CARD_ENTITY_TEXT_COLUMN_CLASS}>
                      <CardTitle
                        className={cn(
                          CARD_ENTITY_NAME_CLASS,
                          "text-base text-foreground",
                        )}
                      >
                        {user.name || "Sem nome"}
                      </CardTitle>
                      <p className="text-xs text-muted-foreground line-clamp-1 break-words">
                        {user.profession || "Profissão não informada"}
                      </p>
                    </div>
                  </div>
                </CardHeader>

                {/* Body: Email, Telefone, Role e Status */}
                <CardContent className="pb-3 space-y-2">
                  {/* Email */}
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Mail className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                    <span className="truncate" title={user.email || ""}>
                      {user.email || "-"}
                    </span>
                  </div>

                  {/* Telefone */}
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Phone className="h-3 w-3 text-muted-foreground flex-shrink-0" />
                    <span className="truncate" title={user.phone || ""}>
                      {user.phone || "Não informado"}
                    </span>
                  </div>

                  <div className="text-xs text-muted-foreground space-y-0.5 pt-1 border-t border-border">
                    <p>Entrada: {formatAdminDateTime(user.createdAt)}</p>
                    <p>Evoluções: {user.totalEvolutions ?? 0}</p>
                    <p>Último uso: {formatAdminDateTime(user.lastActiveAt)}</p>
                  </div>

                  {/* Conselho */}
                  {user.councilType && user.councilNumber && (
                    <p className="text-xs text-muted-foreground">
                      {user.councilType} {user.councilNumber}
                    </p>
                  )}

                  {/* Badges */}
                  <div className="flex flex-wrap gap-2">
                    {/* Role Badge */}
                    <Badge 
                      variant={user.role === "ADMIN" ? "default" : "secondary"}
                      className={`${
                        user.role === "ADMIN"
                          ? "border border-success/30 bg-success/20 text-success hover:bg-success/30"
                          : "border-border bg-muted/50 text-muted-foreground"
                      }`}
                    >
                      {user.role === "ADMIN" ? (
                        <Crown className="h-3 w-3 mr-1" />
                      ) : (
                        <UserIcon className="h-3 w-3 mr-1" />
                      )}
                      {user.role}
                    </Badge>

                    {/* Status Badge */}
                    <Badge 
                      variant={user.isBlocked ? "destructive" : awaitingCheckout ? "secondary" : "default"}
                      className={`${
                        user.isBlocked
                          ? "bg-destructive/20 text-destructive border border-destructive/30"
                          : awaitingCheckout
                            ? "bg-warning/15 text-warning border border-warning/35"
                          : productActive
                            ? "bg-success/20 text-success border border-success/30"
                            : "bg-muted text-muted-foreground border-border"
                      }`}
                    >
                      {user.isBlocked ? (
                        <>
                          <Ban className="h-3 w-3 mr-1" />
                          BLOQUEADO
                        </>
                      ) : awaitingCheckout ? (
                        <>
                          <Lock className="h-3 w-3 mr-1" />
                          INCOMPLETE
                        </>
                      ) : (
                        <>
                          <CheckCircle className="h-3 w-3 mr-1" />
                          {statusLabel}
                        </>
                      )}
                    </Badge>

                    {/* Plano de assinatura */}
                    <Badge
                      variant="secondary"
                      className={
                        awaitingCheckout
                          ? "border border-warning/35 bg-warning/10 text-warning"
                          : user.plan &&
                              user.plan !== "BASICO" &&
                              user.plan !== "PENDING" &&
                              user.plan !== "INCOMPLETE"
                          ? "border border-success/40 bg-success/20 text-success"
                          : "border-border bg-muted text-foreground/90"
                      }
                    >
                      {user.plan === "PROFISSIONAL" || user.plan === "CONSULTORIO" ? (
                        <Zap className="h-3 w-3 mr-1" />
                      ) : user.plan === "PREMIUM" || user.plan === "CLINICA" ? (
                        <Crown className="h-3 w-3 mr-1" />
                      ) : (
                        <UserIcon className="h-3 w-3 mr-1" />
                      )}
                      {awaitingCheckout ? planLabel : `Plano ${planLabel}`}
                    </Badge>

                    {user.isInfluencer && (
                      <Badge className="bg-success/20 text-success border border-success/40">
                        <Megaphone className="h-3 w-3 mr-1" />
                        Influencer
                      </Badge>
                    )}
                  </div>

                  {/* Data de cadastro */}
                  <p className="text-xs text-muted-foreground">
                    Cadastrado em {formatDate(user.createdAt)}
                  </p>
                </CardContent>

                {/* Footer: Ações */}
                <CardFooter className="pt-3 border-t border-border flex flex-wrap gap-2">
                  {/* Botão Bloquear/Liberar */}
                  {user.isBlocked ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleBlock(user.id, user.isBlocked, user.name)}
                      disabled={togglingBlockId === user.id}
                      className="flex-1 border-success/30 text-success hover:bg-success/10 hover:text-success"
                    >
                      {togglingBlockId === user.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Unlock className="h-4 w-4 mr-1" />
                          Liberar
                        </>
                      )}
                    </Button>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleBlock(user.id, user.isBlocked, user.name)}
                      disabled={togglingBlockId === user.id || user.role === "ADMIN"}
                      className="flex-1 border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                      title={user.role === "ADMIN" ? "Não é possível bloquear administradores" : ""}
                    >
                      {togglingBlockId === user.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <>
                          <Lock className="h-4 w-4 mr-1" />
                          Bloquear
                        </>
                      )}
                    </Button>
                  )}

                  {/* Botão Alterar Role */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleToggleRole(user.id, user.role)}
                    disabled={updatingRoleId === user.id}
                    className={`${
                      user.role === "ADMIN"
                        ? "border-border text-muted-foreground hover:bg-muted hover:text-foreground"
                        : "border-success/30 text-success hover:bg-success/10 hover:text-success"
                    }`}
                  >
                    {updatingRoleId === user.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : user.role === "ADMIN" ? (
                      "Rebaixar"
                    ) : (
                      "Promover"
                    )}
                  </Button>

                  {user.role !== "ADMIN" && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => void handleToggleInfluencer(user)}
                      disabled={togglingInfluencerId === user.id}
                      className={
                        user.isInfluencer
                          ? "border-success/40 text-success hover:bg-success/10"
                          : "border-border text-muted-foreground"
                      }
                    >
                      {togglingInfluencerId === user.id ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : user.isInfluencer ? (
                        "Remover Influencer"
                      ) : (
                        "Influencer"
                      )}
                    </Button>
                  )}

                  {/* Botão Deletar */}
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => handleDeleteUser(user.id, user.name)}
                    disabled={deletingId === user.id}
                    className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
                  >
                    {deletingId === user.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                </CardFooter>
              </Card>
            );
            })}
          </div>
        )}
    </>
  );
}
