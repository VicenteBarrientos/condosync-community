import { NextResponse } from "next/server";
import { isDatabaseConfigured } from "@/lib/prisma";
import { aiGatewayConfigurado } from "@/lib/ai-gateway";

export async function GET() {
  return NextResponse.json({
    ok: isDatabaseConfigured(),
    databaseConfigured: isDatabaseConfigured(),
    nextAuthConfigured: Boolean(process.env.NEXTAUTH_SECRET),
    googleConfigured: Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET),
    emailConfigured: Boolean(process.env.RESEND_API_KEY || process.env.EMAIL_FROM),
    mercadopagoConfigured: Boolean(process.env.MERCADOPAGO_ACCESS_TOKEN),
    aiConfigured: aiGatewayConfigurado(),
  });
}
