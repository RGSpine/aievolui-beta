import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  buildSpeakerMap,
  consolidateWindowRoles,
  diarizeTranscript,
  flagImplausibleTurns,
  formatDiarizationBlock,
  looksLikeInstruction,
  parseTranscriptTurns,
  serializeTranscriptTurns,
} from "../../src/lib/b2c/consultation-diarization";
import {
  parseDiarizedResponse,
  segmentsToTurns,
} from "../../src/lib/b2c/consultation-diarization-remote-core";

describe("parseTranscriptTurns", () => {
  it("lê turnos marcados e herda papel em linha sem prefixo", () => {
    const turns = parseTranscriptTurns(
      [
        "[P:] Bom dia, como está se sentindo?",
        "Desde a última consulta.",
        "[A:] Sinto dor de cabeça desde segunda.",
        "[?:] [inaudível]",
      ].join("\n"),
    );
    assert.equal(turns.length, 3);
    assert.deepEqual(turns[0], { role: "P", text: "Bom dia, como está se sentindo? Desde a última consulta." });
    assert.equal(turns[1]!.role, "A");
    assert.deepEqual(turns[2], { role: "?", text: "[inaudível]" });
  });

  it("texto sem marcadores vira turno incerto", () => {
    const turns = parseTranscriptTurns("Paciente relata dor.");
    assert.deepEqual(turns, [{ role: "?", text: "Paciente relata dor." }]);
  });

  it("serializa no formato que o extrator reconhece", () => {
    const text = serializeTranscriptTurns([
      { role: "P", text: "Tome de manhã." },
      { role: "A", text: "Certo." },
    ]);
    assert.equal(text, "[P:] Tome de manhã.\n[A:] Certo.");
    assert.equal(/^\s*\[(P|A|\?):\]/m.test(text), true);
  });
});

describe("looksLikeInstruction", () => {
  it("detecta orientação em 2ª pessoa", () => {
    assert.equal(looksLikeInstruction("Tome o remédio depois do almoço"), true);
    assert.equal(looksLikeInstruction("Não pare o anticoagulante"), true);
    assert.equal(looksLikeInstruction("Sinto dor no joelho"), false);
  });
});

describe("flagImplausibleTurns", () => {
  it("rebaixa para incerto quando o mesmo falante se instrui", () => {
    const turns = flagImplausibleTurns([
      { role: "A", text: "Sinto dor no peito." },
      { role: "A", text: "Tome um comprimido a cada 8 horas." },
    ]);
    assert.equal(turns[1]!.role, "?");
  });

  it("não mexe em instrução legítima do profissional", () => {
    const turns = flagImplausibleTurns([
      { role: "P", text: "Tome um comprimido a cada 8 horas." },
    ]);
    assert.equal(turns[0]!.role, "P");
  });
});

describe("buildSpeakerMap", () => {
  it("usa pistas lexicais quando tudo é incerto", () => {
    const map = buildSpeakerMap([
      { role: "?", text: "Vamos medir a sua pressão agora." },
      { role: "?", text: "Tome esse remédio depois do almoço, você pode continuar andando." },
      { role: "?", text: "Sinto dor de cabeça desde segunda." },
    ]);
    assert.equal(map.primary, "P");
    assert.notEqual(map.confidence, "low");
  });

  it("é low e não inventa quando não há sinal", () => {
    const map = buildSpeakerMap([{ role: "?", text: "[inaudível]" }]);
    assert.equal(map.confidence, "low");
  });
});

describe("consolidateWindowRoles", () => {
  it("herda o rótulo firme para continuação em minúscula", () => {
    const merged = consolidateWindowRoles([
      [{ role: "P", text: "Você vai precisar tomar" }],
      [{ role: "?", text: "metformina depois do jantar." }],
    ]);
    assert.equal(merged[1]!.role, "P");
  });

  it("mantém incerto quando o turno parece início de fala nova", () => {
    const merged = consolidateWindowRoles([
      [{ role: "P", text: "Tome esse remédio." }],
      [{ role: "?", text: "Ele toma há dois meses e sente enjoo." }],
    ]);
    assert.equal(merged[1]!.role, "?");
  });

  it("sem rótulo firme anterior nada é inventado", () => {
    const merged = consolidateWindowRoles([
      [{ role: "?", text: "metformina pela manhã." }],
    ]);
    assert.equal(merged[0]!.role, "?");
  });
});

describe("diarizeTranscript + bloco de prompt", () => {
  const transcript = [
    "[P:] Como está a dor no joelho?",
    "[A:] Dói muito desde duas semanas.",
    "[P:] Tome ibuprofeno a cada 8 horas e evite escadas.",
    "[?:] [inaudível]",
  ].join("\n");

  it("conta turnos e proporção de fala do profissional", () => {
    const report = diarizeTranscript(transcript);
    assert.deepEqual(report.counts, { P: 2, A: 1, "?": 1 });
    assert.ok(report.professionalShare > 0);
    assert.ok(report.professionalShare < 1);
  });

  it("bloco proíbe atribuir instrução a [?:]", () => {
    const block = formatDiarizationBlock(diarizeTranscript(transcript));
    assert.ok(block.includes("MAPA DE FALANTES"));
    assert.ok(block.includes("só podem vir de [P:]"));
    assert.ok(block.includes("autoria não foi confirmada"));
  });
});

describe("diarização remota", () => {
  it("normaliza resposta do Deepgram", () => {
    const segments = parseDiarizedResponse("deepgram", {
      results: {
        utterances: [
          { speaker: 0, start: 0, end: 2, transcript: "Como está a dor?" },
          { speaker: 1, start: 2, end: 5, transcript: "Dói desde ontem." },
          { speaker: 0, start: 5, end: 8, transcript: "Vou receitar um anti-inflamatório." },
        ],
      },
    });
    assert.equal(segments.length, 3);
    assert.deepEqual(segments[1], { speaker: "1", start: 2, end: 5, text: "Dói desde ontem." });
  });

  it("mapeia speakers para P/A com massa de fala", () => {
    const { turns, speakerMap } = segmentsToTurns([
      { speaker: "0", start: 0, end: 2, text: "Bom dia, pode se sentar." },
      { speaker: "1", start: 2, end: 4, text: "Obrigado." },
    ]);
    assert.deepEqual(turns.map((turn) => turn.role), ["P", "A"]);
    assert.equal(speakerMap.confidence, "low");
  });

  it("inverte P/A quando as pistas lexicais apontam o contrário", () => {
    const { turns } = segmentsToTurns([
      // speaker 0 fala pouco mas examina; speaker 1 só relata
      { speaker: "1", start: 0, end: 10, text: "Sinto dor de cabeça desde segunda e eu tenho sentido enjoo." },
      { speaker: "0", start: 10, end: 14, text: "Vamos medir a sua pressão agora. Tome esse remédio depois do almoço, você deve reduzir o sal em 30 dias." },
    ]);
    const professional = turns.find((turn) => turn.text.includes("Vamos medir"));
    assert.equal(professional?.role, "P");
  });
});
