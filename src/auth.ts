import NextAuth from "next-auth"
import { PrismaAdapter } from "@auth/prisma-adapter"
import Google from "next-auth/providers/google"
import { prisma } from "@/lib/prisma" 
import { authConfig } from "./auth.config"

// Declaração de Tipos para o TypeScript não reclamar
declare module "next-auth" {
  interface Session {
    accessToken?: string
    user: {
      id: string
      profession?: string | null
      councilType?: string | null
      councilNumber?: string | null
    } & import("next-auth").DefaultSession["user"]
  }
}

declare module "@auth/core/jwt" {
  interface JWT {
    accessToken?: string
    profession?: string | null
    councilType?: string | null
    councilNumber?: string | null
  }
}

export const { auth, handlers, signIn, signOut } = NextAuth({
  ...authConfig,
  adapter: PrismaAdapter(prisma),
  session: { strategy: "jwt" },
  providers: [
    Google({
      clientId: process.env.AUTH_GOOGLE_ID,
      clientSecret: process.env.AUTH_GOOGLE_SECRET,
      authorization: {
        params: {
          scope: "openid email profile https://www.googleapis.com/auth/drive.file",
        },
      },
    }),
  ],
  callbacks: {
    // Callback para controlar redirecionamento após login
    async signIn({ user, account, profile }) {
      // Permitir login do Google
      if (account?.provider === "google") {
        return true;
      }
      return true;
    },
    // Callback para controlar redirecionamento após autenticação bem-sucedida
    async redirect({ url, baseUrl }) {
      // Se a URL for relativa, usar baseUrl
      if (url.startsWith("/")) {
        return `${baseUrl}${url}`;
      }
      // Se a URL for do mesmo domínio, permitir (respeita callbackUrl do signIn)
      try {
        const urlObj = new URL(url);
        if (urlObj.origin === baseUrl) {
          return url;
        }
      } catch (e) {
        // Se não conseguir parsear, tratar como relativa
      }
      // Fallback: redirecionar para dashboard
      return `${baseUrl}/dashboard`;
    },
    // Busca dados no banco sempre que o token for atualizado
    async jwt({ token, trigger, session, user, account }) {
      // Na primeira vez (login), adicionar ID do usuário e access_token do Google
      if (user) {
        token.sub = user.id;
      }

      // Persistir access_token do Google no token JWT para uso posterior (upload no Drive)
      if (account?.provider === "google" && account.access_token) {
        token.accessToken = account.access_token;
      }

      // Se for trigger "update", SEMPRE buscar dados frescos do banco primeiro
      // Não confiar nos dados passados pelo cliente, sempre buscar a fonte da verdade (DB)
      if (trigger === "update") {
        // Se session tiver dados, mesclar temporariamente, mas o banco terá prioridade
        if (session) {
          if (session.profession !== undefined) token.profession = session.profession as string | null;
          if (session.councilType !== undefined) token.councilType = session.councilType as string | null;
          if (session.councilNumber !== undefined) token.councilNumber = session.councilNumber as string | null;
        }
        // IMPORTANTE: Mesmo com dados do session, vamos buscar do banco para garantir sincronização
      }

      // SEMPRE buscar dados mais recentes do banco quando token.sub existir
      // Isso garante que mesmo após update(), os dados estejam sincronizados com o DB
      // Em caso de trigger "update", isso sobrescreve qualquer dado temporário do session
      if (token.sub) {
        try {
          const dbUser = await (prisma as any).user.findUnique({
            where: { id: token.sub },
            select: {
              profession: true,
              councilType: true,
              councilNumber: true,
            },
          })

          if (dbUser) {
            // SEMPRE atualizar token com dados do banco (fonte da verdade)
            // Isso sobrescreve qualquer dado temporário do session
            token.profession = dbUser.profession
            token.councilType = dbUser.councilType
            token.councilNumber = dbUser.councilNumber
            
            // Log em desenvolvimento para debug
            if (process.env.NODE_ENV === 'development' && trigger === "update") {
              console.log("🔄 JWT Callback - Dados atualizados do banco:", {
                profession: dbUser.profession,
                councilNumber: dbUser.councilNumber,
              });
            }
          } else {
            // Se não encontrar no banco, manter dados do token (ou null)
            if (process.env.NODE_ENV === 'development') {
              console.warn("⚠️ Usuário não encontrado no banco durante JWT callback:", token.sub);
            }
          }
        } catch (error) {
          console.error("Erro ao buscar dados do usuário no JWT callback:", error)
          // Em caso de erro, manter dados existentes no token
        }
      }

      return token
    },
    // ESTRATÉGIA "CONSULTA EM TEMPO REAL": Sempre buscar dados frescos do banco
    // Com fallback gracioso para dados do token se o banco estiver lento/indisponível
    async session({ session, token }) {
      // Passar accessToken do Google para a sessão (necessário para upload no Drive)
      if (token.accessToken && typeof token.accessToken === 'string') {
        session.accessToken = token.accessToken;
      }

      if (token.sub && session.user) {
        session.user.id = token.sub
        
        // CONSULTA EM TEMPO REAL: Buscar dados diretamente do banco usando token.sub
        // Isso garante que, no milissegundo que o banco atualizar, a sessão também atualiza
        try {
          const dbUser = await (prisma as any).user.findUnique({
            where: { id: token.sub },
            select: {
              profession: true,
              councilType: true,
              councilNumber: true,
              name: true,
              email: true,
              image: true,
            },
          })

          if (dbUser) {
            // SEMPRE usar dados do banco (fonte da verdade em tempo real)
            // Ignorar completamente token.profession, token.councilNumber, etc.
            session.user.profession = dbUser.profession
            session.user.councilType = dbUser.councilType
            session.user.councilNumber = dbUser.councilNumber
            session.user.name = dbUser.name
            session.user.email = dbUser.email
            session.user.image = dbUser.image
          } else {
            // Se não encontrar no banco, usar dados do token como fallback
            // (melhor ter dados desatualizados do que null)
            session.user.profession = token.profession ?? null
            session.user.councilType = token.councilType ?? null
            session.user.councilNumber = token.councilNumber ?? null
          }
        } catch (error) {
          // FALLBACK GRACIOSO: Se a consulta ao banco falhar (ETIMEDOUT, etc.),
          // usar dados do token como "pneu de estepe" para não quebrar a autenticação
          console.error("⚠️ Erro ao buscar dados do usuário no Session callback (usando fallback do token):", error)
          
          // Usar dados do token como fallback (mesmo que possam estar desatualizados)
          // Isso garante que o usuário consiga logar mesmo se o banco estiver lento
          session.user.profession = token.profession ?? null
          session.user.councilType = token.councilType ?? null
          session.user.councilNumber = token.councilNumber ?? null
          
          // Manter name, email, image do token se disponíveis
          if (!session.user.name && token.name) session.user.name = token.name as string
          if (!session.user.email && token.email) session.user.email = token.email as string
          if (!session.user.image && token.picture) session.user.image = token.picture as string
        }
      } else {
        // Se não tiver token.sub, usar dados do token como fallback
        if (session.user) {
          session.user.profession = token.profession ?? null
          session.user.councilType = token.councilType ?? null
          session.user.councilNumber = token.councilNumber ?? null
        }
      }
      
      return session
    },
  },
})
