import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "./login-form";
import { emailConfigurado } from "@/lib/email";
import { getCurrentUser } from "@/lib/session";
import { isAddingAccount, listValidVaultAccounts } from "@/lib/account-vault";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = {
  title: "Iniciar sesion",
  description: "Entra a CondoSync con tu cuenta de Google o prueba la demo sin registrarte.",
  alternates: { canonical: "/login" },
};

const PLACEHOLDER_VALUES = new Set(["", "local-placeholder"]);

function hasRealGoogleCredentials() {
  const clientId = process.env.GOOGLE_CLIENT_ID ?? "";
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET ?? "";

  return !PLACEHOLDER_VALUES.has(clientId) && !PLACEHOLDER_VALUES.has(clientSecret);
}

type PageProps = {
  searchParams: Promise<{ add?: string; repair?: string; error?: string }>;
};

export default async function LoginPage({ searchParams }: PageProps) {
  const { add, repair, error } = await searchParams;
  const addingAccount = add === "1";
  const repairedLink = repair === "1";

  // Si ya hay sesión y no está agregando otra cuenta, al dashboard.
  if (!addingAccount) {
    const user = await getCurrentUser();
    if (user) redirect("/edificios");
  } else if (!(await isAddingAccount())) {
    // /login?add=1 sin flag: re-preparar (limpia sesión + setea flag).
    redirect("/api/auth/prepare-add-account");
  }

  const cuentasRecordadas = await listValidVaultAccounts();

  return (
    <BrandBackground>
      <LoginForm
        googleLoginEnabled={hasRealGoogleCredentials()}
        emailLoginEnabled={emailConfigurado()}
        addingAccount={addingAccount}
        repairedLink={repairedLink}
        oauthError={error ?? null}
        cuentasRecordadas={cuentasRecordadas}
      />
    </BrandBackground>
  );
}
