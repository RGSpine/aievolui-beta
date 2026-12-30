"use client";

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  Activity,
  CalendarCheck,
  CalendarClock,
  GitBranch,
  LayoutGrid,
  MessageCircle,
  Mic,
  NotebookPen,
  Sparkles,
  Stethoscope,
  ShieldCheck,
  UserRound,
  Link2,
  Users,
  MessageCircle as MessageCircleIcon,
  X,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { clinicalPanelTransition } from "@/design/motion-presets";
import { useReducedMotion } from "@/lib/use-reduced-motion";
import { cn } from "@/lib/utils";

const PATIENT_MAP_NAV: ReadonlyArray<{
  href: string;
  label: string;
  icon: LucideIcon;
}> = [
  { href: "/mapa-saude", label: "Início", icon: LayoutGrid },
  { href: "/mapa-saude/captar", label: "Captar", icon: Mic },
  { href: "/mapa-saude/estado", label: "Estado", icon: Sparkles },
  { href: "/mapa-saude/hoje", label: "Hoje", icon: Activity },
  { href: "/mapa-saude/cronograma", label: "Cronograma", icon: CalendarCheck },
  { href: "/mapa-saude/relato", label: "Relato", icon: NotebookPen },
  { href: "/mapa-saude/agenda", label: "Agenda", icon: CalendarClock },
  { href: "/mapa-saude/consultas", label: "Consultas", icon: Stethoscope },
  { href: "/mapa-saude/linha", label: "Linha", icon: GitBranch },
  { href: "/mapa-saude/perguntas", label: "Perguntas", icon: MessageCircle },
  { href: "/mapa-saude/vinculos", label: "Vinculações", icon: Link2 },
  { href: "/mapa-saude/familia", label: "Família", icon: Users },
  { href: "/mapa-saude/whatsapp", label: "WhatsApp", icon: MessageCircleIcon },
  { href: "/mapa-saude/perfil", label: "Meu perfil", icon: UserRound },
  { href: "/mapa-saude/privacidade", label: "Privacidade", icon: ShieldCheck },
];

type Props = {
  variant?: "docked" | "overlay";
  onNavigate?: () => void;
};

export function PatientMapSidebar({ variant = "docked", onNavigate }: Props) {
  const reduced = useReducedMotion();
  const pathname = usePathname();
  const isOverlay = variant === "overlay";

  const aside = (
    <aside
      className={cn(
        "flex w-60 shrink-0 flex-col border-r border-border bg-card xl:w-64",
        isOverlay
          ? "fixed bottom-0 left-0 top-16 z-40 shadow-[var(--shadow-elevation-3)]"
          : "sticky top-16 hidden h-[calc(100dvh-4rem)] lg:flex",
      )}
      aria-label="Funções do Mapa de Saúde"
    >
      <div className="flex shrink-0 items-start justify-between gap-2 border-b border-border px-4 py-4 xl:px-5 xl:py-5">
        <Link
          href="/mapa-saude"
          className="inline-flex min-w-0 items-center gap-2.5"
          onClick={isOverlay ? onNavigate : undefined}
        >
          <Image
            src="/logo-light.png"
            alt=""
            width={258}
            height={168}
            className="block h-8 w-auto shrink-0 object-contain object-left dark:hidden xl:h-9"
            unoptimized
          />
          <Image
            src="/logo-dark.png"
            alt=""
            width={264}
            height={183}
            className="hidden h-8 w-auto shrink-0 object-contain object-left dark:block xl:h-9"
            unoptimized
          />
          <span className="truncate text-xl font-bold leading-tight text-foreground xl:text-2xl">
            AI.Evolui
          </span>
        </Link>
        {isOverlay && onNavigate ? (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            onClick={onNavigate}
            className="shrink-0 text-muted-foreground hover:text-foreground"
            aria-label="Fechar menu lateral"
          >
            <X className="h-4 w-4" aria-hidden />
          </Button>
        ) : null}
      </div>

      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-3 py-4 [scrollbar-gutter:stable]">
        <ul className="space-y-1">
          {PATIENT_MAP_NAV.map((item) => {
            const Icon = item.icon;
            const active =
              item.href === "/mapa-saude"
                ? pathname === "/mapa-saude"
                : pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  className={cn(
                    "flex min-h-[2.75rem] items-center gap-3 rounded-lg px-3 py-2.5 text-sm transition-colors",
                    active
                      ? "bg-primary/10 font-medium text-primary ring-1 ring-primary/20"
                      : "text-foreground hover:bg-muted",
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" aria-hidden />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </aside>
  );

  if (!isOverlay) return aside;
  if (reduced) return aside;

  return (
    <motion.div
      initial={{ x: "-100%" }}
      animate={{ x: 0 }}
      exit={{ x: "-100%" }}
      transition={clinicalPanelTransition}
    >
      {aside}
    </motion.div>
  );
}

export function PatientMapSidebarBackdrop({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const reduced = useReducedMotion();
  if (!open) return null;
  if (reduced) {
    return (
      <button
        type="button"
        className="fixed inset-0 z-30 bg-black/50"
        onClick={onClose}
        aria-label="Fechar menu lateral"
      />
    );
  }
  return (
    <motion.button
      type="button"
      className="fixed inset-0 z-30 bg-black/50 backdrop-blur-[1px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={clinicalPanelTransition}
      onClick={onClose}
      aria-label="Fechar menu lateral"
    />
  );
}

export function PatientMapSidebarPresence({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  return (
    <>
      <AnimatePresence>
        {open ? <PatientMapSidebarBackdrop key="backdrop" open onClose={onClose} /> : null}
      </AnimatePresence>
      <AnimatePresence>
        {open ? (
          <PatientMapSidebar key="overlay-sidebar" variant="overlay" onNavigate={onClose} />
        ) : null}
      </AnimatePresence>
    </>
  );
}
