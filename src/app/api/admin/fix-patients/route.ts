"use server";

import { NextResponse } from "next/server";
import { fixPatientOwnershipSmart } from "@/app/actions/stats";

/**
 * API Route para corrigir a propriedade dos pacientes
 * Apenas admins podem executar
 * 
 * GET /api/admin/fix-patients
 */
export async function GET() {
  try {
    const result = await fixPatientOwnershipSmart();
    
    if (result.success) {
      return NextResponse.json(result, { status: 200 });
    } else {
      return NextResponse.json(result, { status: 403 });
    }
  } catch (error) {
    console.error("Erro na API fix-patients:", error);
    return NextResponse.json(
      { success: false, message: "Erro interno do servidor" },
      { status: 500 }
    );
  }
}
