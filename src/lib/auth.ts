import { cookies } from "next/headers";
import { SignJWT } from "jose";
import bcrypt from "bcryptjs";
import { queryOne } from "./db";
import { COOKIE_SESSAO, segredo, verificarToken } from "./jwt";

const COOKIE = COOKIE_SESSAO;
const DIA = 60 * 60 * 24;

export type Sessao = { userId: string; email: string };

// ── Senhas ────────────────────────────────────────────────────────
export async function hashSenha(senha: string): Promise<string> {
  return bcrypt.hash(senha, 10);
}

export async function conferirSenha(
  senha: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(senha, hash);
}

// ── Sessão (JWT em cookie httpOnly) ───────────────────────────────
export async function criarSessao(sessao: Sessao): Promise<void> {
  const token = await new SignJWT({ email: sessao.email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sessao.userId)
    .setIssuedAt()
    .setExpirationTime(`${DIA * 7}s`)
    .sign(segredo());

  const store = await cookies();
  store.set(COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: DIA * 7,
  });
}

export async function encerrarSessao(): Promise<void> {
  const store = await cookies();
  store.delete(COOKIE);
}

/** Lê e valida o JWT. null = não logado. */
export async function getSessao(): Promise<Sessao | null> {
  const store = await cookies();
  return verificarToken(store.get(COOKIE)?.value);
}

/** Para páginas/rotas autenticadas — redireciona se não houver sessão. */
export async function exigirSessao(): Promise<Sessao> {
  const sessao = await getSessao();
  if (!sessao) {
    const { redirect } = await import("next/navigation");
    redirect("/login");
  }
  return sessao as Sessao;
}

export type Usuario = {
  id: string;
  email: string;
  senha_hash: string;
  nome: string | null;
  email_confirmado_em: string | null;
  is_admin: boolean;
  created_at: string;
};

export async function buscarUsuarioPorEmail(
  email: string
): Promise<Usuario | null> {
  return queryOne<Usuario>`
    SELECT * FROM users WHERE lower(email) = lower(${email})`;
}
