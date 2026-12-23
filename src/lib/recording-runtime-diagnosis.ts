/**
 * Diagnóstico de quanto tempo uma gravação aguenta no aparelho.
 *
 * A aplicação já não é o gargalo (janelas no servidor + upload de 25 MB). O teto
 * prático vem do navegador: quando a página sai para background ou o ecrã apaga,
 * o Chrome/Safari podem encerrar a captura do microfone. O `MediaRecorder` fica
 * `inactive` sem disparar `stop` e o Blob em memória é perdido.
 *
 * Por isso: wake lock + tela acesa + não trocar de app = 30–40 min no Android.
 */

export type RecordingRuntimeProfile =
  | "chrome_android"
  | "pwa_android"
  | "safari_ios"
  | "desktop";

export type RecordingRuntimeDiagnosis = {
  profile: RecordingRuntimeProfile;
  /** Duração em que a captura costuma seguir sem interrupção (tela acesa). */
  comfortableMinutes: number;
  /** Teto em que recomendamos parar e abrir outro registro. */
  recommendedMaxMinutes: number;
  /** Trocar de app/minimizar interrompe a captura? */
  backgroundBreaksCapture: boolean;
  /** Texto curto e acionável para a UI. */
  summary: string;
};

function detectPwa(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  try {
    return window.matchMedia("(display-mode: standalone)").matches;
  } catch {
    return false;
  }
}

export function diagnoseRecordingRuntime(
  userAgent: string = typeof navigator !== "undefined" ? navigator.userAgent : "",
  pwa: boolean = detectPwa(),
): RecordingRuntimeDiagnosis {
  const isIOS =
    /iPad|iPhone|iPod/.test(userAgent) ||
    (/MacIntel/.test(userAgent) &&
      typeof navigator !== "undefined" &&
      navigator.maxTouchPoints > 1);
  const isAndroid = /Android/i.test(userAgent);

  if (isIOS) {
    return {
      profile: "safari_ios",
      comfortableMinutes: 15,
      recommendedMaxMinutes: 20,
      backgroundBreaksCapture: true,
      summary:
        "iPhone/iPad: o Safari corta o microfone quando o ecrã apaga. Grave em blocos de 15–20 min.",
    };
  }
  if (isAndroid) {
    return pwa
      ? {
          profile: "pwa_android",
          comfortableMinutes: 30,
          recommendedMaxMinutes: 40,
          backgroundBreaksCapture: true,
          summary:
            "PWA Android: com o ecrã aceso grava 30–40 min. Trocar de app interrompe.",
        }
      : {
          profile: "chrome_android",
          comfortableMinutes: 30,
          recommendedMaxMinutes: 40,
          backgroundBreaksCapture: true,
          summary:
            "Chrome Android: com o ecrã aceso grava 30–40 min. Não minimize durante a consulta.",
        };
  }
  return {
    profile: "desktop",
    comfortableMinutes: 40,
    recommendedMaxMinutes: 45,
    backgroundBreaksCapture: false,
    summary:
      "Desktop: o risco é a aba ir para background — mantenha-a visível.",
  };
}
