import type { Part } from "@google/generative-ai";
import { generateContentSafeWithModelFallback } from "@/lib/gemini";
import { formatAiProviderErrorForUser } from "@/lib/ai-provider-user-message";
import {
  schedulingModelOutputSchema,
  type SchedulingModelOutput,
} from "@/lib/scheduling-intent-schema";

export type SchedulingPatientContext = { id: string; name: string };

function stripJsonFences(raw: string): string {
  return raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();
}

function parseModelJson(text: string): unknown {
  try {
    return JSON.parse(stripJsonFences(text));
  } catch {
    return null;
  }
}

function buildPrompt(patients: SchedulingPatientContext[]): string {
  const patientList =
    patients.length > 0
      ? patients.map((p) => `- ${p.name}`).join("\n")
      : "(nenhum paciente cadastrado)";

  return `
Extrais intenções de AGENDAMENTO de consulta a partir do áudio ou imagem (anotações, agenda em papel, pedidos de exame com data).

Pacientes já cadastrados (referência; o nome no áudio pode NÃO estar nesta lista):
${patientList}

Regras:
- action "create" só se houver pedido claro de marcar consulta/sessão/retorno.
- action "none" se for só exame clínico sem agendamento.
- action "ambiguous" só se faltar data, nome do paciente OU horário no pedido.
- patientNameGuess: transcreve o nome ouvido (primeira consulta / paciente novo é permitido — não precisa estar na lista).
- dateExpression em pt-BR: copie a expressão ouvida quando possível — "hoje", "amanhã", "essa terça", "esta quinta", "próxima segunda", "26/05", "dia 26", "30 de abril". O servidor resolve no timezone America/Sao_Paulo ("essa terça" = terça ainda por vir na semana civil).
- timeExpression: OBRIGATÓRIO quando houver agendamento — transcreva a hora dita ("16h", "16:00", "às 16"). Nunca omita se o utilizador disse a hora. Não uses horários de interface ou suposições.
- durationMinutes: padrão 60 se não disser.
- appointments: lista com UMA entrada por paciente/horário (várias marcações no mesmo áudio = vários objetos no array).
- Vários pacientes na mesma frase: repete dateExpression em cada entrada (ex.: todos "amanhã") mas timeExpression e patientNameGuess distintos por slot.
- NUNCA juntes dois pacientes num único objeto; NUNCA inventes horário que não foi dito.
- NUNCA afirmes que o horário está livre.
- confidenceOverall entre 0 e 1.

Exemplo (áudio): "Marque para amanhã às 08:30 o Caio, às 09:30 o Victor e às 10:30 a Viviane"
Resposta esperada (action "create", 3 itens):
{
  "action": "create",
  "appointments": [
    { "patientNameGuess": "Caio", "dateExpression": "amanhã", "timeExpression": "08:30", "durationMinutes": 60, "title": null },
    { "patientNameGuess": "Victor", "dateExpression": "amanhã", "timeExpression": "09:30", "durationMinutes": 60, "title": null },
    { "patientNameGuess": "Viviane", "dateExpression": "amanhã", "timeExpression": "10:30", "durationMinutes": 60, "title": null }
  ],
  "transcriptOrSummary": "Três consultas amanhã: Caio 08:30, Victor 09:30, Viviane 10:30.",
  "confidenceOverall": 0.9
}

JSON EXACTO (schema final — segue o exemplo acima quando houver múltiplos horários):
{
  "action": "create" | "none" | "ambiguous",
  "appointments": [
    {
      "patientNameGuess": string | null,
      "dateExpression": string | null,
      "timeExpression": string | null,
      "durationMinutes": number | null,
      "title": string | null
    }
  ],
  "transcriptOrSummary": string | null,
  "confidenceOverall": number
}
`.trim();
}

export async function extractSchedulingIntent(params: {
  patients: SchedulingPatientContext[];
  audio?: { base64: string; mimeType: string };
  images?: Array<{ base64: string; mimeType: string }>;
}): Promise<{ ok: true; data: SchedulingModelOutput } | { ok: false; error: string }> {
  const { patients, audio, images = [] } = params;
  if (!audio && images.length === 0) {
    return { ok: false, error: "Envie áudio ou imagem." };
  }

  const parts: Part[] = [{ text: buildPrompt(patients) }];

  if (audio?.base64) {
    parts.push({
      inlineData: { mimeType: audio.mimeType || "audio/webm", data: audio.base64 },
    });
    parts.push({ text: "(áudio acima — extrai agendamentos)" });
  }

  if (images.length > 0) {
    parts.push({ text: "Anexos (fotos de anotações/agenda/exames) para OCR:" });
    for (const img of images) {
      parts.push({
        inlineData: { mimeType: img.mimeType, data: img.base64 },
      });
    }
  }

  try {
    const { result } = await generateContentSafeWithModelFallback(
      {
        systemInstruction: `
És assistente de agenda clínica no Brasil (timezone America/Sao_Paulo).
Respondes apenas JSON válido, sem markdown.
Pacientes novos (ainda sem ficha) são permitidos: extrai o nome dito no áudio em patientNameGuess.
A lista de cadastrados serve só como referência de grafia.
Se o profissional pedir vários horários no mesmo áudio (ex.: Caio 08:30, Victor 09:30, Viviane 10:30 amanhã), devolve um objeto em appointments por cada par nome+hora; não colapses num único item.
Cada agendamento exige timeExpression próprio — nunca omitas a hora dita para cada paciente.
`.trim(),
        generationConfig: {
          temperature: 0.12,
          responseMimeType: "application/json",
        },
      },
      parts,
      120_000,
    );

    const text = result.response.text();
    if (!text?.trim()) {
      return { ok: false, error: "Modelo não devolveu conteúdo." };
    }
    const json = parseModelJson(text);
    const parsed = schedulingModelOutputSchema.safeParse(json);
    if (!parsed.success) {
      return { ok: false, error: "Resposta da IA não pôde ser validada." };
    }
    return { ok: true, data: parsed.data };
  } catch (e) {
    return { ok: false, error: formatAiProviderErrorForUser(e) };
  }
}
