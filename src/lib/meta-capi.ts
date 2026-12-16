/**
 * Meta Conversions API (server-side) — envia eventos direto do servidor
 * para o mesmo Pixel do navegador, à prova de adblock/bloqueadores.
 *
 * Configuração (Vercel → Settings → Environment Variables):
 *   META_CAPI_TOKEN  token de acesso do Pixel (Events Manager → Settings)
 *
 * Sem o token, tudo vira no-op silencioso (o Pixel do navegador segue
 * funcionando sozinho). Nunca logar o token nem os dados pessoais.
 */
import crypto from "node:crypto";
import { META_PIXEL_ID } from "./meta-pixel";

export function capiConfigurada(): boolean {
  return !!process.env.META_CAPI_TOKEN?.trim();
}

function sha256(valor: string): string {
  return crypto
    .createHash("sha256")
    .update(valor.trim().toLowerCase())
    .digest("hex");
}

export type EventoCapi = {
  eventName: string;
  eventId: string;
  actionSource?: "website" | "system_generated" | "business";
  eventSourceUrl?: string;
  userId?: string;
  email?: string;
  ip?: string;
  userAgent?: string;
  valor?: number;
  moeda?: string;
  testEventCode?: string;
};

/** Envia um evento para a Conversions API. Nunca lança — só loga. */
export async function enviarEventoCapi(e: EventoCapi): Promise<boolean> {
  const token = process.env.META_CAPI_TOKEN?.trim();
  if (!token) return false;

  const userData: Record<string, unknown> = {};
  if (e.email) userData.em = [sha256(e.email)];
  if (e.userId) userData.external_id = [sha256(e.userId)];
  if (e.ip) userData.client_ip_address = e.ip;
  if (e.userAgent) userData.client_user_agent = e.userAgent;

  const body: Record<string, unknown> = {
    data: [
      {
        event_name: e.eventName,
        event_time: Math.floor(Date.now() / 1000),
        event_id: e.eventId,
        action_source: e.actionSource ?? "system_generated",
        ...(e.eventSourceUrl ? { event_source_url: e.eventSourceUrl } : {}),
        user_data: userData,
        ...(typeof e.valor === "number"
          ? {
              custom_data: {
                content_name: "ITERA.IA PRO",
                content_category: "assinatura",
                value: e.valor,
                currency: e.moeda ?? "BRL",
              },
            }
          : {}),
      },
    ],
  };
  if (e.testEventCode) body.test_event_code = e.testEventCode;

  try {
    const res = await fetch(
      `https://graph.facebook.com/v22.0/${META_PIXEL_ID}/events?access_token=${encodeURIComponent(token)}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10_000),
      }
    );
    if (!res.ok) {
      const detalhe = await res.text().catch(() => "");
      console.error("[meta-capi] recusado:", res.status, detalhe.slice(0, 200));
      return false;
    }
    return true;
  } catch (err) {
    console.error(
      "[meta-capi] falha de rede:",
      err instanceof Error ? err.message : err
    );
    return false;
  }
}

/**
 * Purchase server-side de uma sessão de checkout paga, com o MESMO
 * event_id do Pixel do navegador (deduplicação na Meta).
 */
export async function enviarPurchaseCapi(opts: {
  sessionId: string;
  userId?: string | null;
  email?: string | null;
  valorCentavos: number;
  moeda?: string;
  ip?: string;
  userAgent?: string;
}): Promise<boolean> {
  if (!opts.valorCentavos || opts.valorCentavos <= 0) return false;
  return enviarEventoCapi({
    eventName: "Purchase",
    eventId: `purchase-${opts.sessionId}`,
    actionSource: "system_generated",
    userId: opts.userId ?? undefined,
    email: opts.email ?? undefined,
    ip: opts.ip,
    userAgent: opts.userAgent,
    valor: opts.valorCentavos / 100,
    moeda: (opts.moeda ?? "brl").toUpperCase(),
  });
}
