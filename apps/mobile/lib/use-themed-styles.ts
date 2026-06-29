import { useMemo } from "react";
import {
  StyleSheet,
  type ImageStyle,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { useMobileTheme, type MobileTheme } from "@/lib/use-mobile-theme";

type NamedStyles<T> = { [P in keyof T]: ViewStyle | TextStyle | ImageStyle };

export function useThemedStyles<T extends NamedStyles<T>>(
  factory: (theme: MobileTheme) => T,
): T {
  const theme = useMobileTheme();
  return useMemo(() => StyleSheet.create(factory(theme)), [theme, factory]);
}
