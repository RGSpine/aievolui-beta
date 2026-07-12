---
name: clinical-profile-stats
description: >-
  Perfil Clínico em Estatísticas: identificação de diagnóstico nas evoluções,
  agrupamento em ramos guarda-chuva (clinical-taxonomy), persistência em
  Evolution.tags e agregação do gráfico ClinicalInsights. Usar ao editar
  saveEvolution, clinical-profile-tags.ts, clinical-taxonomy.ts, getClinicalStats,
  ClinicalInsights ou o CLINICAL TAGGER em ai.ts.
  Gatilhos: perfil clínico, clinical insights, tags evolução, termo guarda-chuva,
  top 5 áreas de atuação, foco do mês estatísticas.
---

# Perfil Clínico (Estatísticas)

## Objetivo

A cada evolução (paciente novo ou já cadastrado), o sistema **reconhece** o diagnóstico / atualização da definição do caso, **agrupa** em ramos clínicos familiares (termos guarda-chuva) e **exporta** para a memória do Perfil Clínico (`Evolution.tags` → gráfico), **sem alterar o texto da evolução**.

## Fluxo ideal (produção)

```
[LLM] generateEvolution / merge  → clinicalMeta.diagnostico (CLINICAL TAGGER em ai.ts)
       │
       ▼
[saveEvolution] patient.ts
  resolveEvolutionClinicalTags (clinical-profile-tags.ts)
    1. clinicalMeta (extractTagFromMeta)
    2. patientDiagnosis da sessão
    3. Varredura leve do content (seções DIAGNÓSTICO/CONCLUSÃO)
    4. Patient.diagnosis persistido (último recurso)
       │
       ├─► Evolution.tags = [TermoGuardaChuva]   // memória do perfil
       ├─► Evolution.clinicalMeta (opcional)     // audit trail
       ├─► Patient.diagnosis sync se ramo mudou  // definição do caso
       └─► content NÃO é reescrito
       │
       ▼
[Leitura] getClinicalStats / getClinicalProfileSnapshot
  aggregateClinicalProfile
    - Top 5 + total: histórico completo (áreas de atuação)
    - Foco principal: mês civil UTC (fallback = top geral)
    - Recuperação: se tags vazias, usa clinicalMeta/content
       │
       ▼
[UI] ClinicalInsights (stats) + Indicações Ester (mesmo snapshot)
```

## O que NÃO faz

- Não reescreve `Evolution.content`.
- Não substitui `clinical-case-highlights` (tópicos da ficha do paciente).
- Não conta tratamentos/condutas como ramos (excluídos na taxonomia).
- Não usa região anatômica pura quando há diagnóstico clínico.

## Multiprofissional (dropdown)

Toda profissão em `profession-options.ts` resolve uma família via
`resolveClinicalTaggerFamily` → `getClinicalTaggingInstruction`:

| Value | Família tagger |
|-------|----------------|
| Fisioterapeuta, Educacao-Fisica, Terapeuta-Ocupacional | fisioterapia_reab |
| Psicologo | psicologia |
| Nutricionista, Medico | nutricao_medicina |
| Enfermeiro | enfermagem |
| Cirurgiao-Dentista | odontologia |
| Fonoaudiologo | fonoaudiologia |
| Veterinario | veterinaria |
| Estudante | generico |

A taxonomia (`UMBRELLA_TERMS`) cobre ramos de todas essas áreas. Match parcial
só com chaves ≥5 chars; siglas (DM2, HAS, AVC) batem por token.

## Ficheiros

| Papel | Path |
|-------|------|
| Tagger por profissão | `src/lib/clinical-tagger-by-profession.ts` |
| Resolução + agregação | `src/lib/clinical-profile-tags.ts` |
| Mapa guarda-chuva | `src/lib/clinical-taxonomy.ts` |
| Persistência | `src/app/actions/patient.ts` → `saveEvolution` |
| Prompt LLM | `src/app/actions/ai.ts` (usa getClinicalTaggingInstruction) |
| Stats action | `src/app/actions/stats.ts` → `getClinicalStats` |
| Snapshot Ester | `src/lib/clinical-chat/clinical-profile-snapshot.ts` |
| UI | `src/components/dashboard/ClinicalInsights.tsx` |
| Testes | `src/lib/clinical-profile-tags.test.ts`, `src/lib/clinical-tagger-by-profession.test.ts` |

## Checklist ao alterar

1. Novo diagnóstico específico → adicionar chave em `UMBRELLA_TERMS` (lowercase → guarda-chuva).
2. Cascata de fontes → `resolveEvolutionClinicalTags` + testes.
3. Prompt LLM → manter alinhado aos exemplos de guarda-chuva em `ai.ts`.
4. UI “foco este mês” → `mostFrequentTag` + `monthTagCount` do aggregate.
5. Cron Indicações → fingerprint do perfil invalida cache diário (`clinical-chat-recommendations`)

## Relacionado

- [evolution-clinical-case-highlights](../evolution-clinical-case-highlights/SKILL.md) — tópicos da ficha (paciente), não o gráfico agregado
- [clinical-chat-recommendations](../clinical-chat-recommendations/SKILL.md) — consome o perfil diariamente via cron
- [clinical-calm-design](../clinical-calm-design/SKILL.md) — estilo do card
