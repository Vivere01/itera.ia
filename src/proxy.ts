import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_SESSAO, verificarToken } from "./lib/jwt";
import { queryOne } from "./lib/db";

/**
 * Gate de acesso da ITERA.IA.
 *
 * (Next.js 16: o antigo `middleware.ts` foi renomeado para `proxy.ts`.)
 *
 * Regras:
 *  - `/api/auth/*` e `/api/stripe/*` passam sempre — login, cadastro,
 *    logout, checkout e webhook (este valida a assinatura sozinho);
 *  - todo o resto exige sessão válida;
 *  - `/app/perfil` é a tela de assinatura: exige sessão, mas não plano;
 *  - `/admin` exige sessão + autorização administrativa (is_admin ou
 *    ADMIN_EMAILS); não-admin volta para /app;
 *  - sem plano PRO → página vai para `/app/perfil` e API responde 402.
 *
 * A plataforma não tem plano grátis: quem não é PRO não entra no app.
 */

const ROTAS_LIVRES = ["/api/auth", "/api/stripe", "/api/quiz"];

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Login/cadastro/logout/checkout/webhook não passam por aqui.
  if (ROTAS_LIVRES.some((p) => pathname === p || pathname.startsWith(`${p}/`))) {
    return NextResponse.next();
  }

  const sessao = await verificarToken(request.cookies.get(COOKIE_SESSAO)?.value);
  const api = pathname.startsWith("/api");

  if (!sessao) {
    return api
      ? NextResponse.json(
          { erro: "Sessão expirada. Entre novamente." },
          { status: 401 }
        )
      : NextResponse.redirect(new URL("/login", request.url));
  }

  // Tela de assinatura: acessível com qualquer plano (é pra ela que
  // mandamos quem ainda não assinou — não pode redirecionar de volta).
  if (pathname === "/app/perfil") return NextResponse.next();

  // Área administrativa: somente admins (banco is_admin ou ADMIN_EMAILS).
  // Valida pelo e-mail atual do banco — não só pelo e-mail embutido no JWT,
  // para sessões antigas/migradas não caírem no redirect indevido.
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    const { emailsAdminPorEnv } = await import("./lib/admin");
    const admin = await queryOne<{ email: string; is_admin: boolean }>`
      SELECT email, is_admin FROM users WHERE id = ${sessao.userId}`;
    const emailBanco = (admin?.email ?? "").trim().toLowerCase();
    const emailSessao = sessao.email.trim().toLowerCase();
    const permitidos = emailsAdminPorEnv();
    if (
      admin?.is_admin ||
      permitidos.includes(emailBanco) ||
      permitidos.includes(emailSessao)
    ) {
      return NextResponse.next();
    }
    return NextResponse.redirect(new URL("/app", request.url));
  }

  const usuario = await queryOne<{ plano: string }>`
    SELECT plano FROM users WHERE id = ${sessao.userId}`;

  if (usuario?.plano === "pro") return NextResponse.next();

  return api
    ? NextResponse.json(
        { erro: "Plano PRO necessário para usar este recurso.", plano: "free" },
        { status: 402 }
      )
    : NextResponse.redirect(new URL("/app/perfil?assinar=necessario", request.url));
}

export const config = {
  matcher: ["/app", "/app/:path*", "/admin", "/admin/:path*", "/api/:path*"],
};
