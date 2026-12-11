import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";
import { chaveStripe, PRICE_PRO, stripe } from "@/lib/stripe";

/**
 * POST /api/stripe/checkout — cria uma sessão de Checkout do Stripe
 * (assinatura recorrente do plano PRO) para o usuário logado.
 *
 * Body: {} (a sessão vem do cookie JWT)
 * Resp: { url } → redirecionar o navegador para lá.
 */
export async function POST(req: NextRequest) {
  if (!chaveStripe()) {
    return NextResponse.json(
      { erro: "Stripe não configurado: defina STRIPE_SECRET_KEY no servidor." },
      { status: 503 }
    );
  }

  const sessao = await exigirSessao();

  const rows = await query<{ email: string; stripe_customer_id: string | null }>`
    SELECT email, stripe_customer_id FROM users WHERE id = ${sessao.userId}`;
  const usuario = rows[0];
  if (!usuario) {
    return NextResponse.json({ erro: "Usuário não encontrado." }, { status: 404 });
  }

  // Reusa o customer se já existe; senão cria e guarda no banco.
  let clienteId = usuario.stripe_customer_id;
  if (!clienteId) {
    const cliente = await stripe().customers.create({
      email: usuario.email,
      metadata: { user_id: sessao.userId },
    });
    clienteId = cliente.id;
    await query`
      UPDATE users SET stripe_customer_id = ${clienteId} WHERE id = ${sessao.userId}`;
  }

  const origem = req.headers.get("origin") ?? "https://www.iteraia.confere.sbs";

  async function diagnosticarConfig(): Promise<Record<string, unknown>> {
    try {
      const lista = await stripe().paymentMethodConfigurations.list({ limit: 10 });
      const bruto = JSON.parse(JSON.stringify(lista.data)) as unknown;
      // Teste direto: força uma sessão só com Pix. Se a conta não tiver
      // Pix disponível, o Stripe devolve erro com o motivo.
      let probePix: string;
      try {
        const s = await stripe().checkout.sessions.create({
          ...base,
          allowed_payment_method_types: ["pix"],
        });
        probePix = "ok (tipos: " + JSON.stringify(s.payment_method_types) + ")";
      } catch (e) {
        probePix = "erro: " + (e instanceof Error ? e.message : String(e));
      }
      return { bruto, probePix };
    } catch (e) {
      return { bruto: "erro: " + (e instanceof Error ? e.message : String(e)) };
    }
  }

  const base = {
    customer: clienteId,
    mode: "subscription" as const,
    line_items: [{ price: PRICE_PRO, quantity: 1 }],
    metadata: { user_id: sessao.userId },
    subscription_data: { metadata: { user_id: sessao.userId } },
    // Pagamento ok → Home. Cancelou → Perfil (com botão de assinar de novo).
    success_url: `${origem}/app`,
    cancel_url: `${origem}/app/perfil?assinar=cancel`,
  };

  try {
    // Pix Automático: o cliente autoriza a cobrança recorrente no app do
    // banco na 1ª compra; as renovações são debitadas sozinhas.
    // payment_schedule deve ser igual ao intervalo do price (mensal aqui).
    let checkout;
    let comPix = true;
    try {
      checkout = await stripe().checkout.sessions.create({
        ...base,
        payment_method_options: {
          pix: { mandate_options: { payment_schedule: "monthly" } },
        },
      });
    } catch (ePix) {
      // Pix ainda não habilitado na conta Stripe → cai só para cartão.
      comPix = false;
      console.warn(
        "[stripe/checkout] Pix indisponível, criando só com cartão:",
        ePix instanceof Error ? ePix.message : ePix
      );
      checkout = await stripe().checkout.sessions.create(base);
    }
    return NextResponse.json({
      url: checkout.url,
      // Diagnóstico: tipos que o Stripe aceitou nesta sessão.
      tipos: checkout.payment_method_types,
      pixConfigurado: comPix,
      ...(await diagnosticarConfig()),
    });
  } catch (e) {
    console.error("[stripe/checkout]", e);
    return NextResponse.json(
      { erro: "Falha ao criar o checkout no Stripe. Tente novamente." },
      { status: 502 }
    );
  }
}
