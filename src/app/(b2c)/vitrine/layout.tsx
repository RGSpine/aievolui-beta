import type { ReactNode } from "react";

/**
 * Layout da vitrine Yield Management (B2C).
 */
export default function VitrineLayout({ children }: { children: ReactNode }) {
  return <div data-b2c-surface="vitrine">{children}</div>;
}
