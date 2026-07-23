/**
 * @deprecated Free acabou. Este script NÃO deve mais ser executado —
 * gravaria plan=BASICO em massa e quebraria a trava do Stripe.
 * Novos usuários nascem com plan=null + accountStatus=INCOMPLETE.
 *
 * Ativação de plano comercial: somente webhook Stripe (checkout.session.completed).
 */

async function main() {
  console.error(
    "ABORTADO: set-users-free-plan está desativado. Free/Básico automático foi erradicado.\n" +
      "Ativação de plano comercial: somente webhook Stripe (checkout.session.completed).",
  );
  process.exit(1);
}

main();
