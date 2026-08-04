"use client";

import { SessionProvider } from "next-auth/react";

/**
 * SessionProvider siempre montado (también en /login) para evitar remounts
 * bruscos al pasar de login → /edificios tras OAuth/email.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  return (
    <SessionProvider refetchOnWindowFocus={false} refetchWhenOffline={false}>
      {children}
    </SessionProvider>
  );
}
