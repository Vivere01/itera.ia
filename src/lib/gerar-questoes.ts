/**
 * Geração de questões novas no MESMO estilo das questões importadas
 * do PDF/prova antiga do usuário.
 *
 * A ideia: as questões que o usuário subiu viram "exemplares de estilo"
 * (enunciado, nível, formato de alternativas) e a IA produz questões
 * novas seguindo essa lógica — para os simulados usarem tanto as
 * reais importadas quanto as criadas sob medida.
 *
 * Servidor apenas (usa IA + banco) — importar só de rotas de API.
 * Nenhum nome de provedor aparece em texto voltado ao usuário.
 */

import { gerarJson, iaDisponivel } from "@/lib/ia";
import { query } from "@/lib/db";

export type QuestaoExemplo = {
  enunciado: string;
  alt_a: string;
  alt_b: string;
  alt_c: string | null;
  alt_d: string | null;
  alt_e: string | null;
  gabarito: string;
  fonte: string | null;
};

export type QuestaoGerada = {
  enunciado: string;
  alternativas: Partial<Record<"A" | "B" | "C" | "D" | "E", string>>;
  gabarito: "A" | "B" | "C" | "D" | "E";
};

/** Teto por requisição — controla custo/latência da geração. */
export const MAX_GERACAO = 20;
const MAX_EXEMPLOS = 6;

/**
 * Nome base do estilo: de uma questão importada tira o sufixo "— Q12";
 * de uma já gerada, reaproveita o modelo original ("no estilo de X").
 */
function baseDeEstilo(fonte: string | null): string {
  const f = (fonte ?? "").trim();
  if (!f) return "";
  const jaGerada = f.match(/no estilo d[eo]\s+(.+)$/i);
  if (jaGerada) return jaGerada[1].trim();
  return f.replace(/\s*—\s*Q\d+\s*$/i, "").trim();
}

export function geracaoDisponivel(): boolean {
  return iaDisponivel();
}

const PROMPT = (materia: string, qtd: number, exemplos: QuestaoExemplo[]) => {
  const blocos = exemplos.map(
    (e, i) =>
      `Exemplar ${i + 1}:\nENUNCIADO: ${e.enunciado.slice(0, 500)}\n` +
      `A) ${String(e.alt_a).slice(0, 200)}\n` +
      `B) ${String(e.alt_b).slice(0, 200)}\n` +
      (e.alt_c ? `C) ${e.alt_c.slice(0, 200)}\n` : "") +
      (e.alt_d ? `D) ${e.alt_d.slice(0, 200)}\n` : "") +
      (e.alt_e ? `E) ${e.alt_e.slice(0, 200)}\n` : "") +
      `GABARITO: ${e.gabarito}`
  );

  return `Você é um elaborador de questões de concurso público brasileiro.
Analise os exemplares abaixo (questões reais da matéria "${materia}") e gere ${qtd} questão(ões) NOVAS seguindo o MESMO padrão de enunciado:
- mesmo estilo de redação, tamanho de enunciado e nível de dificuldade;
- mesma lógica/conteúdo cobrado (temas, tipo de raciocínio, formato);
- mesmo número de alternativas dos exemplares (mínimo 4, máximo 5);
- exatamente UMA alternativa correta, coerente com o gabarito.

Responda SOMENTE com JSON neste formato:
{"questoes":[{"enunciado":"...","alternativas":{"A":"...","B":"...","C":"...","D":"...","E":"..."},"gabarito":"C"}]}

EXEMPLARES:
${blocos.join("\n\n")}`;
};

type RespostaIA = { questoes?: unknown };

