import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { stripe } from "@/lib/stripe";

/**
 * GET /api/stripe/verify?session_id=cs_…
 *
 * Valida no servidor a sessão de checkout do retorno do Stripe para o
 * Pixel disparar Purchase só com pagamento confirmado (nunca na base
 * de parâmetro solto na URL). Devolve { paga, valor, moeda }.
 */
export async function GET(req: NextRequest) {
  const sessao = await exigirSessao();

  const sessionId = req.nextUrl.searchParams.get("session_id") ?? "";
  if (!/^cs_[A-Za-z0-9_]+$/.test(sessionId)) {
    return NextResponse.json({ erro: "Sessão inválida." }, { status: 400 });
  }

  try {
    const checkout = await stripe().checkout.sessions.retrieve(sessionId);

    // A sessão precisa ser do próprio usuário logado.
    if (checkout.metadata?.user_id !== sessao.userId) {
      return NextResponse.json(
        { erro: "Sessão não pertence a este usuário." },
        { status: 403 }
      );
    }

    return NextResponse.json({
      paga: checkout.payment_status === "paid",
      valor: (checkout.amount_total ?? 0) / 100,
      moeda: (checkout.currency ?? "brl").toUpperCase(),
    });
  } catch (e) {
    console.error("[stripe/verify]", e);
    return NextResponse.json(
      { erro: "Não foi possível verificar o pagamento." },
      { status: 502 }
    );
  }
}
