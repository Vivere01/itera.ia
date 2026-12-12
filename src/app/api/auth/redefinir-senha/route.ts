import { NextRequest, NextResponse } from "next/server";
import { hashSenha } from "@/lib/auth";
import { query } from "@/lib/db";
import { consumirTokenEmail } from "@/lib/email";

/**
 * POST /api/auth/redefinir-senha { token, senha }
 * Troca a senha usando o token do e-mail de recuperação (uso único).
 */
export async function POST(req: NextRequest) {
  let token = "";
  let senha = "";
  try {
    const body = await req.json();
    token = String(body?.token ?? "");
    senha = String(body?.senha ?? "");
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  if (senha.length < 6) {
    return NextResponse.json(
      { erro: "A senha precisa de ao menos 6 caracteres." },
      { status: 400 }
    );
  }

  const dono = await consumirTokenEmail(token, "recuperacao");
  if (!dono) {
    return NextResponse.json(
      {
        erro:
          "Link inválido ou expirado. Solicite um novo link de recuperação.",
      },
      { status: 400 }
    );
  }

  const hash = await hashSenha(senha);
  // Quem redefiniu pelo link controla o e-mail: fica confirmado também.
  await query`
    UPDATE users
    SET senha_hash = ${hash},
        email_confirmado_em = COALESCE(email_confirmado_em, now())
    WHERE id = ${dono.userId}`;

  return NextResponse.json({ ok: true });
}
