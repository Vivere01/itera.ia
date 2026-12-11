import { cookies } from "next/headers";
import { SignJWT, jwtVerify } from "jose";
import bcrypt from "bcryptjs";
import { queryOne } from "./db";

const COOKIE = "itera_session";
const DIA = 60 * 60 * 24;

function secret(): Uint8Array {
  const s = process.env.AUTH_SECRET;
  if (!s) throw new Error("AUTH_SECRET ausente (.env.local / Vercel).");
  return new TextEncoder().encode(s);
}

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
    .sign(secret());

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
  const token = store.get(COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    if (!payload.sub) return null;
    return { userId: payload.sub, email: String(payload.email ?? "") };
  } catch {
    return null;
  }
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
  created_at: string;
};

export async function buscarUsuarioPorEmail(
  email: string
): Promise<Usuario | null> {
  return queryOne<Usuario>`
    SELECT * FROM users WHERE lower(email) = lower(${email})`;
}
