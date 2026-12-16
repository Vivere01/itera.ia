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

/**
 * Formas de pagamento aceitas no checkout.
 *
 * `allowed_payment_method_types` é um teto dinâmico: o Stripe ainda filtra
 * o que não for compatível com a moeda, o valor e o cliente da sessão.
 * Sem ele, a seleção dinâmica do Stripe pode esconder o Pix da lista mesmo
 * com o Pix habilitado no Dashboard — por isso o explicitamos.
 */
const FORMAS = ["card", "boleto", "pix"];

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

  const base = {
    customer: clienteId,
    mode: "subscription" as const,
    line_items: [{ price: PRICE_PRO, quantity: 1 }],
    allowed_payment_method_types: FORMAS,
    // Nome que aparece no topo do checkout (a conta Stripe é compartilhada
    // com outros projetos, então fixamos por sessão em vez de mudar o
    // Business name global da conta).
    branding_settings: { display_name: "ITERA.IA" },
    metadata: { user_id: sessao.userId },
    subscription_data: { metadata: { user_id: sessao.userId } },
    // Pagamento ok → Home (com o session_id p/ o Pixel disparar
    // Purchase só após validação no servidor). Cancelou → Perfil.
    success_url: `${origem}/app?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origem}/app/perfil?assinar=cancel`,
  };

  try {
    // Pix Automático: o cliente autoriza a cobrança recorrente no app do
    // banco na 1ª compra; as renovações são debitadas sozinhas.
    // payment_schedule deve ser igual ao intervalo do price (mensal aqui).
    let checkout;
    try {
      checkout = await stripe().checkout.sessions.create({
        ...base,
        payment_method_options: {
          pix: { mandate_options: { payment_schedule: "monthly" } },
        },
      });
    } catch (ePix) {
      // Pix rejeitado nesta conta/valor → cai para as formas restantes.
      console.warn(
        "[stripe/checkout] Pix recusado, tentando sem ele:",
        ePix instanceof Error ? ePix.message : ePix
      );
      checkout = await stripe().checkout.sessions.create({
        ...base,
        allowed_payment_method_types: ["card", "boleto"],
      });
    }
    return NextResponse.json({ url: checkout.url });
  } catch (e) {
    console.error("[stripe/checkout]", e);
    return NextResponse.json(
      { erro: "Falha ao criar o checkout no Stripe. Tente novamente." },
      { status: 502 }
    );
  }
}
