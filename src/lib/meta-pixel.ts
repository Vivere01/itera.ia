/**
 * Meta Pixel — eventos do funil (o carregamento/init ficam em
 * `src/components/meta-pixel.tsx`, montado no layout raiz).
 *
 * Eventos usados:
 *  - PageView (automático a cada rota, no componente global)
 *  - CompleteRegistration (cadastro confirmado)
 *  - InitiateCheckout (clique que abre o checkout do Stripe)
 *  - Purchase (pós-pagamento, só após o servidor validar a sessão)
 */

export const META_PIXEL_ID = "28806220895724544";

type Fbq = (...args: unknown[]) => void;

function fbq(): Fbq | undefined {
  if (typeof window === "undefined") return undefined;
  return (window as unknown as { fbq?: Fbq }).fbq;
}

/** Dispara um evento do Pixel se ele já carregou (nunca quebra a UI). */
export function trackMeta(
  evento: string,
  params?: Record<string, unknown>,
  options?: Record<string, unknown>
): void {
  try {
    const f = fbq();
    if (!f) return;
    if (options) f("track", evento, params, options);
    else f("track", evento, params);
  } catch {
    // Pixel bloqueado (adblock etc.) — segue o jogo.
  }
}

export function trackCompleteRegistration(): void {
  trackMeta("CompleteRegistration", { content_name: "ITERA.IA" });
}

export function trackLeadQuiz(params?: {
  causa?: string;
  perfil?: string;
  concursoAlvo?: string;
  dificuldade?: string;
  tentativas?: string;
}): void {
  trackMeta("Lead", {
    content_name: "ITERA.IA — Quiz de diagnóstico",
    content_category: "quiz",
    ...(params?.causa ? { content_ids: [params.causa] } : {}),
    ...(params?.perfil ? { perfil: params.perfil } : {}),
    ...(params?.concursoAlvo ? { concurso_alvo: params.concursoAlvo } : {}),
    ...(params?.dificuldade ? { dificuldade: params.dificuldade } : {}),
    ...(params?.tentativas ? { tentativas: params.tentativas } : {}),
  });
}

export function trackQuizFundadorWhatsApp(causa: string): void {
  trackMeta("Contact", {
    content_name: "Acesso de fundador — WhatsApp",
    content_category: "quiz",
    content_ids: [causa],
  });
}

export function trackQuizResultado(causa: string): void {
  trackMeta("ViewContent", {
    content_name: "Diagnóstico do quiz",
    content_category: "quiz",
    content_ids: [causa],
  });
}

export function trackInitiateCheckout(): void {
  trackMeta("InitiateCheckout", {
    content_name: "ITERA.IA PRO",
    content_category: "assinatura",
    value: 39.9,
    currency: "BRL",
  });
}

export function trackPurchase(
  valor: number,
  moeda: string,
  eventId?: string
): void {
  trackMeta(
    "Purchase",
    {
      content_name: "ITERA.IA PRO",
      content_category: "assinatura",
      value: valor,
      currency: moeda,
    },
    // Mesmo event_id do envio server-side (CAPI) → a Meta deduplica.
    eventId ? { eventID: eventId } : undefined
  );
}
