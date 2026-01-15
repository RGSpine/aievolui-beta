import nodemailer from "nodemailer";

/**
 * Envia um email com PDF anexado
 * @param to Email do destinatário
 * @param pdfBuffer Buffer do PDF
 * @param professionalName Nome do profissional (opcional)
 */
export async function sendEvolutionEmail(
  to: string,
  pdfBuffer: Buffer,
  professionalName?: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const emailUser = process.env.EMAIL_USER;
    const emailPass = process.env.EMAIL_PASS;

    // Log de debug: verificar credenciais
    console.log("📧 [EMAIL] Iniciando envio de email...");
    console.log("📧 [EMAIL] EMAIL_USER:", emailUser ? "✅ Configurado" : "❌ Não configurado");
    console.log("📧 [EMAIL] EMAIL_PASS:", emailPass ? "✅ Configurado" : "❌ Não configurado");
    console.log("📧 [EMAIL] Destinatário:", to);

    // Se não houver credenciais configuradas, apenas simular
    if (!emailUser || !emailPass) {
      console.log("⚠️ [EMAIL] Simulando envio de email (credenciais não configuradas)...");
      console.log(`📧 [EMAIL] Para: ${to}`);
      console.log(`📧 [EMAIL] Assunto: Sua Evolução Clínica - AI.Evolui`);
      console.log(`📧 [EMAIL] Anexo: evolucao.pdf`);
      return { success: true };
    }

    // Criar transporter usando service: 'gmail' (resolve portas e secure automaticamente)
    console.log("📧 [EMAIL] Criando transporter com service: 'gmail'...");
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: emailUser,
        pass: emailPass,
      },
    });

    // Mensagem cordial
    const greeting = professionalName ? `Olá, ${professionalName}` : "Olá";

    // Log antes de enviar
    console.log("📧 [EMAIL] Preparando email...");
    console.log("📧 [EMAIL] De:", emailUser);
    console.log("📧 [EMAIL] Para:", to);
    console.log("📧 [EMAIL] Assunto: Sua Evolução Clínica - AI.Evolui");
    console.log("📧 [EMAIL] Tamanho do PDF:", pdfBuffer.length, "bytes");

    // Enviar email
    console.log("📧 [EMAIL] Enviando email...");
    const info = await transporter.sendMail({
      from: `"AI.Evolui" <${process.env.EMAIL_USER}>`,
      to: to,
      subject: "Sua Evolução Clínica - AI.Evolui",
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px;">
          <h2 style="color: #0ea5e9; margin-bottom: 20px;">AI.Evolui</h2>
          <p style="font-size: 16px; line-height: 1.6; color: #334155;">
            ${greeting},
          </p>
          <p style="font-size: 16px; line-height: 1.6; color: #334155;">
            Sua evolução clínica foi gerada com sucesso!
          </p>
          <p style="font-size: 16px; line-height: 1.6; color: #334155;">
            O arquivo PDF está anexado a este email para sua conveniência.
          </p>
          <p style="margin-top: 30px; font-size: 14px; color: #64748b;">
            Este é um email automático do sistema AI.Evolui.
          </p>
        </div>
      `,
      attachments: [
        {
          filename: "evolucao.pdf",
          content: pdfBuffer,
          contentType: "application/pdf",
        },
      ],
    });

    console.log("✅ [EMAIL] Email enviado com sucesso!");
    console.log("✅ [EMAIL] Message ID:", info.messageId);
    console.log("✅ [EMAIL] Response:", info.response);
    return { success: true };
  } catch (error) {
    console.error("❌ [EMAIL] ERRO EMAIL:", error);
    if (error instanceof Error) {
      console.error("❌ [EMAIL] Mensagem:", error.message);
      console.error("❌ [EMAIL] Stack:", error.stack);
    }
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao enviar email",
    };
  }
}

