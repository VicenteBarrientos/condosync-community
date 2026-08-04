"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { ensureDemoUserWithData, DEMO_COOKIE } from "@/lib/demo";

/** Entra al modo demo: asegura datos de ejemplo, marca la cookie y va al dashboard. */
export async function entrarModoDemo() {
  await ensureDemoUserWithData();
  const c = await cookies();
  c.set(DEMO_COOKIE, "1", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: 60 * 60 * 24, // 1 día
  });
  redirect("/edificios");
}

/** Sale del modo demo: borra la cookie y vuelve al login. */
export async function salirModoDemo() {
  const c = await cookies();
  c.delete(DEMO_COOKIE);
  redirect("/login");
}

/** Vuelve desde la demo al perfil real si la sesión de Google sigue activa. */
export async function cambiarAMiPerfil() {
  const c = await cookies();
  c.delete(DEMO_COOKIE);
  redirect("/edificios");
}
