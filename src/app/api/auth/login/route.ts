import { NextRequest, NextResponse } from "next/server";
import { buscarUsuarioPorEmail, conferirSenha, criarSessao } from "@/lib/auth";
import { emailConfigurado } from "@/lib/email";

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

  // Senha certa mas e-mail ainda não confirmado (só vale com o
  // serviço de e-mail configurado; contas antigas já são confirmadas).
  if (!usuario.email_confirmado_em && emailConfigurado()) {
    return NextResponse.json(
      {
        erro:
          "Confirme seu e-mail para entrar — enviamos um link para sua caixa de entrada.",
        naoConfirmado: true,
      },
      { status: 403 }
    );
  }

  await criarSessao({ userId: usuario.id, email: usuario.email });
  return NextResponse.json({ ok: true });
}
