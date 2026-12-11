// Executa o schema no Neon. Uso: npm run db:migrate
// Lê .env.local / .env automaticamente (Node 20+).
import { neon } from "@neondatabase/serverless";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

// carrega .env.local manualmente (para fora do Next)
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

const sql = neon(url);
const ddl = readFileSync(resolve(base, "scripts/schema.sql"), "utf8");

// Remove comentários de linha ANTES de dividir (senão um "-- Tabela X"
// antes do CREATE TABLE faria o bloco inteiro ser descartado).
const semComentarios = ddl
  .split(/\r?\n/)
  .filter((l) => !l.trim().startsWith("--"))
  .join("\n");

// Neon (HTTP) não aceita múltiplos statements de uma vez → executa por bloco.
const blocos = semComentarios
  .split(";")
  .map((b) => b.trim())
  .filter((b) => b.length > 0);

let ok = 0;
for (const bloco of blocos) {
  await sql.query(bloco);
  ok++;
}
console.log(`✔ ${ok} statements executados com sucesso.`);
process.exit(0);
