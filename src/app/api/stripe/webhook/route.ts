import { NextRequest, NextResponse } from "next/server";
import type Stripe from "stripe";
import { query } from "@/lib/db";
import {
  fimPeriodoAssinatura,
  planoAtivo,
  stripe,
  webhookSecret,
} from "@/lib/stripe";
import { enviarPurchaseCapi } from "@/lib/meta-capi";

/**
 * POST /api/stripe/webhook — recebe eventos do Stripe e sincroniza o
 * plano do usuário no banco. Configure em Stripe → Webhooks apontando
 * para https://SEU-DOMINIO/api/stripe/webhook e defina
 * STRIPE_WEBHOOK_SECRET (whsec_...) no ambiente.
 *
 * Eventos que esta rota processa (todos precisam estar marcados no
 * dashboard do Stripe):
 *   checkout.session.completed
 *   checkout.session.async_payment_succeeded   ← Pix (pagamento assíncrono)
 *   checkout.session.async_payment_failed
 *   invoice.paid
 *   invoice.payment_failed
 *   customer.subscription.created / updated / deleted
 */

async function usuarioPorCustomer(customerId: string): Promise<string | null> {
  const rows = await query<{ id: string }>`
    SELECT id FROM users WHERE stripe_customer_id = ${customerId}`;
  return rows[0]?.id ?? null;
}

async function sincronizarAssinatura(sub: Stripe.Subscription) {
  const userId =
    (sub.metadata?.user_id as string | undefined) ??
    (typeof sub.customer === "string"
      ? await usuarioPorCustomer(sub.customer)
      : null);
  if (!userId) return;

  const expira = fimPeriodoAssinatura(sub);
  const ativo = planoAtivo(sub.status);

  await query`
    UPDATE users
    SET plano = ${ativo ? "pro" : "free"},
        assinatura_status = ${sub.status},
        assinatura_expira_em = ${expira},
        cancelar_no_fim = ${sub.cancel_at_period_end ?? false}
    WHERE id = ${userId}`;
}

/** Libera/atualiza o plano a partir de uma sessão de checkout concluída. */
async function processarSessao(
  sessao: Stripe.Checkout.Session,
  metaCtx: { ip?: string; userAgent?: string } = {}
) {
  const userId = sessao.metadata?.user_id;
  const customerId =
    typeof sessao.customer === "string" ? sessao.customer : null;
  const subId =
    typeof sessao.subscription === "string" ? sessao.subscription : null;

  if (subId) {
    const sub = await stripe().subscriptions.retrieve(subId);
    await sincronizarAssinatura(sub);
  } else if (userId) {
    await query`
      UPDATE users
      SET plano = 'pro', assinatura_status = 'ativa', cancelar_no_fim = false
      WHERE id = ${userId}`;
  }
  if (customerId && userId) {
    await query`
      UPDATE users SET stripe_customer_id = ${customerId}
      WHERE id = ${userId} AND stripe_customer_id IS NULL`;
  }

  // Purchase server-side (Conversions API) — mesmo event_id do Pixel do
  // navegador (dedupe na Meta). Falha aqui NUNCA derruba o webhook.
  try {
    const donoId =
      userId ??
      (customerId ? await usuarioPorCustomer(customerId) : null);
    let email: string | undefined;
    if (donoId) {
      const rows = await query<{ email: string }>`
        SELECT email FROM users WHERE id = ${donoId}`;
      email = rows[0]?.email;
    }
    await enviarPurchaseCapi({
      sessionId: sessao.id,
      userId: donoId,
      email,
      valorCentavos: sessao.amount_total ?? 0,
      moeda: sessao.currency ?? undefined,
      ip: metaCtx.ip,
      userAgent: metaCtx.userAgent,
    });
  } catch (e) {
    console.error("[meta-capi] purchase do webhook:", e);
  }
}

