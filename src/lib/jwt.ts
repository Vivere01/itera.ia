import { jwtVerify } from "jose";

/**
 * Sessão (JWT) — fonte única usada por `lib/auth.ts` (rotas/páginas) e por
 * `proxy.ts` (gate de acesso). Só importa `jose`, então é seguro levar para
 * o Proxy sem puxar `next/headers`/`bcrypt` para dentro dele.
 */

/** Nome do cookie de sessão. */
export const COOKIE_SESSAO = "itera_session";

export type DadosSessao = { userId: string; email: string };

/** Segredo do JWT. Lança erro claro quando AUTH_SECRET não está configurado. */
export function segredo(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET ausente (.env.local / Vercel).");
  return new TextEncoder().encode(s);
}

/**
 * Valida um token de sessão.
 * Retorna null se o token estiver ausente, expirado, inválido ou se
 * AUTH_SECRET não estiver configurado.
 */
export async function verificarToken(
  token: string | undefined | null
): Promise<DadosSessao | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, segredo());
    if (!payload.sub) return null;
    return { userId: payload.sub, email: String(payload.email ?? "") };
  } catch {
    return null;
  }
}
