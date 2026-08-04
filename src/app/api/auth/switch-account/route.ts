import { NextResponse } from "next/server";
import { cambiarCuenta } from "@/lib/actions/cuentas";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const userId = url.searchParams.get("userId");

  if (!userId) {
    return NextResponse.redirect(`${url.origin}/login`);
  }

  try {
    const res = await cambiarCuenta(userId);

    if (res.error) {
      // Si la sesión expiró u ocurrió un error, redirigimos al login con el código de error
      return NextResponse.redirect(
        `${url.origin}/login?error=SessionExpired`
      );
    }

    return NextResponse.redirect(`${url.origin}/edificios`);
  } catch (error) {
    console.error("[Switch Account GET] Error switching account:", error);
    return NextResponse.redirect(
      `${url.origin}/login?error=SwitchError`
    );
  }
}
