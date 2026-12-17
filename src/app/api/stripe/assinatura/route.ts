import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import {
  chaveStripe,
  fimPeriodoAssinatura,
  stripe,
} from "@/lib/stripe";

/**
 * POST /api/stripe/assinatura — controle da assinatura pelo próprio
 * assinante, na aba Perfil.
 *
 * Body: { acao: "cancelar" | "reativar" }
 *  - cancelar: marca cancel_at_period_end — o acesso PRO continua até
 *    o fim do período já pago e nenhuma renovação é cobrada depois.
 *  - reativar: desfaz o cancelamento agendado (enquanto o período
 *    ainda não acabou).
 */
export async function POST(req: NextRequest) {
  if (!chaveStripe()) {
    return NextResponse.json(
      { erro: "Stripe não configurado no servidor." },
      { status: 503 }
    );
  }
  const sessao = await exigirSessao();

  let acao = "";
  try {
    const body = await req.json();
    acao = String(body?.acao ?? "");
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }
  if (acao !== "cancelar" && acao !== "reativar") {
    return NextResponse.json(
      { erro: "Ação inválida. Use 'cancelar' ou 'reativar'." },
      { status: 400 }
    );
  }

  const usuario = await queryOne<{ stripe_customer_id: string | null }>`
    SELECT stripe_customer_id FROM users WHERE id = ${sessao.userId}`;
  if (!usuario?.stripe_customer_id) {
    return NextResponse.json(
      { erro: "Nenhuma assinatura encontrada para esta conta." },
      { status: 404 }
    );
  }

  try {
    const lista = await stripe().subscriptions.list({
      customer: usuario.stripe_customer_id,
      status: "all",
      limit: 10,
    });
    const sub = lista.data.find(
      (s) =>
        s.status === "active" || s.status === "trialing" || s.status === "past_due"
    );
    if (!sub) {
      return NextResponse.json(
        { erro: "Nenhuma assinatura ativa encontrada para esta conta." },
        { status: 404 }
      );
    }

    const cancelarNoFim = acao === "cancelar";
    let atualizada = sub;
    if (sub.cancel_at_period_end !== cancelarNoFim) {
      atualizada = await stripe().subscriptions.update(sub.id, {
        cancel_at_period_end: cancelarNoFim,
      });
    }

    const expira = fimPeriodoAssinatura(atualizada);
    await query`
      UPDATE users
      SET cancelar_no_fim = ${atualizada.cancel_at_period_end ?? cancelarNoFim},
          assinatura_status = ${atualizada.status},
          assinatura_expira_em = ${expira}
      WHERE id = ${sessao.userId}`;

    return NextResponse.json({
      ok: true,
      acao,
      cancelarNoFim: atualizada.cancel_at_period_end ?? cancelarNoFim,
      status: atualizada.status,
      expiraEm: expira ? expira.toISOString() : null,
    });
  } catch (e) {
    console.error("[stripe/assinatura]", e);
    return NextResponse.json(
      {
        erro:
          acao === "cancelar"
            ? "Não foi possível cancelar agora. Tente novamente."
            : "Não foi possível reativar agora. Tente novamente.",
      },
      { status: 502 }
    );
  }
}
