import { useColorScheme } from "react-native";
import { clinicalCalmColors } from "@/lib/design-tokens";

export type MobileTheme = (typeof clinicalCalmColors)[keyof typeof clinicalCalmColors];

/** Tema Clinical Calm no mobile — segue esquema claro/escuro do sistema. */
export function useMobileTheme(): MobileTheme {
  const scheme = useColorScheme();
  return scheme === "light" ? clinicalCalmColors.light : clinicalCalmColors.dark;
}
