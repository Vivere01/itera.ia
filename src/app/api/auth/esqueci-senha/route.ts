import { NextRequest, NextResponse } from "next/server";
import { buscarUsuarioPorEmail } from "@/lib/auth";
import { enviarEmailRecuperacao } from "@/lib/email";

/**
 * POST /api/auth/esqueci-senha { email }
 * Resposta genérica sempre (não revela se o e-mail tem conta).
 * Se a conta existir (e o e-mail estiver configurado), envia o link
 * de redefinição (válido por 1 hora, uso único).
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
    if (usuario) {
      const origem = new URL(req.url).origin;
      await enviarEmailRecuperacao(origem, {
        userId: usuario.id,
        email: usuario.email,
      });
    }
  }

  return NextResponse.json({ ok: true });
}
