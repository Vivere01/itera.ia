/**
 * Parser de provas antigas + classificação automática por matéria.
 * Puro (sem Next/DB) para ser testável fora do runtime — ver
 * `scripts/testa-parse.mts`.
 */

export type QuestaoLida = {
  numero: string;
  enunciado: string;
  alternativas: Partial<Record<"A" | "B" | "C" | "D" | "E", string>>;
  gabarito: string | null;
};

/** Heurística de classificação automática por matéria. */
const REGRAS_MATERIA: Array<{ materia: string; padroes: RegExp[] }> = [
  { materia: "Direito Constitucional", padroes: [/constitui[çc][ãa]o federal|\bCF\/88\b|art\. 5[ºo] da CF|direitos fundamentais|controle de constitucionalidade|entes federativos|rep[úu]blica federativa|federac[ãa]o/i] },
  { materia: "Direito Administrativo", padroes: [/lei\s*8\.?112|licita[çc][ãa]o|decreto|ato administrativo|poderes da administra[çc][ãa]o|servidor p[úu]blico|improbidade/i] },
  { materia: "Direito Penal", padroes: [/c[óo]digo penal|\bCP\/40\b|crime[s]?|dolo|culpa|pena|processo penal|c[óo]digo de processo penal/i] },
  { materia: "Direito Civil", padroes: [/c[óo]digo civil|\bCC\/02\b|contrato[s]?|obriga[çc][õo]es|propriedade|responsabilidade civil|fam[íi]lia/i] },
  { materia: "Direito do Trabalho", padroes: [/\bCLT\b|jornada|sal[áa]rio|fgts|diss[íi]dio|trabalhista/i] },
  { materia: "Língua Portuguesa", padroes: [/crase|concord[âa]ncia|regência|pontua[çc][ãa]o|pleonasmo|sujeito|verbo|sintaxe|ortografia|acordo ortogr[áa]fico|gram[áa]tica/i] },
  { materia: "Raciocínio Lógico", padroes: [/racioc[íi]nio l[óo]gico|proposi[çc][õo]es|silogismo|conjunto|probabilidade|sequ[êe]ncia|nega[çc][ãa]o l[óo]gica|\bl[óo]gic[ao]\b|an[áa]lise de dados/i] },
  { materia: "Informática", padroes: [/\bwindows\b|excel|word|planilha|hardware|software|internet|seguran[çc]a digital|redes?|phishing|e-?mail|ctrl\s*\+/i] },
  { materia: "Matemática", padroes: [/porcentagem|juros|[áa]rea|per[íi]metro|estat[íi]stica|m[ée]dia|regra de tr[êe]s|aritm[ée]tica/i] },
  { materia: "Administração", padroes: [/\b(?:gest[ãa]o|administra[çc][ãa]o p[úu]blica|planejamento|or[çc]amento|processos?)\b|swot|pmbok/i] },
  { materia: "Atualidades", padroes: [/\b(?:economia|pol[íi]tica|internacional|meio ambiente|sa[úu]de p[úu]blica|educa[çc][ãa]o)\b/i] },
  { materia: "Ética", padroes: [/[ée]tica no servi[çc]o p[úu]blico|imparcialidade|corrup[çc][ãa]o|transpar[êe]ncia|conflito de inter[êe]s/i] },
];

/**
 * Classifica uma questão por matéria a partir do texto completo
 * (enunciado + alternativas + fonte). Retorna "Geral" sem evidência.
 */
export function classificarMateria(texto: string): string {
  let melhor = "Geral";
  let melhorPontos = 0;
  for (const regra of REGRAS_MATERIA) {
    let pontos = 0;
    for (const padrao of regra.padroes) {
      pontos += texto.match(new RegExp(padrao.source, "gi"))?.length ?? 0;
    }
    if (pontos > melhorPontos) {
      melhorPontos = pontos;
      melhor = regra.materia;
    }
  }
  return melhorPontos >= 1 ? melhor : "Geral";
}

/**
 * Lê as alternativas de uma linha nos formatos:
 *   "A) texto" (uma por linha) · "A) x B) y C) z" (várias por linha)
 * Marcadores são só MAIÚSCULOS (evita falso positivo com " e)" no meio
 * do enunciado) e o texto entre marcadores pode conter qualquer letra.
 */
