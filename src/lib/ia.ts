/**
 * Cliente de IA (API REST — sem SDK, zero dependências extras).
 *
 * A chave é lida de qualquer um destes nomes de env var, para funcionar
 * tanto no padrão da comunidade quanto como já foi cadastrado na Vercel:
 *   GEMINI_KEY | GEMINI_API_KEY | GEMINE_KEY
 *
 * Se nenhuma chave existir, `iaDisponivel()` retorna false e as rotas
 * caem automaticamente no modo heurístico (o app nunca fica bloqueado).
 *
 * O nome do provedor é detalhe de backend — nada aqui é exposto na UI.
 */

const BASE = "https://generativelanguage.googleapis.com/v1beta/models";

/**
 * Modelos tentados em ordem. Se o principal deixar de existir para a
 * chave (a API responde 404 "no longer available"), cai para o próximo
 * — o app nunca fica sem IA por mudança do provedor.
 */
const MODELOS = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];

/** Modelo que deu certo por último — evita re-testar o que deu 404. */
let modeloAtivo: string | null = null;

export function getIaKey(): string | null {
  const key =
    process.env.GEMINI_KEY ||
    process.env.GEMINI_API_KEY ||
    process.env.GEMINE_KEY;
  return key && key.trim().length > 0 ? key.trim() : null;
}

export function iaDisponivel(): boolean {
  return getIaKey() !== null;
}

type Json = Record<string, unknown>;

import { registrarUsoIa, type EndpointIaUso } from "./ia-uso";

export type UsoModelo = {
  modelo: string;
  tokensEntrada: number;
  tokensSaida: number;
  tokensTotal: number;
};

/**
 * Chama o modelo pedindo JSON puro (`responseMimeType: application/json`).
 * Retorna `{ ok: false }` em qualquer falha — o chamador decide o fallback.
 * Quando `uso` é informado, cada tentativa paga é registrada em `ia_uso`.
 */
export async function gerarJson<T>(
  prompt: string,
  opts: {
    system?: string;
    timeoutMs?: number;
    maxOutputTokens?: number;
    uso?: {
      endpoint: EndpointIaUso;
      userId?: string | null;
      simuladoId?: string | null;
      tentativaId?: string | null;
      questaoId?: string | null;
      materia?: string | null;
    };
  } = {}
): Promise<
  | { ok: true; data: T; uso: UsoModelo }
  | { ok: false; motivo: string; uso?: UsoModelo }
> {
  const key = getIaKey();
  if (!key) return { ok: false, motivo: "sem_chave" };

  const ordem = modeloAtivo
    ? [modeloAtivo, ...MODELOS.filter((m) => m !== modeloAtivo)]
    : MODELOS;

  let ultimo: { ok: false; motivo: string; uso?: UsoModelo } = { ok: false, motivo: "desconhecido" };
  for (const modelo of ordem) {
    const r = await chamarModelo<T>(key, modelo, prompt, opts);
    if (opts.uso && r.uso) {
      await registrarUsoIa({
        ...opts.uso,
        modelo,
        tokensEntrada: r.uso.tokensEntrada,
        tokensSaida: r.uso.tokensSaida,
        tokensTotal: r.uso.tokensTotal,
        sucesso: r.ok,
      });
    }
    if (r.ok) {
      modeloAtivo = modelo;
      return r;
    }
    ultimo = { ok: false, motivo: `${modelo}: ${r.motivo}`, uso: r.uso };
  }
  return ultimo;
}

async function chamarModelo<T>(
  key: string,
  modelo: string,
  prompt: string,
  opts: { system?: string; timeoutMs?: number; maxOutputTokens?: number }
): Promise<
  | { ok: true; data: T; uso: UsoModelo }
  | { ok: false; motivo: string; uso?: UsoModelo }
> {
  const body: Json = {
    contents: [
      {
        role: "user",
        parts: [{ text: prompt }],
      },
    ],
    generationConfig: {
      responseMimeType: "application/json",
      temperature: 0.2,
      maxOutputTokens: opts.maxOutputTokens ?? 4096,
    },
  };
  if (opts.system) {
    body.systemInstruction = { parts: [{ text: opts.system }] };
  }

  try {
    const res = await fetch(`${BASE}/${modelo}:generateContent`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": key,
      },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(opts.timeoutMs ?? 30_000),
    });

    if (!res.ok) {
      const detalhe = await res.text().catch(() => "");
      // 400/403/404 costumam ser chave inválida ou modelo indisponível.
      return {
        ok: false,
        motivo: `http_${res.status}: ${detalhe.slice(0, 200)}`,
      };
    }

    const json = (await res.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
      usageMetadata?: {
        promptTokenCount?: number;
        candidatesTokenCount?: number;
        totalTokenCount?: number;
      };
    };
    const usoResposta: UsoModelo | undefined = json.usageMetadata
      ? {
          modelo,
          tokensEntrada: json.usageMetadata.promptTokenCount ?? 0,
          tokensSaida: json.usageMetadata.candidatesTokenCount ?? 0,
          tokensTotal:
            json.usageMetadata.totalTokenCount ??
            (json.usageMetadata.promptTokenCount ?? 0) +
              (json.usageMetadata.candidatesTokenCount ?? 0),
        }
      : undefined;
    const texto = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!texto) return { ok: false, motivo: "resposta_vazia", uso: usoResposta };

    try {
      return { ok: true, data: JSON.parse(texto) as T, uso: usoResposta ?? {
        modelo,
        tokensEntrada: 0,
        tokensSaida: 0,
        tokensTotal: 0,
      } };
    } catch {
      return { ok: false, motivo: "json_invalido", uso: usoResposta };
    }
  } catch (err) {
    return {
      ok: false,
      motivo: err instanceof Error ? err.message : "erro_desconhecido",
    };
  }
}
