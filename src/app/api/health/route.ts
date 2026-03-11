import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

/**
 * Health check para monitoramento e load balancer.
 * GET /api/health — retorna 200 se o app e o banco estiverem ok, 503 caso contrário.
 */
export async function GET() {
  try {
    await prisma.$queryRaw`SELECT 1`;
    return NextResponse.json(
      { status: "ok", database: "connected", timestamp: new Date().toISOString() },
      { status: 200 }
    );
  } catch (error) {
    console.error("[health] Database check failed:", error);
    return NextResponse.json(
      { status: "error", database: "disconnected", timestamp: new Date().toISOString() },
      { status: 503 }
    );
  }
}
