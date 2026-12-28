/**
 * Medição de uso/custo de IA para o painel /admin.
 * O log é best-effort: falha de gravação nunca derruba a geração.
 */
import { rawQuery } from "./db";

export type EndpointIaUso =
  | "geracao_questoes"
  | "autopsia"
  | "resolucao"
  | "edital"
  | "importacao"
  | "outro";

export type UsoIaRegistrado = {
  userId?: string | null;
  simuladoId?: string | null;
  tentativaId?: string | null;
  questaoId?: string | null;
  endpoint: EndpointIaUso;
  modelo?: string | null;
  tokensEntrada: number;
  tokensSaida: number;
  tokensTotal?: number;
  cacheHit?: boolean;
  sucesso?: boolean;
  materia?: string | null;
};

const PRECO_POR_MILHAO_USD: Record<string, { entrada: number; saida: number }> = {
  "gemini-3.5-flash": { entrada: 1.5, saida: 9 },
  "gemini-3.5-flash-lite": { entrada: 0.3, saida: 2.5 },
};

export function custoEstimadoUsd(modelo: string | null | undefined, entrada: number, saida: number): number {
  const preco = modelo ? PRECO_POR_MILHAO_USD[modelo] : undefined;
  if (!preco) return 0;
  return (entrada * preco.entrada + saida * preco.saida) / 1_000_000;
}

export async function registrarUsoIa(uso: UsoIaRegistrado): Promise<void> {
  const tokensTotal = Math.max(0, Math.round(uso.tokensTotal ?? uso.tokensEntrada + uso.tokensSaida));
  const tokensEntrada = Math.max(0, Math.round(uso.tokensEntrada));
  const tokensSaida = Math.max(0, Math.round(uso.tokensSaida));
  const custo = custoEstimadoUsd(uso.modelo, tokensEntrada, tokensSaida);
  try {
    await rawQuery(
      `INSERT INTO ia_uso
         (user_id, simulado_id, tentativa_id, questao_id, endpoint, modelo,
          tokens_entrada, tokens_saida, tokens_total, custo_usd, cache_hit,
          sucesso, materia)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)`,
      [
        uso.userId ?? null,
        uso.simuladoId ?? null,
        uso.tentativaId ?? null,
        uso.questaoId ?? null,
        uso.endpoint,
        uso.modelo ?? null,
        tokensEntrada,
        tokensSaida,
        tokensTotal,
        custo,
        uso.cacheHit ?? false,
        uso.sucesso ?? true,
        uso.materia ?? null,
      ]
    );
  } catch (e) {
    console.error("[ia-uso] falha ao registrar uso:", e);
  }
}
