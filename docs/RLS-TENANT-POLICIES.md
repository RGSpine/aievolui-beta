# RLS por tenant (PostgREST / Realtime)

Quando o projeto usar PostgREST ou Realtime do Supabase com a role authenticated, as políticas RLS devem garantir isolamento por tenant: cada usuário só acessa seus próprios dados.

Hoje o app usa Prisma com connection string (BYPASSRLS). Essas políticas são para quando/quase habilitar acesso via API Supabase autenticada.

## Pré-requisito

- Coluna auth_user_id na User preenchida com o UUID do Supabase Auth (já implementado; sincronizado no login).
- RLS ativo em Patient e Evolution (bloqueio geral já aplicado). Aqui trocamos para permitir só o dono.

## Critério de tenant

- Patient: permitir onde userId = auth.uid() ou userId IN (SELECT id FROM "User" WHERE auth_user_id = auth.uid()).
- Evolution: permitir onde existe Patient com esse patientId e cujo userId é o usuário autenticado (mesmo critério acima).

Criar políticas separadas para SELECT, INSERT, UPDATE e DELETE em Patient e em Evolution usando esse critério.

## Referência

- Roadmap: docs/SECURITY-AND-SCALABILITY-ROADMAP.md (médio prazo).
- Remediação atual: docs/remediate-rls-security-advisor.sql.
