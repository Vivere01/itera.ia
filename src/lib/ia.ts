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

const ENDPOINT =
  "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent";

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

/**
 * Chama o modelo pedindo JSON puro (`responseMimeType: application/json`).
 * Retorna `{ ok: false }` em qualquer falha — o chamador decide o fallback.
 */
export async function gerarJson<T>(
  prompt: string,
  opts: { system?: string; timeoutMs?: number } = {}
): Promise<{ ok: true; data: T } | { ok: false; motivo: string }> {
  const key = getIaKey();
  if (!key) return { ok: false, motivo: "sem_chave" };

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
      maxOutputTokens: 4096,
    },
  };
  if (opts.system) {
    body.systemInstruction = { parts: [{ text: opts.system }] };
  }

  try {
    const res = await fetch(ENDPOINT, {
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
    };
    const texto = json.candidates?.[0]?.content?.parts
      ?.map((p) => p.text ?? "")
      .join("")
      .trim();

    if (!texto) return { ok: false, motivo: "resposta_vazia" };

    try {
      return { ok: true, data: JSON.parse(texto) as T };
    } catch {
      return { ok: false, motivo: "json_invalido" };
    }
  } catch (err) {
    return {
      ok: false,
      motivo: err instanceof Error ? err.message : "erro_desconhecido",
    };
  }
}
