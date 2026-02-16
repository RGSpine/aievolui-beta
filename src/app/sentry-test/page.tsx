"use client";

/**
 * Página temporária para testar o envio de erros ao Sentry.
 * Acesse /sentry-test e clique no botão. Depois pode remover esta pasta.
 */
export default function SentryTestPage() {
  const triggerError = () => {
    throw new Error("Teste Sentry");
  };

  return (
    <div style={{ padding: "2rem", fontFamily: "system-ui" }}>
      <h1>Teste Sentry</h1>
      <p>
        Clique no botão para disparar um erro de teste. Se o DSN estiver
        configurado, o evento deve aparecer no projeto no Sentry.
      </p>
      <button
        type="button"
        onClick={triggerError}
        style={{
          padding: "0.5rem 1rem",
          fontSize: "1rem",
          cursor: "pointer",
          backgroundColor: "#6366f1",
          color: "white",
          border: "none",
          borderRadius: "6px",
        }}
      >
        Disparar erro de teste
      </button>
    </div>
  );
}
