import Image from "next/image";
import Link from "next/link";
import type { Metadata } from "next";
import { requireUser } from "@/lib/session";
import { listValidVaultAccounts } from "@/lib/account-vault";
import { chatbotConfigurado } from "@/lib/chatbot";
import { UserMenu } from "@/components/user-menu";
import { ChatWidget } from "@/components/chatbot/chat-widget";
import { AccountVaultSync } from "@/components/account-vault-sync";
import { BrandBackground } from "@/components/brand-background";

export const metadata: Metadata = { robots: { index: false, follow: false } };

/**
 * Layout del área autenticada (dashboard). Centraliza el chequeo de sesión
 * (redirige a /login si no hay usuario) y renderiza el header común una sola vez.
 */
export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const user = await requireUser();
  // La bóveda es best-effort: un fallo de DB no debe tumbar el layout post-login.
  let otrasCuentas: Awaited<ReturnType<typeof listValidVaultAccounts>> = [];
  if (!user.esDemo) {
    try {
      otrasCuentas = await listValidVaultAccounts(user.id);
    } catch {
      otrasCuentas = [];
    }
  }

  return (
    <BrandBackground>
      <AccountVaultSync />
      <header className="sticky top-0 z-20 border-b border-gray-200 bg-white/90 backdrop-blur print:hidden">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <Link href="/edificios" className="flex items-center gap-2">
            <Image src="/logo.svg" alt="" className="h-8 w-8" width={32} height={32} />
            <span className="font-semibold text-gray-900">CondoSync</span>
          </Link>
          <UserMenu
            nombre={user.name}
            email={user.email}
            image={user.image}
            esDemo={user.esDemo}
            otrasCuentas={otrasCuentas}
          />
        </div>
      </header>

      {user.esDemo && (
        <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-800 print:hidden sm:px-6">
          Estás en <span className="font-semibold">modo demo</span> con datos de ejemplo. Puedes probar todo libremente.
        </div>
      )}

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>

      {chatbotConfigurado() && <ChatWidget />}
    </BrandBackground>
  );
}