function lerAlternativas(linha: string): Array<{ letra: string; texto: string }> {
  const marca = /(?:^|\s)([A-E])\s*[).\-–]\s*/g;
  const hits = [...linha.matchAll(marca)];
  if (hits.length === 0) return [];

  // Linha só vira alternativas se começar com o marcador ou tiver 2+
  // marcadores ("... opção E) correta" no meio do enunciado é prosa).
  const comecaComMarcador = hits[0].index === 0;
  if (hits.length < 2 && !comecaComMarcador) return [];

  const saida: Array<{ letra: string; texto: string }> = [];
  for (let i = 0; i < hits.length; i++) {
    const inicioTexto = (hits[i].index ?? 0) + hits[i][0].length;
    const fimTexto = i + 1 < hits.length ? hits[i + 1].index! : linha.length;
    const valor = linha.slice(inicioTexto, fimTexto).trim();
    if (valor) saida.push({ letra: hits[i][1], texto: valor });
  }
  return saida;
}

/** Divide o texto em questões reconhecendo vários formatos de banca. */
export function parseProva(texto: string): QuestaoLida[] {
  const linhas = texto.replace(/\r\n/g, "\n").split("\n");
  const questoes: QuestaoLida[] = [];
  let atual: QuestaoLida | null = null;

  // Gabarito em bloco no final: "GABARITO: 1-A 2-C" / "1) A 2) B"
  const mapaGabarito = new Map<string, string>();
  const blocoGabarito = texto.match(
    /(?:^|\n)\s*GABARITO\s*:?([\s\S]{0,2000}?)(?=\n\s*\n|$)/i
  );
  if (blocoGabarito) {
    const pares = blocoGabarito[1].matchAll(/(\d{1,3})\s*[-–.)]?\s*([A-E])\b/gi);
    for (const p of pares) mapaGabarito.set(p[1], p[2].toUpperCase());
  }

  const iniciaQuestao = (l: string): string | null => {
    const m =
      l.match(/^\s*(?:QUEST[ÃA]O|Q)\s*(\d{1,3})\s*[).\-–:]?/i) ||
      l.match(/^\s*(\d{1,3})\s*[).\-–]\s+\S/);
    return m ? m[1] : null;
  };

  for (const linha of linhas) {
    const num = iniciaQuestao(linha);
    if (num) {
      atual = { numero: num, enunciado: "", alternativas: {}, gabarito: null };
      questoes.push(atual);
      const resto = linha.replace(/^\s*(?:QUEST[ÃA]O|Q)?\s*\d{1,3}\s*[).\-–:]?\s*/i, "");
      if (resto.trim()) atual.enunciado = resto.trim();
      continue;
    }

    if (!atual) continue;

    // Gabarito solto: "Gabarito: C" / "Resposta: C" (antes das alternativas)
    const g = linha.match(/^\s*(?:gabarito|resposta)\s*[:\-–]?\s*([A-E])\b/i);
    if (g) {
      atual.gabarito = g[1].toUpperCase();
      continue;
    }

    // Alternativas "A) texto"
    const alts = lerAlternativas(linha);
    if (alts.length > 0) {
      for (const a of alts) {
        const letra = a.letra.toUpperCase() as "A" | "B" | "C" | "D" | "E";
        if (!atual.alternativas[letra]) atual.alternativas[letra] = a.texto;
      }
      continue;
    }

    // Texto corrido do enunciado
    if (linha.trim()) {
      atual.enunciado = atual.enunciado
        ? `${atual.enunciado} ${linha.trim()}`
        : linha.trim();
    }
  }

  // Aplica gabarito em bloco + valida
  return questoes
    .map((q) => ({
      ...q,
      gabarito: q.gabarito ?? mapaGabarito.get(q.numero) ?? null,
      enunciado: q.enunciado.trim(),
    }))
    .filter(
      (q) =>
        q.enunciado.length >= 10 &&
        !!q.alternativas.A &&
        !!q.alternativas.B &&
        !!q.gabarito
    );
}
