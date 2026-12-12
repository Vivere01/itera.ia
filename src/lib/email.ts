/**
 * E-mail transacional (Resend) + tokens de confirmação/recuperação.
 *
 * Configuração (Vercel → Settings → Environment Variables):
 *   RESEND_API_KEY  chave da API do Resend
 *   EMAIL_FROM      remetente, ex.: "ITERA.IA <contato@iteraia.confere.sbs>"
 *                   (o domínio precisa estar verificado no Resend)
 *
 * URLs de teste: RESEND_API_KEY (e a confirmação obrigatória) só são
 * exigidos quando a chave está configurada — sem ela, o cadastro/login
 * seguem como antes (nenhum envio é tentado). O token em claro existe
 * apenas no link enviado; no banco fica só o hash SHA-256.
 */
import crypto from "node:crypto";
import { query, queryOne } from "./db";

export function emailConfigurado(): boolean {
  return !!process.env.RESEND_API_KEY?.trim();
}

function remetente(): string {
  return (
    process.env.EMAIL_FROM?.trim() || "ITERA.IA <onboarding@resend.dev>"
  );
}

/** Envia um e-mail. Devolve false (sem lançar) se não houver chave/falhar. */
export async function enviarEmail(opts: {
  para: string;
  assunto: string;
  html: string;
  texto: string;
}): Promise<boolean> {
  const key = process.env.RESEND_API_KEY?.trim();
  if (!key) return false;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: remetente(),
        to: [opts.para],
        subject: opts.assunto,
        html: opts.html,
        text: opts.texto,
      }),
    });
    if (!res.ok) {
      const detalhe = await res.text().catch(() => "");
      console.error("[email] Resend recusou o envio:", res.status, detalhe.slice(0, 200));
      return false;
    }
    return true;
  } catch (e) {
    console.error("[email] falha de rede:", e instanceof Error ? e.message : e);
    return false;
  }
}

// ── Tokens ──────────────────────────────────────────────────────────

export type TipoTokenEmail = "confirmacao" | "recuperacao";

const TTL_MIN: Record<TipoTokenEmail, number> = {
  confirmacao: 24 * 60, // 24h
  recuperacao: 60, // 1h
};

function hashToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

/**
 * Cria um token novo (invalidando os anteriores ainda abertos do mesmo
 * tipo). Devolve o token em claro — único momento em que ele existe.
 * Respeita um cooldown de 60s entre envios do mesmo tipo.
 */
async function criarTokenEmail(
  userId: string,
  tipo: TipoTokenEmail
): Promise<string | null> {
  const ultimo = await queryOne<{ criado_em: string }>`
    SELECT criado_em::text AS criado_em FROM email_tokens
    WHERE user_id = ${userId} AND tipo = ${tipo}
    ORDER BY criado_em DESC LIMIT 1`;
  if (
    ultimo &&
    Date.now() - new Date(ultimo.criado_em).getTime() < 60_000
  ) {
    return null; // cooldown: não reenviar agora
  }

  const token = crypto.randomBytes(32).toString("base64url");

  await query`
    UPDATE email_tokens SET usado_em = now()
    WHERE user_id = ${userId} AND tipo = ${tipo} AND usado_em IS NULL`;

  await query`
    INSERT INTO email_tokens (user_id, tipo, token_hash, expira_em)
    VALUES (${userId}, ${tipo}, ${hashToken(token)},
            now() + ${TTL_MIN[tipo]} * interval '1 minute')`;

  return token;
}

/** Valida e consome um token (uso único). Devolve o usuário dono. */
export async function consumirTokenEmail(
  token: string,
  tipo: TipoTokenEmail
): Promise<{ userId: string; email: string } | null> {
  if (!token || token.length < 20) return null;

  const row = await queryOne<{
    id: string;
    user_id: string;
    email: string;
    expira_em: string;
    usado_em: string | null;
  }>`
    SELECT t.id, t.user_id, u.email,
           t.expira_em::text AS expira_em, t.usado_em::text AS usado_em
    FROM email_tokens t
    JOIN users u ON u.id = t.user_id
    WHERE t.token_hash = ${hashToken(token)} AND t.tipo = ${tipo}`;

  if (!row || row.usado_em) return null;
  if (new Date(row.expira_em).getTime() < Date.now()) return null;

  await query`UPDATE email_tokens SET usado_em = now() WHERE id = ${row.id}`;
  // Consumir invalida qualquer outro link aberto do mesmo tipo.
  await query`
    UPDATE email_tokens SET usado_em = now()
    WHERE user_id = ${row.user_id} AND tipo = ${tipo} AND usado_em IS NULL`;

  return { userId: row.user_id, email: row.email };
}

