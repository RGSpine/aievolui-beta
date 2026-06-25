/**
 * Botões outline legíveis no financeiro — contraste em fundos escuros e sobre `dark:text-slate-50` herdado.
 * Mesmo padrão da agenda (`agendaOutlineColors`).
 */
const financeOutlineColors =
  "bg-white text-slate-900 border border-slate-300 shadow-sm " +
  "hover:bg-slate-50 hover:text-slate-900 " +
  "dark:bg-white dark:text-slate-900 dark:border-slate-300 dark:hover:bg-slate-100 dark:hover:text-slate-900 " +
  "[&_svg]:text-slate-900 dark:[&_svg]:text-slate-900";

/** Sobrescreve variant outline do shadcn (fundo translúcido + hover accent). */
export const financeOutlineBtnClass = financeOutlineColors;

/** Labels «ficheiro» / «câmara» com a mesma aparência de botão outline. */
export const financeOutlineLabelBtnClass =
  `${financeOutlineColors} inline-flex h-8 cursor-pointer items-center rounded-md px-2.5 text-xs font-medium`;

/** Label de anexo um pouco maior (agente financeiro). */
export const financeOutlineLabelBtnMdClass =
  `${financeOutlineColors} inline-flex cursor-pointer items-center rounded-md px-3 py-2 text-sm font-medium`;
