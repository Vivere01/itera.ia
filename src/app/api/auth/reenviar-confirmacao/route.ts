import { NextRequest, NextResponse } from "next/server";
import { buscarUsuarioPorEmail } from "@/lib/auth";
import { enviarEmailConfirmacao } from "@/lib/email";

/**
 * POST /api/auth/reenviar-confirmacao { email }
 * Resposta genérica sempre (não revela se o e-mail tem conta).
 */
export async function POST(req: NextRequest) {
  let email = "";
  try {
    const body = await req.json();
    email = String(body?.email ?? "").trim().toLowerCase();
  } catch {
    return NextResponse.json({ ok: true });
  }

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    const usuario = await buscarUsuarioPorEmail(email);
    if (usuario && !usuario.email_confirmado_em) {
      const origem = new URL(req.url).origin;
      await enviarEmailConfirmacao(origem, {
        userId: usuario.id,
        email: usuario.email,
      });
    }
  }

  return NextResponse.json({ ok: true });
}
