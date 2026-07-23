/**
 * Layout local de /dashboard/planos.
 *
 * Não redireciona com base no texto de `plan` (BASICO/PENDING/…).
 * Quem decide acesso ao produto é o layout pai + Stripe
 * (`stripeSubscriptionId` / `needsBasicoCheckout`).
 * Permanecer nesta rota é o comportamento correto pré-checkout.
 */
export default function PlanosLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
