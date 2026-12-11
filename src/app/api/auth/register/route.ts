import { NextRequest, NextResponse } from "next/server";
import { criarSessao, hashSenha } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

/** POST /api/auth/register — exige apenas email + senha. */
export async function POST(req: NextRequest) {
  let email = "";
  let senha = "";
  let nome: string | undefined;
  try {
    const body = await req.json();
    email = String(body?.email ?? "").trim().toLowerCase();
    senha = String(body?.senha ?? "");
    nome = body?.nome ? String(body.nome).trim() : undefined;
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ erro: "E-mail inválido." }, { status: 400 });
  }
  if (senha.length < 6) {
    return NextResponse.json(
      { erro: "A senha precisa de ao menos 6 caracteres." },
      { status: 400 }
    );
  }

  const existe = await queryOne`SELECT id FROM users WHERE lower(email) = lower(${email})`;
  if (existe) {
    return NextResponse.json(
      { erro: "Já existe uma conta com este e-mail." },
      { status: 409 }
    );
  }

  const hash = await hashSenha(senha);
  const novo = await queryOne<{ id: string }>`
    INSERT INTO users (email, senha_hash, nome)
    VALUES (${email}, ${hash}, ${nome ?? null})
    RETURNING id`;
  if (!novo) {
    return NextResponse.json({ erro: "Erro ao criar conta." }, { status: 500 });
  }

  await criarSessao({ userId: novo.id, email });
  return NextResponse.json({ ok: true });
}