/** Valida e normaliza o que a IA devolveu. Itens inválidos são descartados. */
function validar(dados: unknown): QuestaoGerada[] {
  if (!dados || typeof dados !== "object") return [];
  const lista = (dados as RespostaIA).questoes;
  if (!Array.isArray(lista)) return [];

  const saida: QuestaoGerada[] = [];
  for (const item of lista) {
    if (!item || typeof item !== "object") continue;
    const q = item as {
      enunciado?: unknown;
      alternativas?: unknown;
      gabarito?: unknown;
    };

    const enunciado = String(q.enunciado ?? "").trim();
    if (enunciado.length < 40) continue;

    const alts: Partial<Record<"A" | "B" | "C" | "D" | "E", string>> = {};
    if (q.alternativas && typeof q.alternativas === "object") {
      for (const letra of ["A", "B", "C", "D", "E"] as const) {
        const texto = String((q.alternativas as Record<string, unknown>)[letra] ?? "").trim();
        if (texto) alts[letra] = texto;
      }
    }
    if (!alts.A || !alts.B) continue;

    // Alternativas repetidas = questão inválida.
    const textos = Object.values(alts).map((t) => t.toLowerCase());
    if (new Set(textos).size !== textos.length) continue;

    const gabarito = String(q.gabarito ?? "").trim().toUpperCase();
    if (!["A", "B", "C", "D", "E"].includes(gabarito)) continue;
    if (!alts[gabarito as keyof typeof alts]) continue;

    saida.push({ enunciado, alternativas: alts, gabarito: gabarito as QuestaoGerada["gabarito"] });
  }
  return saida;
}

/**
 * Gera questões no estilo das exemplares informadas.
 * Retorna `{ ok: false }` quando a geração não está disponível ou falhou —
 * o chamador decide o que fazer (a UI nunca é bloqueada por isso).
 */
export async function gerarQuestoesNoEstilo(opts: {
  materia: string;
  qtd: number;
  exemplos: QuestaoExemplo[];
}): Promise<{ ok: true; questoes: QuestaoGerada[] } | { ok: false; motivo: string }> {
  const qtd = Math.max(1, Math.min(MAX_GERACAO, Math.round(opts.qtd)));
  if (opts.exemplos.length === 0) return { ok: false, motivo: "sem_exemplares" };
  if (!iaDisponivel()) return { ok: false, motivo: "indisponivel" };

  const resultado = await gerarJson<{ questoes?: unknown }>(
    PROMPT(opts.materia, qtd, opts.exemplos.slice(0, MAX_EXEMPLOS)),
    {
      system:
        "Você responde somente com JSON válido, sem comentários, sem markdown.",
      timeoutMs: 60_000,
    }
  );
  if (!resultado.ok) return { ok: false, motivo: resultado.motivo };

  const questoes = validar(resultado.data).slice(0, qtd);
  if (questoes.length === 0) return { ok: false, motivo: "resposta_invalida" };
  return { ok: true, questoes };
}

/**
 * Busca exemplares do banco do usuário, gera questões novas no estilo
 * delas e já insere no banco. Retorna quantas foram criadas (0 = nada).
 */
export async function gerarEInserirQuestoes(opts: {
  userId: string;
  materia: string;
  qtd: number;
  concursoId?: string | null;
}): Promise<number> {
  const exemplos = await query<QuestaoExemplo>`
    SELECT enunciado, alt_a, alt_b, alt_c, alt_d, alt_e, gabarito, fonte
    FROM questoes
    WHERE user_id = ${opts.userId} AND materia = ${opts.materia}
    ORDER BY random()
    LIMIT ${MAX_EXEMPLOS}`;

  const geradas = await gerarQuestoesNoEstilo({
    materia: opts.materia,
    qtd: opts.qtd,
    exemplos,
  });
  if (!geradas.ok) {
    if (geradas.motivo !== "indisponivel") {
      console.warn("[gerar-questoes]", opts.materia, geradas.motivo);
    }
    return 0;
  }

  // Fonte rastreia o estilo: "IA — no estilo de TRANS PETRO 2026".
  // Se o exemplar já era gerado, reaproveita a fonte original dele.
  const base = baseDeEstilo(exemplos[0]?.fonte ?? null);
  const fonte = base ? `IA — no estilo de ${base}` : "IA — no estilo do seu banco";

  let inseridas = 0;
  for (const q of geradas.questoes) {
    const linha = await query<{ id: string }>`
      INSERT INTO questoes
        (user_id, concurso_id, materia, enunciado, alt_a, alt_b, alt_c, alt_d, alt_e, gabarito, fonte)
      VALUES (
        ${opts.userId},
        ${opts.concursoId ?? null}::uuid,
        ${opts.materia},
        ${q.enunciado},
        ${q.alternativas.A ?? ""},
        ${q.alternativas.B ?? ""},
        ${q.alternativas.C ?? null},
        ${q.alternativas.D ?? null},
        ${q.alternativas.E ?? null},
        ${q.gabarito},
        ${fonte}
      )
      RETURNING id`;
    if (linha) inseridas++;
  }
  return inseridas;
}