export async function POST(req: NextRequest) {
  const segredo = webhookSecret();
  if (!segredo) {
    return NextResponse.json(
      { erro: "STRIPE_WEBHOOK_SECRET não configurado." },
      { status: 500 }
    );
  }

  const corpo = await req.text();
  const assinatura = req.headers.get("stripe-signature");
  const metaCtx = {
    ip: req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined,
    userAgent: req.headers.get("user-agent") ?? undefined,
  };

  let evento: Stripe.Event;
  try {
    evento = stripe().webhooks.constructEvent(corpo, assinatura ?? "", segredo);
  } catch {
    return NextResponse.json(
      { erro: "Assinatura do webhook inválida." },
      { status: 400 }
    );
  }

  try {
    switch (evento.type) {
      // Checkout concluído → sincroniza o plano, MAS só se o dinheiro já
      // estiver confirmado. Pix e outros métodos assíncronos completam a
      // sessão com payment_status "unpaid" — nesses casos quem libera é o
      // checkout.session.async_payment_succeeded (ou o invoice.paid).
      case "checkout.session.completed": {
        if (evento.data.object.payment_status === "unpaid") break;
        await processarSessao(evento.data.object, metaCtx);
        break;
      }

      // Pagamento assíncrono (ex.: Pix) confirmado depois → libera o plano.
      case "checkout.session.async_payment_succeeded": {
        await processarSessao(evento.data.object, metaCtx);
        break;
      }

      // Pagamento assíncrono falhou → marca a assinatura como pendente.
      case "checkout.session.async_payment_failed": {
        const sessao = evento.data.object;
        const customerId =
          typeof sessao.customer === "string" ? sessao.customer : null;
        if (customerId) {
          const userId = await usuarioPorCustomer(customerId);
          if (userId) {
            await query`
              UPDATE users SET assinatura_status = 'pagamento_falhou'
              WHERE id = ${userId}`;
          }
        }
        break;
      }

      // Renovação paga → estende a validade
      case "invoice.paid": {
        const fatura = evento.data.object as Stripe.Invoice & {
          subscription?: string | null;
          parent?: { subscription_details?: { subscription?: string | null } };
        };
        const customerId =
          typeof fatura.customer === "string" ? fatura.customer : null;
        const subId =
          typeof fatura.subscription === "string"
            ? fatura.subscription
            : typeof fatura.parent?.subscription_details?.subscription ===
                "string"
              ? fatura.parent.subscription_details.subscription
              : null;
        if (subId) {
          const sub = await stripe().subscriptions.retrieve(subId);
          await sincronizarAssinatura(sub);
        } else if (customerId) {
          const userId = await usuarioPorCustomer(customerId);
          if (userId) {
            await query`
              UPDATE users SET plano = 'pro', assinatura_status = 'ativa'
              WHERE id = ${userId}`;
          }
        }
        break;
      }

      // Cobrança recusada → marca o status (mantém plano até cancelar)
      case "invoice.payment_failed": {
        const fatura = evento.data.object;
        const customerId =
          typeof fatura.customer === "string" ? fatura.customer : null;
        if (customerId) {
          const userId = await usuarioPorCustomer(customerId);
          if (userId) {
            await query`
              UPDATE users SET assinatura_status = 'pagamento_falhou'
              WHERE id = ${userId}`;
          }
        }
        break;
      }

      // Assinatura criada/atualizada/cancelada → sincroniza tudo
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted": {
        const sub = evento.data.object;
        if (evento.type === "customer.subscription.deleted") {
          const userId =
            (sub.metadata?.user_id as string | undefined) ??
            (typeof sub.customer === "string"
              ? await usuarioPorCustomer(sub.customer)
              : null);
          if (userId) {
            await query`
              UPDATE users
              SET plano = 'free', assinatura_status = 'cancelada',
                  assinatura_expira_em = NULL, cancelar_no_fim = false
              WHERE id = ${userId}`;
          }
        } else {
          await sincronizarAssinatura(sub);
        }
        break;
      }

      default:
        // Outros eventos (ex.: customer.created) são ignorados.
        break;
    }
  } catch (e) {
    console.error("[stripe/webhook]", evento.type, e);
    return NextResponse.json({ erro: "Erro ao processar o evento." }, { status: 500 });
  }

  return NextResponse.json({ recebido: true });
}
