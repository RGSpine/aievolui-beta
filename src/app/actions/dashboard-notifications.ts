"use server";

import { getAuthenticatedDbUserId } from "@/lib/patient-ownership";
import {
  buildDashboardNotificationsFeed,
  type DashboardNotificationsFeed,
} from "@/lib/dashboard-notifications";

export async function getDashboardNotifications(): Promise<
  DashboardNotificationsFeed | { error: string }
> {
  const userId = await getAuthenticatedDbUserId();
  if (!userId) {
    return { error: "Não autenticado." };
  }

  try {
    return await buildDashboardNotificationsFeed(userId);
  } catch (e) {
    console.error("[getDashboardNotifications]", e);
    return { error: "Não foi possível carregar as notificações." };
  }
}
