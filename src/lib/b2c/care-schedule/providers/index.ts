import type { CareScheduleProvider } from "../types";
import { vaccinesPniProvider } from "./vaccines-pni";
import { milestonesDnpmProvider } from "./milestones-dnpm";
import { prenatalProvider } from "./prenatal";

/** Providers plugáveis — desligáveis por feature flag. */
export const DEFAULT_CARE_SCHEDULE_PROVIDERS: CareScheduleProvider[] = [
  vaccinesPniProvider,
  milestonesDnpmProvider,
  prenatalProvider,
];

export {
  vaccinesPniProvider,
  milestonesDnpmProvider,
  prenatalProvider,
};
