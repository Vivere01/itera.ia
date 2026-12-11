import { neon } from "@neondatabase/serverless";

/**
 * Conexão Neon (serverless) — funciona na Vercel e localmente.
 * O driver usa HTTP por query, não há pool para gerenciar.
 */

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL ausente. Copie .env.example para .env.local e preencha."
  );
}

const sql = neon(process.env.DATABASE_URL);

/** Query parametrizada. Ex.: query`SELECT * FROM users WHERE id = ${id}` */
export async function query<T = Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T[]> {
  const rows = (await sql(strings, ...values)) as T[];
  return rows;
}

/** Query única (primeira linha) ou null. */
export async function queryOne<T = Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T | null> {
  const rows = await query<T>(strings, ...values);
  return rows[0] ?? null;
}

/**
 * SQL bruto com placeholders $1..$N — para casos em que o SQL é montado
 * dinamicamente (ex.: nomes de tabela). Use apenas com identificador
 * vindo de whitelist; os VALORES sempre vão em `params`.
 */
export async function rawQuery<T = Record<string, unknown>>(
  text: string,
  params: unknown[] = []
): Promise<T[]> {
  const rows = (await sql.query(text, params)) as T[];
  return rows;
}
