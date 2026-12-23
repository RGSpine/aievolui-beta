# LGPD × Harness clínico — auditoria de conformidade

> Fonte legal: **Lei nº 13.709/2018 (LGPD)**, texto compilado vigente, obtido do repositório
> [`ctresb/leis`](https://github.com/ctresb/leis) em `federal/leis-ordinarias/2018/lei-13709-2018-08-14.md`.
> A cópia local da lei usada na auditoria fica **fora do repositório de deploy** (cópia de referência
> em `~/spine_labs/_ref_leis/lgpd/`), para não aumentar o bundle nem versionar texto de terceiros.
>
> Escopo: `src/lib/clinical-harness.ts` (módulo canônico) e as rotas que ele controla —
> Nova Evolução (áudio/anexos), Aprimorar com IA, resumo/tópicos do caso, métricas,
> importação de histórico e transcrição B2C.
>
> Data da auditoria: 18/11/2026.

## 1. Como o harness se encaixa na LGPD

O harness **não é** uma funcionalidade de privacidade: ele é o ponto onde o texto do prontuário
sai do servidor rumo a um provedor de IA (Google Gemini / DeepSeek). Por isso ele é o controle
natural de dois princípios:

| Princípio | Artigo | Como o harness materializa |
|---|---|---|
| Necessidade | art. 6º, III | Trata apenas o texto enviado; corta em limite de frase (`minimizeForProvider`), nunca envia o prontuário inteiro quando a tarefa não precisa. |
| Segurança / prevenção | art. 6º, VII e VIII | Cópia de trabalho determinística (temperatura 0), checagem zero-LLM de termos sem base (`auditClinicalText`) e `groundingWarnings` antes de salvar. |
| Qualidade dos dados | art. 6º, V | Anti-alucinação: proíbe inventar diagnóstico, método, sigla expandida, conduta. |
| Não discriminação | art. 6º, IX | Não infere raça/etnia, religião, opinião política nem condição de saúde não escrita. |
| Dados sensíveis | art. 5º, II e art. 11 | Evolução/áudio são dados de saúde: somente a rota autenticada e autorizada (tutela da saúde — art. 11, II, "f") produz o texto; IA nunca recebe a base como finalidade própria. |

## 2. Matriz de conformidade

Legenda: ✅ conforme · ⚠️ conforme com ressalva · ❌ pendente (fora do harness).

| # | Exigência legal | Status | Evidência / observação |
|---|---|---|---|
| 1 | Base legal e finalidade específica (art. 6º, I; art. 7º; art. 11, II, "f") | ⚠️ | Dados sensíveis entram por tutela da saúde na execução do contrato. O profissional é controlador; a plataforma é operadora (Política de Privacidade, §4). O **B2C** (paciente como titular) não tem um aceite explícito de base legal no cadastro — pendência de produto. |
| 2 | Necessidade / minimização (art. 6º, III) | ✅ | `minimizeForProvider` + `summarizeMinimization` no resumo do caso; prompts só recebem os campos da tarefa. Sem conteúdo clínico em log — só contagens. |
| 3 | Transparência (art. 6º, VI; art. 9º) | ⚠️ | A Política cita Google/Gemini; **não** cita DeepSeek (roteamento de texto puro em `evolution-llm-fallback.ts`) nem a retenção de áudio. Débito de texto legal, não de código. |
| 4 | Livre acesso / formato (art. 6º, IV; art. 18, II; art. 19) | ⚠️ | O profissional consulta as evoluções pela ficha; não há exportação em formato interoperável do prontuário inteiro. |
| 5 | **Eliminação** (art. 18, IV e VI; art. 16) | ✅ | `deletePatient` apaga paciente e evoluções em cascata; `deleteEvolution` apaga a evolução. Exclusão de conta disponível. |
| 6 | Correção (art. 18, III) | ✅ | `updateEvolution` reescreve a evolução e o profissional pode rejeitar tópicos/`rejected` do resumo. |
| 7 | Revisão de decisão automatizada (art. 20) | ✅ | Toda saída de IA passa por `auditClinicalText` + revisão humana obrigatória; tópicos e resumo são editáveis e itens rejeitados ficam registrados. |
| 8 | Dados de criança/adolescente (art. 14) | ✅ | `src/lib/b2c/minor-consent.ts` (menor de 12 → consentimento do responsável; compartilhamento exige checkbox). |
| 9 | Registro das operações (art. 37) | ⚠️ | Existe log de segurança e de uso de IA (`ai-usage`, `logGeminiUsage`); falta um ROPA formal por finalidade. |
| 10 | Encarregado (art. 41) | ⚠️ | `privacidade@aievolui.com.br` atua como canal; a identidade do encarregado não é divulgada publicamente como exige o §1º. |
| 11 | Segurança (art. 46) | ⚠️ | TLS, segregação por profissional, rate limit e segredos server-only. **Exames são gravados em bucket público** (`patient-exams` → `getPublicUrl`): dado de saúde acessível por URL. Recomendação: bucket privado + signed URL. |
| 12 | Incidente (art. 48) | ⚠️ | Existe `docs/INCIDENT-RESPONSE.md`; falta checklist de comunicação à ANPD e ao titular (prazo de 3 dias úteis úteis conforme Resolução ANPD). |
| 13 | Transferência internacional (art. 33, II, "b") | ⚠️ | Google/Gemini e DeepSeek processam nos EUA. A base seria cláusulas-padrão; elas e a informação prévia ao titular precisam constar da Política. |
| 14 | Término do tratamento / retenção de áudio (art. 15, I e II; art. 16) | ✅ (contrato) | `resolveAudioRetentionDays` (padrão 7 dias, máx. 30, `0` = eliminar no envio) + `isAudioPastRetention` para a limpeza. O job de expurgo deve consumir esses helpers. |

## 3. Mudanças aplicadas nesta auditoria

`src/lib/clinical-harness.ts`:

- `LGPD_MINIMIZATION_RULE` / `CLINICAL_STRICT_EXTRACTION_POLICY_WITH_LGPD` — a política injetada nos
  prompts agora também proíbe completar trecho omitido e repetir dados de terceiros dispensáveis.
- `minimizeForProvider(text, maxChars)` e `summarizeMinimization(fields)` — minimização mensurável antes
  do envio ao provedor, sem registrar conteúdo.
- `resolveAudioRetentionDays`, `audioRetentionDeadline`, `isAudioPastRetention` — prazo de guarda do áudio
  bruto alinhado ao art. 15, I.
- `clipAtSentenceBoundaryWithFlag` — variante que informa se houve corte (`clipAtSentenceBoundary`
  permanece com a mesma assinatura para os demais chamadores).

`src/app/actions/patient.ts` — `updatePatientSummary` passa a usar a política com LGPD e a minimizar
cada evolução com auditoria agregada.

Testes: `src/lib/clinical-harness.test.ts` (26 testes, incluindo 7 novos de LGPD).

## 4. Pendências (produto / jurídico — não são harness)

1. Adicionar **DeepSeek** e a **retenção de áudio** à Política de Privacidade e informar o encarregado.
2. Tornar `patient-exams` privado e servir por URL assinada.
3. Aceite explícito de base legal no fluxo B2C.
4. Exportação do prontuário em formato interoperável (art. 18, II / art. 19).
5. ROPA por finalidade e checklist de incidente com prazo da ANPD.
