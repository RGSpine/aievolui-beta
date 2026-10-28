/** Última área aberta no app instalado (paciente ou consultório). */
export const APP_AREA_COOKIE = "aievolui_area";

/** Mesma janela longa dos cookies de autenticação do PWA. */
export const APP_AREA_MAX_AGE_SEC = 60 * 60 * 24 * 400;

export type AppArea = "patient" | "professional";
