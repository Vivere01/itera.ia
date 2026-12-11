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

  try {
    const checkout = await stripe().checkout.sessions.create({
      customer: clienteId,
      mode: "subscription",
      line_items: [{ price: PRICE_PRO, quantity: 1 }],
      metadata: { user_id: sessao.userId },
      subscription_data: { metadata: { user_id: sessao.userId } },
      // Pagamento ok → Home. Cancelou → Perfil (com botão de assinar de novo).
      success_url: `${origem}/app`,
      cancel_url: `${origem}/app/perfil?assinar=cancel`,
    });
    return NextResponse.json({ url: checkout.url });
  } catch (e) {
    console.error("[stripe/checkout]", e);
    return NextResponse.json(
      { erro: "Falha ao criar o checkout no Stripe. Tente novamente." },
      { status: 502 }
    );
  }
}
