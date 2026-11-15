import nodemailer from "nodemailer";
import { z } from "zod";
import { sanitizeText } from "@/lib/sanitize";

export const feedbackCategories = [
  "feedback",
  "bug",
  "duvida",
  "reclamacao",
  "sugestao",
] as const;

export type FeedbackCategory = (typeof feedbackCategories)[number];

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  feedback: "Feedback geral",
  bug: "Reportar problema",
  duvida: "Dúvida",
  reclamacao: "Reclamação",
  sugestao: "Sugestão de melhoria",
};

export const sendFeedbackSchema = z.object({
  category: z.enum(feedbackCategories),
  subject: z.string().trim().min(2).max(200),
  message: z.string().trim().min(10).max(5000),
});

export type SendFeedbackInput = z.infer<typeof sendFeedbackSchema>;

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function sendSupportFeedback(input: {
  authUserId: string;
  email: string;
  userId: string | null;
  userName: string | null;
  userPlan: string | null;
  userProfession: string | null;
  category: FeedbackCategory;
  subject: string;
  message: string;
  origin?: "web" | "mobile";
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const subject = sanitizeText(input.subject).slice(0, 200);
  const message = sanitizeText(input.message).slice(0, 5000);
  if (!subject || !message || message.length < 10) {
    return { ok: false, error: "Preencha o assunto e a mensagem." };
  }

  const sacEmail = process.env.SAC_EMAIL;
  const emailUser = process.env.EMAIL_USER;
  const emailPass = process.env.EMAIL_PASS;
  if (!sacEmail || !emailUser || !emailPass) {
    return { ok: false, error: "Sistema de suporte indisponível. Tente novamente mais tarde." };
  }

  const categoryLabel = CATEGORY_LABELS[input.category];
  const userName = input.userName?.trim() || input.email;
  const userProfession = input.userProfession?.trim() || "Não informada";
  const userPlan = input.userPlan ?? "—";

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: { user: emailUser, pass: emailPass },
  });

  await transporter.sendMail({
    from: `"AI.Evolui SAC" <${emailUser}>`,
    to: sacEmail,
    replyTo: input.email,
    subject: `[SAC] ${categoryLabel}: ${subject}`,
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 640px; margin: 0 auto;">
        <div style="background-color: #0f172a; padding: 24px; border-radius: 12px 12px 0 0;">
          <h1 style="color: #3b82f6; margin: 0; font-size: 22px;">AI.Evolui — SAC</h1>
          <p style="color: #94a3b8; margin: 6px 0 0; font-size: 13px;">Nova mensagem de suporte</p>
        </div>
        <div style="background-color: #ffffff; border: 1px solid #e2e8f0; padding: 28px; border-radius: 0 0 12px 12px;">
          <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
            <tr>
              <td style="padding: 6px 12px 6px 0; color: #64748b;">Usuário:</td>
              <td style="padding: 6px 0; color: #1e293b; font-weight: 600;">${escapeHtml(userName)}</td>
            </tr>
            <tr>
              <td style="padding: 6px 12px 6px 0; color: #64748b;">E-mail:</td>
              <td style="padding: 6px 0; color: #1e293b;">${escapeHtml(input.email)}</td>
            </tr>
            <tr>
              <td style="padding: 6px 12px 6px 0; color: #64748b;">Profissão:</td>
              <td style="padding: 6px 0; color: #1e293b;">${escapeHtml(userProfession)}</td>
            </tr>
            <tr>
              <td style="padding: 6px 12px 6px 0; color: #64748b;">Plano:</td>
              <td style="padding: 6px 0; color: #1e293b;">${escapeHtml(String(userPlan))}</td>
            </tr>
            <tr>
              <td style="padding: 6px 12px 6px 0; color: #64748b;">Categoria:</td>
              <td style="padding: 6px 0;">
                <span style="background-color: #dbeafe; color: #1e40af; padding: 3px 10px; border-radius: 6px; font-size: 13px;">${escapeHtml(categoryLabel)}</span>
              </td>
            </tr>
            <tr>
              <td style="padding: 6px 12px 6px 0; color: #64748b;">Origem:</td>
              <td style="padding: 6px 0; color: #1e293b;">${escapeHtml(input.origin === "web" ? "web" : "app mobile")}</td>
            </tr>
          </table>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
          <h3 style="color: #1e293b; margin: 0 0 8px; font-size: 16px;">${escapeHtml(subject)}</h3>
          <div style="color: #475569; font-size: 15px; line-height: 1.7; white-space: pre-wrap;">${escapeHtml(message)}</div>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0 12px;" />
          <p style="color: #94a3b8; font-size: 12px; margin: 0;">Responda diretamente a este e-mail para falar com o usuário.</p>
        </div>
      </div>
    `,
  });

  if (input.userId) {
    const { createCrmSupportAlert } = await import("@/lib/crm/support-alert");
    void createCrmSupportAlert({
      userId: input.userId,
      category: input.category,
      subject,
      message,
    });
  }

  return { ok: true };
}
