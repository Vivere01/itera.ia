import { NextRequest, NextResponse } from "next/server";
import {
  conferirSenha,
  exigirSessao,
  getSessao,
  hashSenha,
} from "@/lib/auth";
import { query } from "@/lib/db";

/** GET /api/auth/me → { logado, email, plano } (para a UI saber o estado) */
export async function GET() {
  const sessao = await getSessao();
  if (!sessao) {
    return NextResponse.json({ logado: false, email: null, plano: null });
  }

  const rows = await query<{
    email: string;
    plano: string;
    assinatura_status: string | null;
    assinatura_expira_em: string | null;
    cancelar_no_fim: boolean;
  }>`
    SELECT email, plano, assinatura_status,
           assinatura_expira_em::text, cancelar_no_fim
    FROM users WHERE id = ${sessao.userId}`;

  const u = rows[0];
  if (!u) {
    return NextResponse.json({ logado: false, email: null, plano: null });
  }

  return NextResponse.json({
    logado: true,
    email: u.email,
    plano: u.plano,
    assinaturaStatus: u.assinatura_status,
    assinaturaExpiraEm: u.assinatura_expira_em,
    cancelarNoFim: u.cancelar_no_fim,
  });
}

/** POST /api/auth/change-password — exige a senha atual. */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let atual = "";
  let nova = "";
  try {
    const body = await req.json();
    atual = String(body?.atual ?? "");
    nova = String(body?.nova ?? "");
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  if (nova.length < 6) {
    return NextResponse.json(
      { erro: "A nova senha precisa de ao menos 6 caracteres." },
      { status: 400 }
    );
  }

  const rows = await query<{ senha_hash: string }>`
    SELECT senha_hash FROM users WHERE id = ${sessao.userId}`;
  const hash = rows[0]?.senha_hash;
  if (!hash || !(await conferirSenha(atual, hash))) {
    return NextResponse.json(
      { erro: "Senha atual incorreta." },
      { status: 401 }
    );
  }

  const novoHash = await hashSenha(nova);
  await query`UPDATE users SET senha_hash = ${novoHash} WHERE id = ${sessao.userId}`;

  return NextResponse.json({ ok: true });
}
