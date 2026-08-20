"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Bell, CalendarDays, ListChecks, Loader2, Settings } from "lucide-react";
import { cn } from "@/lib/utils";
import { getDashboardNotifications } from "@/app/actions/dashboard-notifications";
import type { DashboardNotificationItem } from "@/lib/dashboard-notifications";

function kindIcon(kind: DashboardNotificationItem["kind"]) {
  switch (kind) {
    case "appointment":
      return CalendarDays;
    case "action_item":
      return ListChecks;
    default:
      return Settings;
  }
}

/**
 * Sino unificado no chrome do dashboard (Menu Principal, Pacientes, Nova Evolução, Ester, Agenda, …).
 */
export function DashboardNotificationsBell() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [items, setItems] = useState<DashboardNotificationItem[]>([]);
  const [count, setCount] = useState(0);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await getDashboardNotifications();
      if ("error" in res) {
        setItems([]);
        setCount(0);
        return;
      }
      setItems(res.items);
      setCount(res.count);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load, pathname]);

  useEffect(() => {
    if (!open) return;
    void load();
  }, [open, load]);

  const badge = count > 9 ? "9+" : count > 0 ? String(count) : null;

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className={cn(
          "relative flex h-9 min-w-9 min-touch items-center justify-center rounded-lg border border-border bg-card px-2",
          "shadow-[var(--shadow-elevation-1)] transition-[box-shadow,transform] hover:shadow-[var(--shadow-elevation-2)]",
          "focus:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background",
          "active:scale-[0.98]",
        )}
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={
          count > 0
            ? `Notificações: ${count} pendente${count === 1 ? "" : "s"}`
            : "Notificações"
        }
        title="Notificações"
      >
        <Bell className="h-4 w-4 shrink-0 text-foreground" aria-hidden />
        {badge ? (
          <span
            className={cn(
              "absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full",
              "bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground",
            )}
          >
            {badge}
          </span>
        ) : null}
      </button>

      {open ? (
        <>
          <div
            className="fixed inset-0 z-[110]"
            aria-hidden
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-label="Central de notificações"
            className={cn(
              "absolute right-0 top-full z-[120] mt-2 w-[min(22rem,calc(100vw-1.5rem))] overflow-hidden rounded-xl",
              "border border-border bg-popover shadow-[var(--shadow-elevation-3)]",
            )}
          >
            <div className="flex items-center justify-between border-b border-border px-3 py-2.5">
              <p className="text-sm font-semibold text-foreground">Notificações</p>
              <Link
                href="/dashboard/profile#notificacoes-push"
                onClick={() => setOpen(false)}
                className="text-xs font-medium text-primary hover:underline"
              >
                Push
              </Link>
            </div>

            <div className="max-h-[min(24rem,70vh)] overflow-y-auto">
              {loading && items.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-3 py-8 text-sm text-muted-foreground">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden />
                  Carregando…
                </div>
              ) : items.length === 0 ? (
                <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                  Nenhuma notificação no momento.
                </p>
              ) : (
                <ul className="divide-y divide-border p-1">
                  {items.map((item) => {
                    const Icon = kindIcon(item.kind);
                    return (
                      <li key={item.id}>
                        <Link
                          href={item.href}
                          onClick={() => setOpen(false)}
                          className={cn(
                            "flex min-h-[2.75rem] gap-2.5 rounded-lg px-2.5 py-2.5 transition-colors",
                            "hover:bg-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                          )}
                        >
                          <span
                            className={cn(
                              "mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border",
                              item.priority === "high"
                                ? "bg-warning/15 text-warning"
                                : item.kind === "appointment"
                                  ? "bg-primary/10 text-primary"
                                  : item.kind === "action_item"
                                    ? "bg-clinical/15 text-clinical"
                                    : "bg-muted text-muted-foreground",
                            )}
                          >
                            <Icon className="h-4 w-4" aria-hidden />
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium leading-snug text-foreground">
                              {item.title}
                            </span>
                            <span className="mt-0.5 block text-xs leading-snug text-muted-foreground line-clamp-2">
                              {item.body}
                            </span>
                          </span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
