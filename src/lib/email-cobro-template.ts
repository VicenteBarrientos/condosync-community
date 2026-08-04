import { formatCLP, formatFecha, nombreMes } from "./utils";

export type DatosEmailCobro = {
  tipo: "EMISION" | "RECORDATORIO";
  residenteNombre: string;
  condominioNombre: string;
  unidadNumero: string;
  mes: number;
  anio: number;
  monto: number;
  fechaVencimiento: Date | string | null;
  portalUrl: string;
  mensaje: string;
  banco?: string | null;
  tipoCuenta?: string | null;
  numeroCuenta?: string | null;
  nombreTitular?: string | null;
  rutTitular?: string | null;
};

function escapar(valor: string): string {
  return valor
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function mensajeAHtml(mensaje: string): string {
  return mensaje
    .split(/\n{2,}/)
    .map((bloque) => `<p style="margin:0 0 12px;color:#475569;font-size:15px;line-height:1.65;">${escapar(bloque).replaceAll("\n", "<br>")}</p>`)
    .join("");
}

function fila(label: string, valor: string, destacado = false): string {
  return `<tr>
    <td style="padding:9px 0;color:#64748b;font-size:14px;">${escapar(label)}</td>
    <td align="right" style="padding:9px 0;color:#0f172a;font-size:${destacado ? "17" : "14"}px;font-weight:${destacado ? "700" : "600"};">${escapar(valor)}</td>
  </tr>`;
}

function datosTransferencia(d: DatosEmailCobro): string {
  if (!d.numeroCuenta) return "";
  const cuenta = d.tipoCuenta ? `${d.tipoCuenta} N° ${d.numeroCuenta}` : `Cuenta N° ${d.numeroCuenta}`;
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin-top:20px;border:1px solid #dbeafe;border-radius:12px;background:#eff6ff;">
    <tr><td style="padding:18px 20px;">
      <p style="margin:0 0 10px;color:#1e3a8a;font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;">Datos para transferir</p>
      <p style="margin:0;color:#1e293b;font-size:14px;line-height:1.65;">
        ${d.banco ? `<strong>${escapar(d.banco)}</strong><br>` : ""}
        ${escapar(cuenta)}${d.nombreTitular ? `<br>${escapar(d.nombreTitular)}` : ""}${d.rutTitular ? `<br>RUT ${escapar(d.rutTitular)}` : ""}
      </p>
    </td></tr>
  </table>`;
}

/** HTML compatible con clientes de correo: layout de tablas y estilos inline, sin imágenes externas. */
export function construirEmailCobroHtml(d: DatosEmailCobro): string {
  const periodo = `${nombreMes(d.mes)} ${d.anio}`;
  const titulo = d.tipo === "RECORDATORIO" ? "Recordatorio de pago" : "Tu gasto común está disponible";
  const preheader = `${titulo}: ${formatCLP(d.monto)} para la unidad ${d.unidadNumero}.`;
  const nombre = d.residenteNombre.trim() || "vecino/a";
  const inicial = escapar(d.condominioNombre.trim().charAt(0).toUpperCase() || "C");

  return `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f1f5f9;font-family:Arial,'Helvetica Neue',sans-serif;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${escapar(preheader)}</div>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#f1f5f9;">
    <tr><td align="center" style="padding:28px 12px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:620px;background:#ffffff;border-radius:18px;overflow:hidden;box-shadow:0 8px 28px rgba(15,23,42,.08);">
        <tr><td style="height:6px;background:#2563eb;font-size:0;line-height:0;">&nbsp;</td></tr>
        <tr><td style="padding:28px 32px 18px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td>
              <table role="presentation" cellpadding="0" cellspacing="0"><tr>
                <td width="38" height="38" align="center" valign="middle" style="width:38px;height:38px;border-radius:10px;background:#2563eb;color:#ffffff;font-size:18px;font-weight:700;">${inicial}</td>
                <td style="padding-left:12px;"><p style="margin:0;color:#0f172a;font-size:16px;font-weight:700;">${escapar(d.condominioNombre)}</p><p style="margin:3px 0 0;color:#64748b;font-size:12px;">Administrado con CondoSync</p></td>
              </tr></table>
            </td>
            <td align="right" valign="top"><span style="display:inline-block;padding:6px 10px;border-radius:999px;background:${d.tipo === "RECORDATORIO" ? "#fff7ed" : "#eff6ff"};color:${d.tipo === "RECORDATORIO" ? "#c2410c" : "#1d4ed8"};font-size:11px;font-weight:700;text-transform:uppercase;">${d.tipo === "RECORDATORIO" ? "Pago pendiente" : "Nuevo cobro"}</span></td>
          </tr></table>
        </td></tr>
        <tr><td style="padding:12px 32px 32px;">
          <p style="margin:0 0 8px;color:#64748b;font-size:14px;">Hola ${escapar(nombre)},</p>
          <h1 style="margin:0 0 10px;color:#0f172a;font-size:28px;line-height:1.2;letter-spacing:-.02em;">${titulo}</h1>
          <p style="margin:0 0 24px;color:#475569;font-size:15px;line-height:1.6;">Este es el resumen de tu cobro para que puedas revisarlo y pagarlo con tranquilidad.</p>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border:1px solid #dbe3ef;border-radius:14px;background:#f8fafc;">
            <tr><td style="padding:22px 24px;">
              <p style="margin:0 0 4px;color:#64748b;font-size:11px;font-weight:700;letter-spacing:.09em;text-transform:uppercase;">Total a pagar</p>
              <p style="margin:0 0 14px;color:#0f172a;font-size:34px;line-height:1.1;font-weight:800;letter-spacing:-.03em;">${escapar(formatCLP(d.monto))}</p>
              <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-top:1px solid #e2e8f0;">
                ${fila("Período", periodo)}
                ${fila("Unidad", d.unidadNumero)}
                ${d.fechaVencimiento ? fila(d.tipo === "RECORDATORIO" ? "Venció" : "Vencimiento", formatFecha(d.fechaVencimiento), d.tipo === "RECORDATORIO") : ""}
              </table>
            </td></tr>
          </table>

          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:24px 0 20px;"><tr><td align="center">
            <a href="${escapar(d.portalUrl)}" style="display:inline-block;padding:14px 24px;border-radius:10px;background:#2563eb;color:#ffffff;font-size:15px;font-weight:700;text-decoration:none;">Ver estado de cuenta y pagar</a>
          </td></tr></table>

          ${datosTransferencia(d)}
          <div style="margin-top:22px;padding-top:20px;border-top:1px solid #e2e8f0;">${mensajeAHtml(d.mensaje)}</div>
          <p style="margin:20px 0 0;color:#64748b;font-size:13px;line-height:1.55;">Si ya realizaste el pago, puedes ignorar este mensaje. Gracias por mantener tu comunidad al día.</p>
        </td></tr>
        <tr><td align="center" style="padding:20px 24px;background:#f8fafc;border-top:1px solid #e2e8f0;">
          <p style="margin:0;color:#64748b;font-size:12px;">Enviado por la administración de ${escapar(d.condominioNombre)}</p>
          <p style="margin:5px 0 0;color:#94a3b8;font-size:11px;">CondoSync · Gastos comunes claros para comunidades mejor conectadas</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}
