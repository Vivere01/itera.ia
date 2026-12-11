import { NextRequest, NextResponse } from "next/server";
import { buscarUsuarioPorEmail, conferirSenha, criarSessao } from "@/lib/auth";

/** POST /api/auth/login */
export async function POST(req: NextRequest) {
  let email = "";
  let senha = "";
  try {
    const body = await req.json();
    email = String(body?.email ?? "").trim().toLowerCase();
    senha = String(body?.senha ?? "");
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const usuario = await buscarUsuarioPorEmail(email);
  if (!usuario || !(await conferirSenha(senha, usuario.senha_hash))) {
    return NextResponse.json(
      { erro: "E-mail ou senha incorretos." },
      { status: 401 }
    );
  }

  await criarSessao({ userId: usuario.id, email: usuario.email });
  return NextResponse.json({ ok: true });
}
