import { PrismaAdapter } from "@auth/prisma-adapter";
import type { Adapter } from "next-auth/adapters";
import { NextAuthOptions } from "next-auth";
import GoogleProvider from "next-auth/providers/google";
import { headers } from "next/headers";
import { prisma, isDatabaseConfigured } from "./prisma";
import { enviarEmail, emailConfigurado } from "./email";
import { IGNORE_SESSION_HEADER, isAddingAccount } from "./account-vault";

/** Proveedor email sin transporte SMTP: Resend envía el magic link directamente. */
function ResendEmailProvider(): NextAuthOptions["providers"][number] {
  const from = process.env.EMAIL_FROM ?? "CondoSync <onboarding@resend.dev>";
  return {
    id: "email",
    type: "email",
    name: "Email",
    server: { host: "localhost", port: 25, auth: { user: "", pass: "" } },
    from,
    maxAge: 60 * 30,
    async sendVerificationRequest({ identifier: email, url }: { identifier: string; url: string }) {
      const resultado = await enviarEmail({
        to: email,
        subject: "Tu link de acceso a CondoSync",
        text: [
          "Hola 👋",
          "",
          "Usa este link para entrar a CondoSync (válido por 30 minutos, un solo uso):",
          url,
          "",
          "Si no pediste este acceso, ignora este mensaje.",
        ].join("\n"),
      });
      if (!resultado.ok) throw new Error(resultado.error ?? "No se pudo enviar el email de acceso.");
    },
    options: {},
  } as NextAuthOptions["providers"][number];
}

/**
 * ¿Debemos ignorar la sesión actual en este request?
 * - Flag "agregar otra cuenta"
 * - Header del middleware en callbacks OAuth (cambio de Google)
 */
async function shouldIgnoreExistingSession(): Promise<boolean> {
  try {
    if (await isAddingAccount()) return true;
    const h = await headers();
    if (h.get(IGNORE_SESSION_HEADER) === "1") return true;
  } catch {
    // fuera de request context
  }
  return false;
}

/**
 * Adapter multi-cuenta: no devolver la sesión previa en OAuth / agregar cuenta,
 * para que NextAuth inicie sesión como el Google elegido (no OAuthAccountNotLinked).
 */
function createMultiAccountAdapter(): Adapter | undefined {
  if (!isDatabaseConfigured()) return undefined;
  const base = PrismaAdapter(prisma) as Adapter;

  return {
    ...base,
    async getSessionAndUser(sessionToken: string) {
      if (await shouldIgnoreExistingSession()) {
        return null;
      }
      return base.getSessionAndUser!(sessionToken);
    },
  };
}

export const authOptions: NextAuthOptions = {
  adapter: createMultiAccountAdapter(),
  session: {
    strategy: "database",
    maxAge: 365 * 24 * 60 * 60, // 365 días (1 año)
    updateAge: 24 * 60 * 60, // 24 horas
  },
  providers: [
    GoogleProvider({
      clientId: process.env.GOOGLE_CLIENT_ID!,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
      authorization: {
        params: {
          prompt: "select_account",
          // Fuerza pantalla de cuentas; evita reutilizar la sesión Google silenciosa.
          access_type: "online",
        },
      },
      // Google verifica el email: re-asociar Account→User por email es seguro
      // (p. ej. tras borrar un enlace OAuth corrupto).
      allowDangerousEmailAccountLinking: true,
    }),
    ...(emailConfigurado()
      ? [
          ResendEmailProvider(),
        ]
      : []),
  ],
  callbacks: {
    async signIn({ user, account, profile }) {
      // Enlace corrupto: Google de A atado al User de B (emails distintos).
      // Borramos el Account malo; callbackHandler re-consulta y crea/asocia bien.
      if (
        account?.provider === "google" &&
        account.providerAccountId &&
        profile &&
        typeof profile === "object" &&
        "email" in profile &&
        typeof (profile as { email?: unknown }).email === "string" &&
        user.email
      ) {
        const oauthEmail = ((profile as { email: string }).email).toLowerCase().trim();
        const userEmail = user.email.toLowerCase().trim();
        if (oauthEmail && userEmail && oauthEmail !== userEmail) {
          console.warn("[auth] Se reparó un enlace OAuth inconsistente.");
          await prisma.account.deleteMany({
            where: {
              provider: account.provider,
              providerAccountId: account.providerAccountId,
            },
          });
        }
      }
      return true;
    },
    session({ session, user }) {
      if (session.user) {
        session.user.id = user.id;
      }
      return session;
    },
  },
  events: {
    async signIn({ isNewUser }) {
      console.info("[auth] signIn ok", isNewUser ? "(cuenta nueva)" : "(cuenta existente)");
    },
  },
  pages: {
    signIn: "/login",
    error: "/login",
    verifyRequest: "/login/verificar",
  },
  debug: process.env.NODE_ENV === "development",
};
