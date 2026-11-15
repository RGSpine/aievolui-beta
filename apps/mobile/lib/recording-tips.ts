import { appOrigin } from "@/lib/config";

function formatAudioLimitPhrase(maxAudioMinutes: number): string {
  if (!Number.isFinite(maxAudioMinutes)) return "tempo ilimitado";
  const sec = Math.round(maxAudioMinutes * 60);
  if (sec < 60) return sec === 1 ? "1 segundo" : `${sec} segundos`;
  const m = Math.floor(maxAudioMinutes);
  return m === 1 ? "1 minuto" : `${m} minutos`;
}

const IMAGE_PATHS = [
  "/images/landing/screenshots/light/31- orient áudio 1 light.png",
  "/images/landing/screenshots/light/32- orient áudio 2 light.png",
  "/images/landing/screenshots/light/33- orient áudio 3 light.png",
] as const;

export type RecordingTipStep = {
  caption: string;
  imageUrl: string;
};

export function buildRecordingTipSteps(maxAudioMinutes: number): RecordingTipStep[] {
  const trecho = Number.isFinite(maxAudioMinutes) ? formatAudioLimitPhrase(maxAudioMinutes) : null;
  const origin = appOrigin();
  return [
    {
      caption: "Inicie a gravação",
      imageUrl: `${origin}${encodeURI(IMAGE_PATHS[0])}`,
    },
    {
      caption:
        trecho != null
          ? `Grave até ${trecho} e finalize`
          : "Grave o trecho e finalize quando quiser",
      imageUrl: `${origin}${encodeURI(IMAGE_PATHS[1])}`,
    },
    {
      caption:
        trecho != null
          ? `Se quiser acrescentar mais conteúdos com áudio, toque no botão e grave até ${trecho}, repetindo quantas vezes precisar`
          : "Se quiser acrescentar mais conteúdos com áudio, toque no botão e grave novo trecho, repetindo quantas vezes precisar.",
      imageUrl: `${origin}${encodeURI(IMAGE_PATHS[2])}`,
    },
  ];
}

export function recordingAudioLimitBulletText(maxAudioMinutes: number): string {
  if (!Number.isFinite(maxAudioMinutes)) {
    return "Grave seus áudios em trechos; abaixo está o passo a passo para conteúdos mais longos.";
  }
  const trecho = formatAudioLimitPhrase(maxAudioMinutes);
  return `Grave seus áudios em trechos de ${trecho}; abaixo está o passo a passo para conteúdos que exigem mais tempo.`;
}
