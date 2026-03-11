# Revisão de índices — AI.Evolui

Documento de referência para índices no Postgres (Supabase), alinhado ao roadmap de escalabilidade.

## Índices atuais (Prisma schema)

- **User**: não há índices adicionais além da PK e do unique em `email` e `auth_user_id`.
- **Patient**:  
  - `@@index([userId])` — listagens e filtros por dono.  
  - `@@index([name])` — busca por nome.  
  - `@@index([lastVisit])` — ordenação por última visita.
- **Evolution**:  
  - `@@index([patientId])` — evoluções por paciente.  
  - `@@index([date])` — ordenação por data.  
  - `@@index([tags])` — filtros por tags.
- **UserGoal**:  
  - `@@unique([userId, type])` e `@@index([userId])`.

## Uso recomendado

- Manter esses índices; cobrem os acessos principais (por `userId`, `patientId`, data, tags, lastVisit).
- **Monitorar**: usar o Supabase (ou `pg_stat_user_indexes` / relatórios de queries lentas) para identificar queries lentas conforme o volume de dados crescer.
- **Possíveis adições no futuro** (só se métricas indicarem necessidade):
  - Índice composto em `Evolution` para listagens “por paciente + data” (ex.: `(patientId, date DESC)`).
  - Índice em `Patient(userId, lastVisit)` se houver muitas listagens ordenadas por última visita por usuário.

## Como revisar

1. Supabase Dashboard → **Reports** ou **Database** → verificar queries lentas.
2. Se alguma query aparecer com tempo alto, verificar o plano com `EXPLAIN (ANALYZE, BUFFERS)` e considerar índice específico.
3. Revisar este documento a cada release ou trimestre (conforme roadmap).

## Referência

- Roadmap: `docs/SECURITY-AND-SCALABILITY-ROADMAP.md` (médio prazo, “revisão de índices conforme uso real”).
