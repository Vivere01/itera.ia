// Cria (ou atualiza) uma conta e libera o plano PRO nela.
//
//   node scripts/liberar-acesso.mjs <email> [senha]
//
// - conta nova: a senha é obrigatória
// - conta existente: só atualiza a senha se a senha for informada
// - em ambos os casos, o plano vira "pro" (plataforma não tem plano grátis)
//
// O segredo vem por argumento — não cole este comando em repositórios,
// tickets ou logs. Uso pontual de operação.
import { neon } from "@neondatabase/serverless";
import bcrypt from "bcryptjs";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// carrega .env.local / .env (para fora do Next)
const base = resolve(dirname(fileURLToPath(import.meta.url)), "..");
for (const arquivo of [".env.local", ".env"]) {
  try {
    for (const linha of readFileSync(resolve(base, arquivo), "utf8").split(/\r?\n/)) {
      const m = linha.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
    }
  } catch {}
}

const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL não encontrada.");
  process.exit(1);
}

const [, , emailArg, senhaArg] = process.argv;
const email = String(emailArg ?? "").trim().toLowerCase();
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.error("Uso: node scripts/liberar-acesso.mjs <email> [senha]");
  process.exit(1);
}

const sql = neon(url);
const hash = senhaArg ? await bcrypt.hash(senhaArg, 10) : null;

const existente = await sql`SELECT id FROM users WHERE lower(email) = lower(${email})`;
let id;

if (existente.length > 0) {
  id = existente[0].id;
  if (hash) {
    await sql`UPDATE users SET senha_hash = ${hash} WHERE id = ${id}`;
    console.log(`• senha atualizada da conta existente: ${email}`);
  } else {
    console.log(`• conta já existia (senha mantida): ${email}`);
  }
} else {
  if (!hash) {
    console.error("Conta inexistente — informe a senha para criá-la.");
    process.exit(1);
  }
  const novo = await sql`
    INSERT INTO users (email, senha_hash) VALUES (${email}, ${hash}) RETURNING id`;
  id = novo[0].id;
  console.log(`✔ conta criada: ${email}`);
}

await sql`
  UPDATE users
     SET plano = 'pro',
         assinatura_status = 'ativa',
         assinatura_expira_em = '2099-12-31T23:59:59Z'
   WHERE id = ${id}`;

const linha = await sql`
  SELECT email, plano, assinatura_status, assinatura_expira_em::text AS expira
    FROM users WHERE id = ${id}`;

console.log("✔ acesso liberado →", linha[0]);
process.exit(0);
