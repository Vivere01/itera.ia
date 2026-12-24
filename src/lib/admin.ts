/**
 * Autorização administrativa.
 * Admins são usuários com `is_admin = true` no banco OU e-mails listados
 * em ADMIN_EMAILS (separados por vírgula). O fallback por e-mail evita
 * depender de uma migração manual para liberar o dono.
 */
import { queryOne } from "./db";

const ADMIN_FALLBACK = ["matheusoliveiraabreu3@gmail.com"];

export function emailsAdminPorEnv(): string[] {
  const configurados = (process.env.ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return configurados.length ? configurados : ADMIN_FALLBACK;
}

export async function ehAdmin(userId: string, email?: string): Promise<boolean> {
  const row = await queryOne<{ email: string; is_admin: boolean }>`
    SELECT email, is_admin FROM users WHERE id = ${userId}`;
  if (row?.is_admin) return true;
  const permitidos = emailsAdminPorEnv();
  const emailBanco = (row?.email ?? "").trim().toLowerCase();
  const emailSessao = (email ?? "").trim().toLowerCase();
  return (
    permitidos.includes(emailBanco) || permitidos.includes(emailSessao)
  );
}
