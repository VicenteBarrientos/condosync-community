import { normalizarCuentaBancaria } from "./ledgermail-webhook";

function parseBindings(raw: string | undefined): Map<string, string> {
  if (!raw) return new Map();
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return new Map();
    const bindings = new Map<string, string>();
    for (const [condominioId, account] of Object.entries(parsed)) {
      const normalized = typeof account === "string" ? normalizarCuentaBancaria(account) : null;
      if (condominioId && normalized) bindings.set(condominioId, normalized);
    }
    return bindings;
  } catch {
    return new Map();
  }
}

/** Devuelve la cuenta solo si el operador la vinculó al condominio y coincide con su configuración visible. */
export function cuentaLedgerMailVinculada(
  raw: string | undefined,
  condominioId: string,
  numeroCuentaVisible: string | null
): string | null {
  const vinculada = parseBindings(raw).get(condominioId) ?? null;
  return vinculada && vinculada === normalizarCuentaBancaria(numeroCuentaVisible) ? vinculada : null;
}

/** Resuelve una cuenta receptora a un único condominio vinculado por el operador. */
export function condominioIdPorCuentaVinculada(raw: string | undefined, receiverAccount: string): string | null {
  const account = normalizarCuentaBancaria(receiverAccount);
  if (!account) return null;
  const matches = [...parseBindings(raw)].filter(([, configured]) => configured === account);
  return matches.length === 1 ? matches[0][0] : null;
}
