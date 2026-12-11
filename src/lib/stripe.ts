import Stripe from "stripe";

/**
 * Cliente Stripe do servidor — a chave aceita vários nomes de env var
 * (padrão: STRIPE_SECRET_KEY). Instância única (lazy).
 */
export function chaveStripe(): string | null {
  return (
    process.env.STRIPE_SECRET_KEY ||
    process.env.STRIPE_API_KEY ||
    process.env.STRIPE_KEY ||
    null
  );
}

/**
 * Price do plano PRO recorrente (produto criado no Stripe:
 * prod_VmrxoEIkDppfxH). Pode ser sobrescrito com STRIPE_PRICE_PRO.
 */
export const PRICE_PRO =
  process.env.STRIPE_PRICE_PRO || "price_1UlID8F9fVZA3i56x08GKgrn";

export function webhookSecret(): string | null {
  return process.env.STRIPE_WEBHOOK_SECRET || null;
}

let cliente: Stripe | null = null;

/** Cliente Stripe (lança erro claro se a chave não estiver configurada). */
export function stripe(): Stripe {
  const chave = chaveStripe();
  if (!chave) {
    throw new Error(
      "Stripe não configurado: defina STRIPE_SECRET_KEY (ou STRIPE_API_KEY)."
    );
  }
  if (!cliente) cliente = new Stripe(chave);
  return cliente;
}

/**
 * Fim do período da assinatura — a posição mudou entre versões da API do
 * Stripe (top-level → item), por isso lê os dois lugares.
 */
export function fimPeriodoAssinatura(sub: Stripe.Subscription): Date | null {
  const obj = sub as unknown as {
    current_period_end?: number;
    items?: { data?: Array<{ current_period_end?: number }> };
  };
  const fim =
    obj.current_period_end ?? obj.items?.data?.[0]?.current_period_end;
  return fim ? new Date(fim * 1000) : null;
}

/** Status que vira plano "pro" no banco. */
export function planoAtivo(status: string): boolean {
  return status === "active" || status === "trialing";
}
