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
  ArrowLeft,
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

type BillingPlanLabel = "FREE" | "STARTER" | "PRO";

function normalizeUserPlan(plan: string | null | undefined): BillingPlanLabel {
  if (plan === "STARTER" || plan === "PRO") return plan;
  return "FREE";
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
        
        if (!adminResult.success || !adminResult.isAdmin) {
          toast.error("Acesso negado", {
            description: "Você não tem permissão para acessar esta página.",
          });
          router.push("/");
          return;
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
    const action = next ? "marcar como Influencer (PRO sem Stripe)" : "remover parceria Influencer";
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
                plan: next ? "PRO" : "FREE",
              }
            : u
        )
      );
      toast.success(next ? "Influencer ativado (PRO, sem Stripe)." : "Influencer removido.");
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
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="flex flex-col items-center gap-4">
          <Loader2 className="h-12 w-12 animate-spin text-blue-500" />
          <p className="text-slate-600 dark:text-slate-400">Verificando permissões...</p>
        </div>
      </div>
    );
  }

  // Não é admin (redundante, mas por segurança)
  if (!isAdmin) {
    return null;
  }

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      <div className="container mx-auto px-4 py-8">
        {/* Header */}
        <div className="flex items-center justify-between mb-8">
          <div>
            <div className="flex items-center gap-3 mb-2">
              <button 
                onClick={() => router.back()}
                className="flex items-center gap-2 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
              >
                <ArrowLeft className="h-5 w-5" />
              </button>
              <h1 className="text-3xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-3">
                <Shield className="h-8 w-8 text-blue-500" />
                Painel Administrativo
              </h1>
            </div>
            <p className="text-slate-600 dark:text-slate-400 ml-10">
              Gerencie usuários e visualize estatísticas do sistema
            </p>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Total de Usuários
              </CardTitle>
              <Users className="h-5 w-5 text-blue-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats?.totalUsers ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Administradores
              </CardTitle>
              <Shield className="h-5 w-5 text-green-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats?.totalAdmins ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Pacientes
              </CardTitle>
              <Stethoscope className="h-5 w-5 text-green-500" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats?.totalPatients ?? 0}
              </div>
            </CardContent>
          </Card>

          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Evoluções
              </CardTitle>
              <FileText className="h-5 w-5 text-emerald-600" />
            </CardHeader>
            <CardContent>
              <div className="text-3xl font-bold text-slate-900 dark:text-slate-100">
                {stats?.totalEvolutions ?? 0}
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Export Contacts Panel */}
        <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 mb-8">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Download className="h-5 w-5 text-blue-500" />
                <CardTitle className="text-lg font-semibold text-slate-900 dark:text-slate-100">
                  Exportar Contatos para Remarketing
                </CardTitle>
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowExportPanel(!showExportPanel)}
                className="text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
              >
                {showExportPanel ? "Fechar" : "Abrir"}
              </Button>
            </div>
          </CardHeader>
          
          {showExportPanel && (
            <CardContent className="space-y-4">
              {/* Seleção de profissões */}
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 block">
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
                          ? "bg-blue-500/20 border-blue-500 text-blue-400"
                          : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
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
                    className="mt-2 text-slate-500 text-xs"
                  >
                    Limpar seleção
                  </Button>
                )}
              </div>

              {/* Tipo de exportação */}
              <div>
                <label className="text-sm font-medium text-slate-700 dark:text-slate-300 mb-2 block">
                  Tipo de contato:
                </label>
                <div className="flex gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setExportType('email')}
                    className={`${
                      exportType === 'email'
                        ? "bg-blue-500/20 border-blue-500 text-blue-400"
                        : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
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
                        ? "bg-blue-500/20 border-blue-500 text-blue-400"
                        : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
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
                        ? "bg-blue-500/20 border-blue-500 text-blue-400"
                        : "border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400"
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
                className="bg-blue-600 hover:bg-blue-700 text-white"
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
                <div className="mt-4 border-t border-slate-200 dark:border-slate-800 pt-4">
                  <div className="flex items-center justify-between mb-3">
                    <p className="text-sm text-slate-600 dark:text-slate-300">
                      <span className="font-semibold text-slate-900 dark:text-white">{exportedContacts.length}</span> contato(s) encontrado(s)
                    </p>
                    <div className="flex gap-2">
                      {(exportType === 'email' || exportType === 'both') && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => copyToClipboard('emails')}
                          className="border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                          {copiedField === 'emails' ? (
                            <Check className="h-4 w-4 mr-1 text-green-500" />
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
                          className="border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                        >
                          {copiedField === 'phones' ? (
                            <Check className="h-4 w-4 mr-1 text-green-500" />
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
                        className="border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white"
                      >
                        {copiedField === 'all' ? (
                          <Check className="h-4 w-4 mr-1 text-green-500" />
                        ) : (
                          <Copy className="h-4 w-4 mr-1" />
                        )}
                        Copiar Tudo (TSV)
                      </Button>
                    </div>
                  </div>
                  
                  {/* Tabela de resultados */}
                  <div className="max-h-60 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-lg">
                    <table className="w-full text-sm">
                      <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0">
                        <tr>
                          <th className="text-left p-2 text-slate-700 dark:text-slate-300 font-medium">Nome</th>
                          {(exportType === 'email' || exportType === 'both') && (
                            <th className="text-left p-2 text-slate-700 dark:text-slate-300 font-medium">E-mail</th>
                          )}
                          {(exportType === 'phone' || exportType === 'both') && (
                            <th className="text-left p-2 text-slate-700 dark:text-slate-300 font-medium">Telefone</th>
                          )}
                          <th className="text-left p-2 text-slate-700 dark:text-slate-300 font-medium">Profissão</th>
                        </tr>
                      </thead>
                      <tbody>
                        {exportedContacts.map((contact, idx) => (
                          <tr key={idx} className="border-t border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                            <td className="p-2 text-slate-600 dark:text-slate-400">{contact.name || '-'}</td>
                            {(exportType === 'email' || exportType === 'both') && (
                              <td className="p-2 text-slate-600 dark:text-slate-400">{contact.email || '-'}</td>
                            )}
                            {(exportType === 'phone' || exportType === 'both') && (
                              <td className="p-2 text-slate-600 dark:text-slate-400">{contact.phone || '-'}</td>
                            )}
                            <td className="p-2 text-slate-600 dark:text-slate-400">{contact.profession || '-'}</td>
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
          <Users className="h-6 w-6 text-blue-500" />
          <h2 className="text-xl font-semibold text-slate-900 dark:text-slate-100">
            Usuários Cadastrados ({users.length})
          </h2>
        </div>

        {/* Users Grid */}
        {users.length === 0 ? (
          <Card className="bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800">
            <CardContent className="flex items-center justify-center py-12">
              <p className="text-slate-500">Nenhum usuário encontrado</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {users.map((user) => {
              const billingPlan = user.isInfluencer ? "PRO" : normalizeUserPlan(user.plan);
              return (
              <Card 
                key={user.id} 
                className={`bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 transition-all hover:shadow-lg ${
                  user.isBlocked ? "opacity-75 border-red-500/30" : ""
                }`}
              >
                {/* Header: Avatar e Nome */}
                <CardHeader className="pb-3">
                  <div className={CARD_ENTITY_HEADER_ROW_CLASS}>
                    <div className="w-12 h-12 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center overflow-hidden flex-shrink-0">
                      {user.avatarUrl || user.image ? (
                        <img 
                          src={user.avatarUrl || user.image || ""} 
                          alt={user.name || "Avatar"}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <UserIcon className="h-6 w-6 text-slate-500" />
                      )}
                    </div>
                    <div className={CARD_ENTITY_TEXT_COLUMN_CLASS}>
                      <CardTitle
                        className={cn(
                          CARD_ENTITY_NAME_CLASS,
                          "text-base text-slate-900 dark:text-slate-100",
                        )}
                      >
                        {user.name || "Sem nome"}
                      </CardTitle>
                      <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-1 break-words">
                        {user.profession || "Profissão não informada"}
                      </p>
                    </div>
                  </div>
                </CardHeader>

                {/* Body: Email, Telefone, Role e Status */}
                <CardContent className="pb-3 space-y-2">
                  {/* Email */}
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <Mail className="h-3 w-3 text-slate-500 flex-shrink-0" />
                    <span className="truncate" title={user.email || ""}>
                      {user.email || "-"}
                    </span>
                  </div>

                  {/* Telefone */}
                  <div className="flex items-center gap-2 text-sm text-slate-600 dark:text-slate-300">
                    <Phone className="h-3 w-3 text-slate-500 flex-shrink-0" />
                    <span className="truncate" title={user.phone || ""}>
                      {user.phone || "Não informado"}
                    </span>
                  </div>

                  {/* Conselho */}
                  {user.councilType && user.councilNumber && (
                    <p className="text-xs text-slate-500">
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
                          ? "border border-green-500/30 bg-green-500/20 text-green-400 hover:bg-green-500/30"
                          : "bg-slate-200/50 dark:bg-slate-700/50 text-slate-600 dark:text-slate-400 border border-slate-300/30 dark:border-slate-600/30"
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
                      variant={user.isBlocked ? "destructive" : "default"}
                      className={`${
                        user.isBlocked
                          ? "bg-red-500/20 text-red-400 border border-red-500/30"
                          : "bg-green-500/20 text-green-400 border border-green-500/30"
                      }`}
                    >
                      {user.isBlocked ? (
                        <>
                          <Ban className="h-3 w-3 mr-1" />
                          BLOQUEADO
                        </>
                      ) : (
                        <>
                          <CheckCircle className="h-3 w-3 mr-1" />
                          ATIVO
                        </>
                      )}
                    </Badge>

                    {/* Plano de assinatura */}
                    <Badge
                      variant="secondary"
                      className={
                        billingPlan === "PRO"
                          ? "border border-green-500/40 bg-green-500/20 text-green-700 dark:text-green-300"
                          : billingPlan === "STARTER"
                            ? "border border-emerald-500/40 bg-emerald-500/20 text-emerald-800 dark:text-emerald-300"
                            : "bg-slate-200/80 dark:bg-slate-700/60 text-slate-700 dark:text-slate-300 border border-slate-300/50 dark:border-slate-600/50"
                      }
                    >
                      {billingPlan === "PRO" ? (
                        <Crown className="h-3 w-3 mr-1" />
                      ) : billingPlan === "STARTER" ? (
                        <Zap className="h-3 w-3 mr-1" />
                      ) : (
                        <UserIcon className="h-3 w-3 mr-1" />
                      )}
                      Plano {billingPlan}
                    </Badge>

                    {user.isInfluencer && (
                      <Badge className="bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/40">
                        <Megaphone className="h-3 w-3 mr-1" />
                        Influencer
                      </Badge>
                    )}
                  </div>

                  {/* Data de cadastro */}
                  <p className="text-xs text-slate-500">
                    Cadastrado em {formatDate(user.createdAt)}
                  </p>
                </CardContent>

                {/* Footer: Ações */}
                <CardFooter className="pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap gap-2">
                  {/* Botão Bloquear/Liberar */}
                  {user.isBlocked ? (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => handleToggleBlock(user.id, user.isBlocked, user.name)}
                      disabled={togglingBlockId === user.id}
                      className="flex-1 border-green-500/30 text-green-400 hover:text-green-300 hover:bg-green-500/10"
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
                      className="flex-1 border-red-500/30 text-red-400 hover:text-red-300 hover:bg-red-500/10 disabled:opacity-50"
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
                        ? "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800"
                        : "border-green-500/30 text-green-600 hover:bg-green-500/10 hover:text-green-700 dark:text-green-400 dark:hover:text-green-300"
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
                          ? "border-emerald-500/40 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                          : "border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-400"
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
                    className="border-red-500/30 text-red-400 hover:text-red-300 hover:bg-red-500/10"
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
      </div>
    </div>
  );
}
