import { getVercelOidcTokenSync } from "@vercel/oidc";

/**
 * Si hay forma de autenticar contra el Vercel AI Gateway. En local, `VERCEL_OIDC_TOKEN`
 * queda en process.env (vía `vercel env pull`) o se usa `AI_GATEWAY_API_KEY`. En runtime
 * de un deploy real, el token de OIDC NO llega por process.env — Vercel lo inyecta por
 * request vía un contexto especial que solo `getVercelOidcTokenSync()` sabe leer.
 */
export function aiGatewayConfigurado(): boolean {
  if (process.env.AI_GATEWAY_API_KEY) return true;
  if (process.env.VERCEL_OIDC_TOKEN) return true;
  try {
    getVercelOidcTokenSync();
    return true;
  } catch {
    return false;
  }
}
