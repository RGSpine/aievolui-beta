"use server";

import { auth } from "@/auth";
import jsPDF from "jspdf";
import { sendEvolutionEmail } from "@/lib/email";

export interface GeneratePDFResult {
  success: boolean;
  pdfBase64?: string;
  fileName?: string;
  emailSent?: boolean;
  error?: string;
}

interface PatientData {
  nome: string;
  idade: string;
  queixa: string;
  diagnostico: string;
  conduta: string;
  dataAtendimento: string;
  transcription: string;
  professionalName?: string;
  profession?: string;
  councilType?: string;
  councilNumber?: string;
  email?: string;
  logo?: string | null;
}

/**
 * Server Action para gerar PDF da evolução e retornar como base64
 * @param patientData Dados do paciente e evolução
 */
export async function generatePDF(
  patientData: PatientData
): Promise<GeneratePDFResult> {
  try {
    // MVP SEM AUTENTICAÇÃO: Session é opcional
    const session = await auth();

    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.getWidth();
    const margin = 20;
    let yPosition = margin;

    // Cabeçalho - EvoluAI
    doc.setFontSize(22);
    doc.setFont("helvetica", "bold");
    doc.text("EvoluAI", pageWidth / 2, yPosition, { align: "center" });
    
    yPosition += 10;
    doc.setFontSize(12);
    doc.setFont("helvetica", "normal");
    doc.text(`Data: ${patientData.dataAtendimento}`, pageWidth / 2, yPosition, { align: "center" });
    
    yPosition += 15;
    doc.setLineWidth(0.5);
    doc.line(margin, yPosition, pageWidth - margin, yPosition);
    yPosition += 10;

    // Título - Evolução Clínica
    doc.setFontSize(16);
    doc.setFont("helvetica", "bold");
    doc.text("EVOLUÇÃO CLÍNICA", pageWidth / 2, yPosition, { align: "center" });
    yPosition += 10;

    // Caixa de Identificação
    const boxStartY = yPosition;
    yPosition += 5;
    
    doc.setFontSize(12);
    doc.setFont("helvetica", "bold");
    doc.text("IDENTIFICAÇÃO DO PACIENTE", margin + 5, yPosition);
    yPosition += 7;

    doc.setFontSize(10);
    doc.setFont("helvetica", "normal");
    doc.text(`Nome: ${patientData.nome}`, margin + 5, yPosition);
    yPosition += 6;
    doc.text(`Idade: ${patientData.idade}`, margin + 5, yPosition);
    yPosition += 6;
    doc.text(`Data do Atendimento: ${patientData.dataAtendimento}`, margin + 5, yPosition);
    
    yPosition += 5;
    const boxEndY = yPosition;
    
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.3);
    doc.rect(margin, boxStartY, pageWidth - 2 * margin, boxEndY - boxStartY);
    
    yPosition += 10;

    // Seções
    const addSection = (title: string, content: string) => {
      if (yPosition > 250) {
        doc.addPage();
        yPosition = margin;
      }
      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text(title, margin, yPosition);
      yPosition += 7;
      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      const splitText = doc.splitTextToSize(content || "Não informado", pageWidth - 2 * margin);
      doc.text(splitText, margin, yPosition);
      yPosition += (splitText.length * 5) + 10;
    };

    addSection("QUEIXA PRINCIPAL", patientData.queixa);
    addSection("DIAGNÓSTICO", patientData.diagnostico);
    addSection("CONDUTA", patientData.conduta);
    
    if (yPosition > 250) {
      doc.addPage();
      yPosition = margin;
    }
    addSection("TRANSCRIÇÃO TÉCNICA (IA)", patientData.transcription);

    // Rodapé - Dados do Profissional
    yPosition = doc.internal.pageSize.getHeight() - 50;
    doc.setLineWidth(0.3);
    doc.line(margin, yPosition, pageWidth - margin, yPosition);
    yPosition += 8;
    
    doc.setFontSize(9);
    doc.setFont("helvetica", "normal");
    doc.text("Dados do Profissional:", margin, yPosition);
    yPosition += 10;

    // Adicionar dados do profissional (prioridade: dados do formulário > sessão > fallback)
    const professionalName =
      patientData.professionalName ||
      session?.user?.name ||
      "Doutor(a)";
    const profession =
      patientData.profession || session?.user?.profession || "";
    const councilType =
      patientData.councilType || session?.user?.councilType || "";
    const councilNumber =
      patientData.councilNumber || session?.user?.councilNumber || "";
    const email = patientData.email || "";

    doc.text(`Nome: ${professionalName}`, margin, yPosition);
    yPosition += 6;

    if (profession) {
      doc.text(`Profissão: ${profession}`, margin, yPosition);
      yPosition += 6;
    }

    if (councilType && councilNumber) {
      doc.text(`${councilType}: ${councilNumber}`, margin, yPosition);
      yPosition += 6;
    }

    if (email) {
      doc.text(`E-mail: ${email}`, margin, yPosition);
      yPosition += 6;
    }

    // Adicionar logo no canto inferior direito (se houver)
    if (patientData.logo) {
      try {
        const logoStartY = doc.internal.pageSize.getHeight() - 50 + 8; // Mesma altura dos dados do profissional
        const logoSize = 30; // 30mm
        const logoX = pageWidth - margin - logoSize; // Alinhado à direita
        
        // jsPDF aceita data URLs diretamente
        // Determinar o formato da imagem pela data URL
        let imageFormat = 'PNG';
        if (patientData.logo.startsWith('data:image/jpeg') || patientData.logo.startsWith('data:image/jpg')) {
          imageFormat = 'JPEG';
        } else if (patientData.logo.startsWith('data:image/png')) {
          imageFormat = 'PNG';
        }
        
        // Extrair apenas a parte base64 da data URL
        const base64Data = patientData.logo.split(',')[1];
        
        doc.addImage(base64Data, imageFormat, logoX, logoStartY, logoSize, logoSize);
      } catch (error) {
        console.error("Erro ao adicionar logo no PDF:", error);
        // Não falhar a geração do PDF se a logo tiver problema
      }
    }

    // Converter PDF para base64 e buffer
    const pdfBase64 = doc.output('datauristring').split(',')[1];
    const pdfBuffer = Buffer.from(pdfBase64, 'base64');
    const fileName = `${patientData.dataAtendimento.replace(/\//g, '-')} - ${patientData.nome}.pdf`;

    // Enviar email se fornecido (após criar o pdfBuffer, antes de retornar)
    let emailSent = false;
    if (patientData.email) {
      console.log("📄 [PDF] Email fornecido, iniciando envio...");
      try {
        const emailResult = await sendEvolutionEmail(
          patientData.email,
          pdfBuffer,
          professionalName
        );
        emailSent = emailResult.success;
        if (emailResult.success) {
          console.log("✅ [PDF] Email enviado com sucesso!");
        } else {
          console.error("❌ [PDF] Falha ao enviar email:", emailResult.error);
        }
      } catch (error) {
        console.error("❌ [PDF] ERRO ao enviar email (catch):", error);
        if (error instanceof Error) {
          console.error("❌ [PDF] Mensagem:", error.message);
        }
        // Não falhar a geração do PDF se o email falhar - continua o fluxo
        emailSent = false;
      }
    } else {
      console.log("ℹ️ [PDF] Nenhum email fornecido, pulando envio.");
    }

    return {
      success: true,
      pdfBase64,
      fileName,
      emailSent,
    };
  } catch (error) {
    console.error("Erro ao gerar PDF:", error);
    return {
      success: false,
      error:
        error instanceof Error
          ? error.message
          : "Erro desconhecido ao gerar PDF",
    };
  }
}

