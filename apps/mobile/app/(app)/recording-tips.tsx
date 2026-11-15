import { useCallback, useEffect, useState } from "react";
import {
  ActivityIndicator,
  Image,
  Pressable,
  ScrollView,
  Text,
  View,
} from "react-native";
import { router, type Href } from "expo-router";
import { ApiClientError, fetchMe } from "@/lib/api-client";
import { getAccessToken } from "@/lib/auth";
import {
  buildRecordingTipSteps,
  recordingAudioLimitBulletText,
  type RecordingTipStep,
} from "@/lib/recording-tips";
import { clinicalCalmTouch } from "@/lib/design-tokens";
import { useMobileTheme } from "@/lib/use-mobile-theme";
import { useThemedStyles } from "@/lib/use-themed-styles";
import type { MobileTheme } from "@/lib/use-mobile-theme";

export default function RecordingTipsScreen() {
  const theme = useMobileTheme();
  const styles = useThemedStyles(createStyles);
  const [steps, setSteps] = useState<RecordingTipStep[]>([]);
  const [intro, setIntro] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    try {
      const token = await getAccessToken();
      if (!token) {
        router.replace("/login");
        return;
      }
      const me = await fetchMe().catch(() => null);
      const minutes = me?.plan.limits.maxAudioMinutes ?? 2;
      setIntro(recordingAudioLimitBulletText(minutes));
      setSteps([...buildRecordingTipSteps(minutes)]);
    } catch (e) {
      if (e instanceof ApiClientError && e.status === 401) {
        router.replace("/login");
        return;
      }
      setIntro(recordingAudioLimitBulletText(2));
      setSteps([...buildRecordingTipSteps(2)]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container} contentContainerStyle={styles.content}>
      <Text style={styles.title}>Dicas de gravação</Text>
      <Text style={styles.hint}>{intro}</Text>

      {steps.map((step, index) => (
        <View key={step.caption} style={styles.card}>
          <Text style={styles.step}>Passo {index + 1}</Text>
          <Text style={styles.caption}>{step.caption}</Text>
          <Image
            source={{ uri: step.imageUrl }}
            style={styles.image}
            resizeMode="contain"
            accessibilityLabel={step.caption}
          />
        </View>
      ))}

      <Pressable style={styles.primary} onPress={() => router.push("/(app)/evolution" as Href)}>
        <Text style={styles.primaryText}>Ir para Nova Evolução</Text>
      </Pressable>
    </ScrollView>
  );
}

function createStyles(t: MobileTheme) {
  return {
    container: { flex: 1, backgroundColor: t.background },
    content: { padding: 16, gap: 12, paddingBottom: 40 },
    center: {
      flex: 1,
      alignItems: "center" as const,
      justifyContent: "center" as const,
      backgroundColor: t.background,
    },
    title: { fontSize: 22, fontWeight: "800" as const, color: t.foreground },
    hint: { color: t.mutedForeground, fontSize: 14, lineHeight: 20 },
    card: {
      backgroundColor: t.card,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: t.border,
      padding: 12,
      gap: 8,
    },
    step: { color: t.primary, fontWeight: "800" as const, fontSize: 12 },
    caption: { color: t.foreground, fontSize: 15, lineHeight: 22, fontWeight: "600" as const },
    image: {
      width: "100%" as unknown as number,
      height: 220,
      backgroundColor: t.background,
      borderRadius: 8,
    },
    primary: {
      marginTop: 4,
      backgroundColor: t.primary,
      borderRadius: 10,
      minHeight: clinicalCalmTouch.minSizePx,
      alignItems: "center" as const,
      justifyContent: "center" as const,
    },
    primaryText: { color: t.primaryForeground, fontWeight: "700" as const },
  };
}
