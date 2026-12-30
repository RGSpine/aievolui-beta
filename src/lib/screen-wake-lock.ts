/**
 * Mantém o ecrã ligado durante gravação/processamento longo (Screen Wake Lock API).
 * Safari iOS 16.4+ / Chrome Android — best-effort; ignora silenciosamente se indisponível.
 *
 * O sentinel do Wake Lock é **perdido** quando a página vai para background ou o
 * ecrã apaga (a spec libera automaticamente). Por isso devolvemos um handle vivo,
 * que se re-adquire sozinho no `visibilitychange` — senão a consulta de 30 min
 * só mantinha o ecrã ligado nos primeiros minutos.
 */

export type ScreenWakeLockHandle = {
  release: () => Promise<void>;
  isHeld: () => boolean;
};

type WakeLockSentinelLike = {
  released: boolean;
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
};

async function acquireSentinel(): Promise<WakeLockSentinelLike | null> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
    return null;
  }
  try {
    const sentinel = (await navigator.wakeLock.request(
      "screen",
    )) as unknown as WakeLockSentinelLike;
    return sentinel;
  } catch {
    return null;
  }
}

export async function requestScreenWakeLock(): Promise<ScreenWakeLockHandle | null> {
  if (typeof navigator === "undefined" || !("wakeLock" in navigator)) {
    return null;
  }

  let sentinel = await acquireSentinel();
  if (!sentinel) return null;
  let released = false;

  const onVisibilityChange = () => {
    if (released) return;
    if (typeof document !== "undefined" && document.visibilityState !== "visible") {
      return;
    }
    if (sentinel && !sentinel.released) return;
    void acquireSentinel().then((next) => {
      // Corrida: usuário liberou enquanto re-adquiríamos.
      if (!next) return;
      if (released) {
        void next.release().catch(() => undefined);
        return;
      }
      sentinel = next;
    });
  };

  if (typeof document !== "undefined") {
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  const release = async () => {
    if (released) return;
    released = true;
    if (typeof document !== "undefined") {
      document.removeEventListener("visibilitychange", onVisibilityChange);
    }
    try {
      await sentinel?.release();
    } catch {
      /* já libertado */
    }
  };

  return {
    release,
    isHeld: () => !released && Boolean(sentinel) && !sentinel?.released,
  };
}