// ── E-mails de confirmação e recuperação ────────────────────────────

function templateEmail(opts: {
  titulo: string;
  intro: string;
  botaoRotulo: string;
  botaoUrl: string;
  rodape: string;
}): { html: string; texto: string } {
  const html = `<!doctype html>
<html lang="pt-BR"><body style="margin:0;background:#f4f4f6;font-family:Arial,Helvetica,sans-serif;color:#1e2530">
  <div style="max-width:560px;margin:24px auto;background:#ffffff;border:1px solid #e5e7eb;border-radius:12px;padding:32px">
    <p style="font-size:20px;font-weight:bold;margin:0 0 8px">ITERA.IA</p>
    <h1 style="font-size:18px;margin:12px 0">${opts.titulo}</h1>
    <p style="font-size:14px;line-height:1.6;color:#4b5563">${opts.intro}</p>
    <p style="text-align:center;margin:28px 0">
      <a href="${opts.botaoUrl}" style="background:#7c3aed;color:#ffffff;text-decoration:none;font-size:14px;font-weight:bold;padding:12px 24px;border-radius:8px;display:inline-block">${opts.botaoRotulo}</a>
    </p>
    <p style="font-size:12px;color:#9ca3af;line-height:1.6">${opts.rodape}<br>Se você não fez esta solicitação, ignore este e-mail.</p>
  </div>
</body></html>`;

  const texto = [
    `ITERA.IA — ${opts.titulo}`,
    "",
    opts.intro.replace(/<[^>]+>/g, ""),
    "",
    `${opts.botaoRotulo}: ${opts.botaoUrl}`,
    "",
    opts.rodape,
    "Se você não fez esta solicitação, ignore este e-mail.",
  ].join("\n");

  return { html, texto };
}

/** Envia o link de confirmação de cadastro. False se e-mail não configurado/cooldown/falha. */
export async function enviarEmailConfirmacao(
  origem: string,
  usuario: { userId: string; email: string }
): Promise<boolean> {
  if (!emailConfigurado()) return false;
  const token = await criarTokenEmail(usuario.userId, "confirmacao");
  if (!token) return false;

  const { html, texto } = templateEmail({
    titulo: "Confirme seu e-mail para ativar sua conta",
    intro:
      "Falta um passo para sua conta ficar pronta: confirme que este é o seu e-mail. Depois disso, é só assinar e começar a treinar.",
    botaoRotulo: "Confirmar meu e-mail",
    botaoUrl: `${origem}/confirmar-email?token=${token}`,
    rodape: "Este link é pessoal, vale por 24 horas e só pode ser usado uma vez.",
  });

  return enviarEmail({
    para: usuario.email,
    assunto: "Confirme seu e-mail — Itera.IA",
    html,
    texto,
  });
}

/** Envia o link de redefinição de senha. False se e-mail não configurado/cooldown/falha. */
export async function enviarEmailRecuperacao(
  origem: string,
  usuario: { userId: string; email: string }
): Promise<boolean> {
  if (!emailConfigurado()) return false;
  const token = await criarTokenEmail(usuario.userId, "recuperacao");
  if (!token) return false;

  const { html, texto } = templateEmail({
    titulo: "Redefina sua senha",
    intro:
      "Recebemos um pedido para redefinir a senha da sua conta. Toque no botão abaixo para criar uma nova senha.",
    botaoRotulo: "Redefinir minha senha",
    botaoUrl: `${origem}/redefinir-senha?token=${token}`,
    rodape: "Este link é pessoal, vale por 1 hora e só pode ser usado uma vez.",
  });

  return enviarEmail({
    para: usuario.email,
    assunto: "Redefina sua senha — Itera.IA",
    html,
    texto,
  });
}
