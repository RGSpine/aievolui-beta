import * as React from "react"
import { Slot } from "@radix-ui/react-slot"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

/**
 * Relevo visível: borda vs fundo + sombras mais fortes. REVERTER: ver histórico git.
 */
const UI_DEPTH_BTN_SOLID =
  "border-2 border-blue-950/35 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.35),0_0_0_1px_rgba(15,23,42,0.08),0_4px_12px_-4px_rgba(15,23,42,0.18),0_12px_28px_-10px_rgba(15,23,42,0.15)] " +
  "dark:border-blue-200/35 dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.18),0_0_0_1px_rgba(0,0,0,0.35),0_6px_18px_-4px_rgba(0,0,0,0.45),0_16px_36px_-12px_rgba(0,0,0,0.38)] " +
  "active:translate-y-px active:shadow-[inset_0_3px_8px_rgba(0,0,0,0.18)] dark:active:shadow-[inset_0_3px_10px_rgba(0,0,0,0.45)]"

const UI_DEPTH_BTN_DESTRUCTIVE =
  "border-2 border-red-950/45 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.25),0_4px_14px_-4px_rgba(127,29,29,0.35),0_12px_28px_-8px_rgba(127,29,29,0.25)] " +
  "dark:border-red-200/35 dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_6px_18px_-4px_rgba(0,0,0,0.45),0_16px_36px_-12px_rgba(0,0,0,0.35)] " +
  "active:translate-y-px"

const UI_DEPTH_BTN_SECONDARY =
  "border-2 border-cyan-950/30 shadow-[inset_0_1px_0_0_rgba(255,255,255,0.3),0_4px_12px_-4px_rgba(15,23,42,0.14),0_12px_28px_-10px_rgba(15,23,42,0.12)] " +
  "dark:border-cyan-200/25 dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.12),0_6px_18px_-4px_rgba(0,0,0,0.4),0_16px_36px_-12px_rgba(0,0,0,0.32)] " +
  "active:translate-y-px"

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-medium transition-[box-shadow,transform,colors,opacity] duration-200 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default: `bg-primary text-primary-foreground hover:bg-primary/90 ${UI_DEPTH_BTN_SOLID}`,
        destructive: `bg-destructive text-white hover:bg-destructive/90 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/60 ${UI_DEPTH_BTN_DESTRUCTIVE}`,
        outline:
          "border-2 border-slate-400 bg-background hover:bg-accent hover:text-accent-foreground dark:border-slate-500 dark:bg-input/30 dark:hover:bg-input/50 " +
          "shadow-[inset_0_1px_0_0_rgba(255,255,255,0.65),0_0_0_1px_rgba(15,23,42,0.06),0_5px_14px_-4px_rgba(15,23,42,0.16),0_14px_32px_-12px_rgba(15,23,42,0.12)] " +
          "dark:shadow-[inset_0_1px_0_0_rgba(255,255,255,0.1),0_0_0_1px_rgba(0,0,0,0.4),0_8px_22px_-6px_rgba(0,0,0,0.45),0_20px_40px_-14px_rgba(0,0,0,0.35)] " +
          "active:translate-y-px",
        secondary: `bg-secondary text-secondary-foreground hover:bg-secondary/80 ${UI_DEPTH_BTN_SECONDARY}`,
        ghost:
          "border-2 border-transparent shadow-none hover:border-slate-300/80 hover:bg-accent hover:text-accent-foreground hover:shadow-[0_6px_16px_-6px_rgba(15,23,42,0.12)] dark:hover:border-slate-600 dark:hover:bg-accent/50 dark:hover:shadow-[0_8px_20px_-6px_rgba(0,0,0,0.4)]",
        link: "text-primary underline-offset-4 hover:underline border-0 border-transparent shadow-none",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-md px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
