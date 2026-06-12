import { buildCouponPricePreview } from "@/lib/coupon-display";

type Props = {
  /** Valor exibido como /mês (mensal ou equivalente mensal no anual). */
  perMonthPrice: string;
  annualTotalPrice?: string;
  isAnnual: boolean;
  discountPercent: number | null;
};

export function PlanPriceDisplay({
  perMonthPrice,
  annualTotalPrice,
  isAnnual,
  discountPercent,
}: Props) {
  if (!discountPercent || discountPercent <= 0) {
    return (
      <div className="mt-4">
        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          R$ {perMonthPrice}
        </span>
        <span className="ml-1 text-sm text-slate-500 dark:text-slate-400">/mês</span>
        {isAnnual && annualTotalPrice ? (
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Cobrado anualmente: R$ {annualTotalPrice}
          </p>
        ) : null}
      </div>
    );
  }

  const monthlyPreview = buildCouponPricePreview(perMonthPrice, discountPercent);
  const annualPreview =
    isAnnual && annualTotalPrice
      ? buildCouponPricePreview(annualTotalPrice, discountPercent)
      : null;

  return (
    <div className="mt-4 space-y-1">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-xl font-medium text-slate-600 line-through dark:text-slate-400">
          R$ {monthlyPreview.original}
        </span>
        <span className="text-3xl font-bold text-slate-900 dark:text-slate-100">
          R$ {monthlyPreview.discounted}
        </span>
        <span className="text-sm text-slate-500 dark:text-slate-400">/mês</span>
        <span className="text-sm font-semibold text-green-600 dark:text-green-400">
          {discountPercent}%
        </span>
      </div>
      {annualPreview ? (
        <p className="text-xs text-slate-500 dark:text-slate-400">
          <span className="text-slate-600 line-through dark:text-slate-400">
            Cobrado anualmente: R$ {annualPreview.original}
          </span>{" "}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            R$ {annualPreview.discounted}
          </span>
        </p>
      ) : null}
    </div>
  );
}
