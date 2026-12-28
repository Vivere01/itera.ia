/**
 * Última estratégia do importador de provas: quando as regras determinísticas
 * (`parseProva`) não reconhecem o formato da banca, mandamos o texto em
 * lotes para a IA montar as questões em JSON estruturado. Cada item volta
 * validado (enunciado + alternativas A/B obrigatórios, gabarito A–E ou
 * nulo) — item inválido é descartado, nunca inventado.
 *
 * Só é chamado pelo upload quando o rendimento das regras é baixo, então
 * o custo fica restrito a formatos realmente novos.
 */
import { gerarJson, iaDisponivel } from "./ia";
import type { QuestaoLida } from "./prova";

type ItemIa = {
  numero?: string | number;
  materia?: string | null;
  enunciado?: string;
  alternativas?: Record<string, unknown>;
  gabarito?: string | null;
  formato?: string;
};

const SISTEMA = `Você extrai questões de provas objetivas de concursos para um banco de questões.
Responda APENAS com JSON válido no formato:
{"questoes":[{"numero":"1","materia":"nome da matéria ou null","enunciado":"texto fiel da questão","alternativas":{"A":"...","B":"...","C":"...","D":"..."},"gabarito":"A ou null","formato":"multipla ou certo_errado"}]}
Regras:
- Transcreva enunciado e alternativas FIELMENTE, sem resolver nem comentar.
- Se a questão depende de um texto-base, tabela ou citação anterior, inclua esse conteúdo no início do enunciado.
- Inclua SOMENTE questões completas no trecho (com enunciado e alternativas); ignore instruções, cabeçalhos, rodapés e a proposta de redação.
- gabarito: só preencha se a letra estiver escrita no próprio trecho; caso contrário null. Nunca chute.
- formato "certo_errado" apenas para itens julgados Certo/Errado: nesse caso alternativas {"A":"Certo","B":"Errado"} e gabarito "A" (certo) ou "B" (errado) conforme a chave do texto.
- Se houver alternativas A–E, inclua todas as letras presentes.`;

function fatiar(texto: string, maxChars = 9000): string[] {
  const linhas = texto.replace(/\r\n/g, "\n").split("\n");
  const fatias: string[] = [];
  let atual: string[] = [];
  let tamanho = 0;
  for (const l of linhas) {
    if (tamanho + l.length > maxChars && atual.length > 0) {
      fatias.push(atual.join("\n"));
      // Sobreposição pequena: a última linha pode ser o começo da próxima questão.
      atual = atual.slice(-2);
      tamanho = atual.join("\n").length;
    }
    atual.push(l);
    tamanho += l.length + 1;
  }
  if (atual.join("").trim()) fatias.push(atual.join("\n"));
  return fatias;
}

function chaveUnica(enunciado: string): string {
  return enunciado.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 240);
}

export function validarItemIa(item: ItemIa, indice: number): QuestaoLida | null {
  const enunciado = String(item.enunciado ?? "").trim();
  if (enunciado.length < 20) return null;
  const formato = String(item.formato ?? "").trim().toLowerCase() === "certo_errado" ? "certo_errado" : "multipla";
  const altsCru = item.alternativas ?? {};
  // Aceita objeto {A..E} ou lista ordenada [A,B,C,D] (desvio comum do modelo).
  const alts: Record<string, unknown> = Array.isArray(altsCru)
    ? Object.fromEntries((altsCru as unknown[]).map((t, i) => [["A", "B", "C", "D", "E"][i] ?? String(i), t]))
    : (altsCru as Record<string, unknown>);
  const textoAlt = (letra: string) => String(alts[letra] ?? alts[letra.toLowerCase()] ?? "").trim();

  let alternativas: QuestaoLida["alternativas"];
  let gabarito: string | null = null;
  let gabCru = String(item.gabarito ?? "").trim().toUpperCase();
  if (/^[1-5]$/.test(gabCru)) gabCru = ["A", "B", "C", "D", "E"][Number(gabCru) - 1];

  if (formato === "certo_errado") {
    alternativas = { A: "Certo", B: "Errado" };
    if (["A", "C", "CERTO", "V"].includes(gabCru)) gabarito = "A";
    else if (["B", "E", "ERRADO", "F"].includes(gabCru)) gabarito = "B";
  } else {
    alternativas = {};
    for (const letra of ["A", "B", "C", "D", "E"] as const) {
      const t = textoAlt(letra);
      if (t) alternativas[letra] = t;
    }
    if (!alternativas.A || !alternativas.B) return null;
    gabarito = /^[A-E]$/.test(gabCru) ? gabCru : null;
  }

  return {
    numero: String(item.numero ?? indice + 1),
    enunciado,
    alternativas,
    gabarito,
    formato,
    materia: item.materia ? String(item.materia).trim() || null : null,
  };
}

export async function extrairQuestoesViaIA(texto: string, userId: string): Promise<QuestaoLida[]> {
  if (!iaDisponivel()) return [];
  const fatias = fatiar(texto);
  const resultados: QuestaoLida[][] = new Array(fatias.length);

  // Concorrência baixa (3 lotes por vez) para não estourar rate limit.
  let cursor = 0;
  async function worker() {
    while (cursor < fatias.length) {
      const i = cursor++;
      const prompt = `Extraia todas as questões objetivas completas deste trecho de prova:\n\n${fatias[i]}`;
      const r = await gerarJson<{ questoes?: ItemIa[] }>(prompt, {
        system: SISTEMA,
        timeoutMs: 60_000,
        maxOutputTokens: 8192,
        uso: { endpoint: "importacao", userId },
      });
      if (!r.ok) {
        console.warn("[importar-ia] lote", i, "falhou:", r.motivo);
        resultados[i] = [];
        continue;
      }
      const itens = Array.isArray(r.data.questoes) ? r.data.questoes : [];
      resultados[i] = itens
        .map((item, j) => validarItemIa(item, j))
        .filter((q): q is QuestaoLida => q !== null);
    }
  }
  await Promise.all([worker(), worker(), worker()]);

  const vistos = new Set<string>();
  const todas: QuestaoLida[] = [];
  for (const lista of resultados) {
    for (const q of lista) {
      const chave = chaveUnica(q.enunciado);
      if (vistos.has(chave)) continue;
      vistos.add(chave);
      todas.push(q);
    }
  }
  return todas;
}
