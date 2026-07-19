"use client";

import { RecurringExpensesPanel } from "@/components/dashboard/finances/RecurringExpensesPanel";
import { financeOutlineBtnClass } from "./finance-outline-btn";

export function FinanceConfigurePanel({
  financePlan,
  onRecurringChanged,
}: {
  financePlan: {
    maxAudioMinutes: number;
    officeFinanceAllowsImageUpload: boolean;
  } | null;
  onRecurringChanged: () => void;
}) {
  return (
    <RecurringExpensesPanel
      allowImageUpload={financePlan?.officeFinanceAllowsImageUpload ?? false}
      maxAudioMinutes={financePlan?.maxAudioMinutes ?? 120}
      outlineBtnClass={financeOutlineBtnClass}
      onChanged={onRecurringChanged}
    />
  );
}
