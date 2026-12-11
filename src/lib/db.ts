import { neon } from "@neondatabase/serverless";
import type { NeonQueryFunction } from "@neondatabase/serverless";

/**
 * Conexão Neon (serverless) — funciona na Vercel e localmente.
 * O driver usa HTTP por query, não há pool para gerenciar.
 *
 * Inicialização LAZY: o cliente só é criado na primeira query. Assim um
 * `next build` sem as env vars de banco não quebra — o erro (claro) só
 * aparece em runtime, na primeira consulta.
 */

let cliente: NeonQueryFunction<false, false> | null = null;

function sql(): NeonQueryFunction<false, false> {
  if (!cliente) {
    // Aceita os nomes que a Vercel/Neon criam automaticamente
    // (POSTGRES_URL vem da integração; DATABASE_URL é o nosso padrão local).
    const urlBanco =
      process.env.DATABASE_URL ||
      process.env.POSTGRES_URL ||
      process.env.POSTGRES_PRISMA_URL ||
      process.env.NEON_DATABASE_URL ||
      null;

    if (!urlBanco) {
      throw new Error(
        "Banco não configurado: defina DATABASE_URL (ou POSTGRES_URL) — veja .env.example."
      );
    }
    cliente = neon(urlBanco);
  }
  return cliente;
}

/** Query parametrizada. Ex.: query`SELECT * FROM users WHERE id = ${id}` */
export async function query<T = Record<string, unknown>>(
  strings: TemplateStringsArray,
  ...values: unknown[]
): Promise<T[]> {
  const rows = (await sql()(strings, ...values)) as T[];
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
  const rows = (await sql().query(text, params)) as T[];
  return rows;
}
