import { NextRequest, NextResponse } from "next/server";
import { criarSessao } from "@/lib/auth";
import { query } from "@/lib/db";
import { consumirTokenEmail } from "@/lib/email";

/**
 * POST /api/auth/confirmar-email { token }
 * Confirma o e-mail (uso único) e já entra na conta (sessão criada).
 */
export async function POST(req: NextRequest) {
  let token = "";
  try {
    const body = await req.json();
    token = String(body?.token ?? "");
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const dono = await consumirTokenEmail(token, "confirmacao");
  if (!dono) {
    return NextResponse.json(
      {
        erro:
          "Link inválido ou expirado. Entre na sua conta e reenvie o e-mail de confirmação.",
      },
      { status: 400 }
    );
  }

  await query`
    UPDATE users SET email_confirmado_em = now() WHERE id = ${dono.userId}`;

  await criarSessao({ userId: dono.userId, email: dono.email });
  return NextResponse.json({ ok: true });
}
