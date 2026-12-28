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
  /** Formato da banca: múltipla escolha A-E/A-D ou certo/errado C/E. */
  formato: "multipla" | "certo_errado";
  /** Matéria da seção/cabeçalho da prova onde a questão está (se houver). */
  materia: string | null;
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
 *   "A) texto"  ·  "A) x B) y C) z"  ·  "(A) texto"   ← banca em PDF
 *
 * Marcadores são só MAIÚSCULOS (evita falso positivo com " e)" no meio
 * do enunciado) e o texto entre marcadores pode conter qualquer letra.
 */
function lerAlternativas(linha: string): Array<{ letra: string; texto: string }> {
  // Estilo "(A) texto" — muito comum em prova digitalizada. Exige que a
  // linha COMECE com o marcador, ou que o marcador venha depois de só
  // dígitos ("81 (B) 2" = denominador de A + numerador de B, fração
  // quebrada pelo extrator do PDF). Enunciado que cita "(A)" e "(B)" no
  // meio da frase continua sendo prosa.
  const comParenteses = /^\s*\(\s*[A-Ea-e]\s*\)/.test(linha);
  const comLetra = /^\s*[A-Ea-e]\s*[).\-–:]/.test(linha); // "A) texto", "a) texto", "A: texto"
  const comAlternativaPorExtenso = /^\s*Alternativa\s+[A-Ea-e]\s*[:).\-–]/i.test(linha);
  const usaParenteses =
    comParenteses || (!comLetra && !comAlternativaPorExtenso && /\(\s*[A-Ea-e]\s*\)/.test(linha));
  const marca = usaParenteses
    ? /\(\s*([A-Ea-e])\s*\)\s*/gi
    : /(?:^|\s|Alternativa\s+)([A-Ea-e])\s*[).\-–:]\s*/gi;

  const hits = [...linha.matchAll(marca)];
  if (hits.length === 0) return [];

  if (usaParenteses) {
    // "(A)" no início vale sozinho; no meio da linha só depois de dígitos.
    const prefixo = linha.slice(0, hits[0].index ?? 0);
    if (!comParenteses && !/^[\d\s.,;/]*$/.test(prefixo)) return [];
  } else if (hits.length < 2 && hits[0].index !== 0 && !comAlternativaPorExtenso) {
    // Estilo "A) texto": 1 marcador só vale se abrir a linha
    // ("... opção E) correta" no meio do enunciado é prosa).
    return [];
  }

  const saida: Array<{ letra: string; texto: string }> = [];
  for (let i = 0; i < hits.length; i++) {
    const inicioTexto = (hits[i].index ?? 0) + hits[i][0].length;
    const fimTexto = i + 1 < hits.length ? hits[i + 1].index! : linha.length;
    const valor = linha.slice(inicioTexto, fimTexto).trim();
    if (valor) saida.push({ letra: hits[i][1], texto: valor });
  }
  return saida;
}

/** Cabeçalho/rodapé de página impresso ("3TRANSPETRO", "19TRANSPETRO"). */
function ehCabecalho(l: string): boolean {
  return (
    /^\s*\d{1,3}[A-ZÁÉÍÓÚÃÕÇ]{4,}\s*$/u.test(l) ||
    /^\s*(?:RASCUNHO|TRANSPETRO|CESGRANRIO)\s*$/i.test(l)
  );
}

/**
 * Linha de página: rodapé colado ("3TRANSPETRO"), palavra de rodapé
 * ("RASCUNHO") ou cabeçalho de prova ("19 PROFISSIONAL TRANSPETRO").
 * Número isolado NÃO entra aqui: número de questão é número solto.
 */
function ehLinhaDePagina(t: string): boolean {
  return (
    ehCabecalho(t) ||
    /^\s*PROFISSIONAL\s+TRANSPETRO\b/i.test(t) ||
    /^\s*\d{1,3}\s+PROFISSIONAL\s+TRANSPETRO\b/i.test(t) ||
    // Rodapé/marca repetida de sites de prova em PDF.
    /www\.pciconcursos\.com\.br/i.test(t) ||
    /^\s*\d{0,3}\s*CONCURSO PÚBLICO\b/i.test(t) ||
    /(?:ENEM\s*20\d\d){3,}/i.test(t) || // marca d'água repetida do PDF do INEP
    /^\*\d{4,}[A-Z]{1,3}\d+\*/.test(t) || // código do caderno (*010175AZ2*)
    (t.includes("•") && /\bDIA\b/.test(t) && /\bCADERNO\b/.test(t) && t.length < 140) ||
    /^pcimarkpci\b/i.test(t) ||
    /^\|\|\d+DPFAGENTE\d+_\d+_\d+N\d+\|\|/i.test(t) ||
    /CESPE\s*[|–—-]\s*CEBRASPE/i.test(t)
  );
}

/** Linha de instrução do candidato ("01 - O candidato..."). */
function ehInstrucao(l: string): boolean {
  return /^\s*\d{1,2}\s*[-–.]\s+\S/.test(l);
}

/** Instrução genérica de banca que não deve virar questão nem conteúdo. */
function ehInstrucaoGeral(l: string): boolean {
  const t = l.trim();
  return (
    /^(?:PROVA OBJETIVA|PROVA DISCURSIVA)\s*$/i.test(t) ||
    /^(?:De acordo com o comando|Nos itens que avaliam|Para as devidas marcações|Em seguida, transcreva|Qualquer fragmento de texto|Na folha de texto definitivo|Ao domínio do conteúdo)/i.test(t) ||
    /^Nesta prova, faça o que se pede/i.test(t)
  );
}

function ehComandoJulgamento(l: string): boolean {
  return /^(?:Julgue|Julgando|Considerando|Com referência|Com relação|A respeito|No que se refere|No que tange|Em relação|Sobre|Tendo em vista|Tendo o fragmento|Nas linhas|No texto|Depreende-se|Depreende|Infere-se|Verifique|Verifica-se|Considere|Considerando|Analise|Assinale|Marque)\b/i.test(l.trim());
}

const ALTERNATIVAS_QUIZ = ["A", "B", "C", "D", "E"] as const;

function normalizarMarcadorResposta(valor: string): string | null {
  const v = valor.trim().toUpperCase();
  if (["C", "CERTO", "V", "VERDADEIRO"].includes(v)) return "A";
  if (["E", "ERRADO", "F", "FALSO"].includes(v)) return "B";
  if (/^[A-E]$/.test(v)) return v;
  return null;
}

function ehInicioItemCertoErrado(l: string): boolean {
  return /^\s*\d{1,3}\s+(?=[A-ZÀ-Úa-zà-ú0-9("“])/.test(l) && !ehInstrucao(l);
}

/**
 * Cabeçalho de seção da prova ("LÍNGUA PORTUGUESA", "MATEMÁTICA",
 * "CONHECIMENTOS ESPECÍFICOS (Fase 1)") — em caixa alta, linha curta.
 * Devolve a matéria da seção, null para resetar ("CONHECIMENTOS GERAIS"
 * sozinho não define matéria) ou undefined se não for cabeçalho.
 * É a fonte mais confiável de matéria: a banca declara, não chutamos.
 */
const DISCIPLINAS_SECAO: Array<[RegExp, string]> = [
  [/^CONHECIMENTOS ESPECÍFICOS\b/, "Conhecimentos Específicos"],
  [/^LÍNGUA PORTUGUESA\b/, "Língua Portuguesa"],
  [/^LÍNGUA ESTRANGEIRA\b/, "Língua Estrangeira"],
  [/^MATEMÁTICA\b/, "Matemática"],
  [/^LINGUAGENS,?\s+CÓDIGOS\b/, "Linguagens e Códigos"],
  [/^CIÊNCIAS HUMANAS\b/, "Ciências Humanas"],
  [/^CIÊNCIAS DA NATUREZA\b/, "Ciências da Natureza"],
  [/^RACIOCÍNIO LÓGICO\b/, "Raciocínio Lógico"],
  [/^INFORMÁTICA\b/, "Informática"],
  [/^BIOLOGIA\b/, "Biologia"],
  [/^FÍSICA\b/, "Física"],
  [/^QUÍMICA\b/, "Química"],
  [/^GEOGRAFIA\b/, "Geografia"],
  [/^HISTÓRIA\b/, "História"],
  [/^SOCIOLOGIA\b/, "Sociologia"],
  [/^FILOSOFIA\b/, "Filosofia"],
];

function materiaDoCabecalhoSecao(linha: string): string | null | undefined {
  const t = linha.trim();
  if (!t || t.length > 80) return undefined;
  // Caixa alta no título — ignorando parênteses tipo "(Fase 1)".
  const titulo = t.replace(/\([^)]*\)/g, "").trim();
  if (titulo !== titulo.toUpperCase()) return undefined;
  if (/^CONHECIMENTOS ESPECÍFICOS\b/.test(t)) return "Conhecimentos Específicos";
  if (/^CONHECIMENTOS GERAIS\b/.test(t)) return null;
  for (const [padrao, materia] of DISCIPLINAS_SECAO) {
    if (padrao.test(titulo)) return materia;
  }
  return undefined;
}

const RE_SOLO_NUMERO = /^\s*\d{1,3}\s*[.)]?\s*$/;

/**
 * Separa cabeçalho de página colado na seção (formato UERJ/PCI):
 * "MATEMÁTICA13CONCURSO PÚBLICO ... / 2025" → ["MATEMÁTICA"];
 * "... / 20254LÍNGUA PORTUGUESA" → ["LÍNGUA PORTUGUESA"];
 * linha só de cabeçalho → []. Qualquer outra linha → null (manter).
 */
function separarCabecalhoColado(linha: string): string[] | null {
  const t = linha.trim();
  if (!t) return null;
  let m = t.match(/^([A-ZÀ-Ú]{3,}(?:\s+[A-ZÀ-Ú]{3,}){0,3}?)\d{1,2}\s*CONCURSO PÚBLICO\b/i);
  if (m) {
    const titulo = m[1].trim().toUpperCase();
    if (DISCIPLINAS_SECAO.some(([p]) => p.test(titulo)) || /^LÍNGUA ESTRANGEIRA\b/.test(titulo)) {
      return [titulo];
    }
  }
  m = t.match(
    /\/\s*20\d\d\d?\s*(LÍNGUA(?:\s+PORTUGUESA|\s+ESTRANGEIRA(?:\s+(?:ESPANHOL|INGLÊS))?)?|MATEMÁTICA|BIOLOGIA|FÍSICA|QUÍMICA|GEOGRAFIA|HISTÓRIA|SOCIOLOGIA|FILOSOFIA|RACIOCÍNIO LÓGICO|INFORMÁTICA)\s*$/i
  );
  if (m && /CONCURSO PÚBLICO/i.test(t)) return [m[1].toUpperCase()];
  if (/^\s*\d{0,3}\s*CONCURSO PÚBLICO\b/i.test(t) && t.length <= 90 && !/[.!?;:]\s+[a-zà-ú]{3,}/i.test(t)) {
    return [];
  }
  return null;
}

/**
 * Normaliza o texto antes do parse:
 * - "QUESTÃO\n02" (número em linha separada, comum em PDF de banca) vira "QUESTÃO 02";
 * - cabeçalhos colados com a seção são separados/descartados;
 * - réguas de números de linha do texto-base (5, 10, 15...) são removidas.
 */
function normalizarTextoProva(texto: string): string[] {
  const colado = texto
    .replace(/\r\n/g, "\n")
    .replace(/\bQUEST[ÃA]O[ \t]*\n[ \t]*(\d{1,3})\b/gi, "QUESTÃO $1");
  const todas = colado.split("\n");
  const saida: string[] = [];
  const ehSoloNaoVazia = (l: string | undefined) => !!l && RE_SOLO_NUMERO.test(l);
  for (let i = 0; i < todas.length; i++) {
    const linha = todas[i];
    const cab = separarCabecalhoColado(linha);
    if (cab) {
      saida.push(...cab);
      continue;
    }
    if (RE_SOLO_NUMERO.test(linha)) {
      let prev: string | undefined;
      let next: string | undefined;
      for (let j = i - 1; j >= 0 && prev === undefined; j--) if (todas[j].trim()) prev = todas[j];
      for (let j = i + 1; j < todas.length && next === undefined; j++) if (todas[j].trim()) next = todas[j];
      if (ehSoloNaoVazia(prev) || ehSoloNaoVazia(next)) continue; // régua 5,10,15...
    }
    saida.push(linha);
  }
  return saida;
}

/** Próxima linha com texto real (pula linhas em branco e cabeçalhos). */
function proximaProsa(linhas: string[], inicio: number): string | null {
  for (let i = inicio + 1; i < linhas.length; i++) {
    const t = linhas[i].trim();
    if (!t) continue;
    // Número solto: pula e continua procurando (número de página).
    if (/^\s*\d{1,3}\s*[.)]?\s*$/.test(t)) continue;
    if (ehLinhaDePagina(t) || ehInstrucao(t)) continue;
    return t;
  }
  return null;
}

/**
 * Olha à frente de uma linha numérica solta: se em até ~60 linhas houver
 * marcadores de alternativa antes de outra numeração ou do gabarito,
 * aquilo é um número de questão de verdade — não número de página.
 */
function temAlternativasNaFrente(linhas: string[], i: number): boolean {
  let marcas = 0;
  for (let j = i + 1; j < Math.min(linhas.length, i + 60); j++) {
    const l = linhas[j];
    if (/^\s*(?:QUEST[ÃA]O|Q)\s*\d/i.test(l)) break;
    if (/^\s*\d{1,3}\s*[.)]?\s*$/.test(l)) break; // outra numeração solta
    if (/^\s*(?:GABARITO|RESPOSTAS?\s+OFICIAL)\b/i.test(l)) break;
    marcas += lerAlternativas(l).length;
    if (marcas >= 2) return true;
  }
  return false;
}

/**
 * Junta linhas quebradas do PDF. Palavra hifenizada por fim de linha
 * ("confiabi-" + "lidade") volta a ser uma só palavra; compostos já
 * hifenizados ("estado-de-" + "direito") mantêm o hífen.
 */
function juntarLinha(a: string, b: string): string {
  const fim = a.trimEnd();
  const inicio = b.trim();
  if (/[a-zà-ú]-$/.test(fim)) {
    const ultimaPalavra = fim.split(/\s+/).pop() ?? "";
    const hifens = (ultimaPalavra.match(/-/g) ?? []).length;
    if (hifens === 1) return fim.slice(0, -1) + inicio; // sílaba: "confiabi-lidade"
  }
  return `${fim} ${inicio}`;
}

/** Divide o texto em questões reconhecendo vários formatos de banca. */
function parseProvaRegras(texto: string): QuestaoLida[] {
  const linhas = normalizarTextoProva(texto);
  const questoes: QuestaoLida[] = [];
  let atual: QuestaoLida | null = null;

  // Gabarito em bloco no final: "GABARITO: 1-A 2-C" / "1) A 2) B" /
  // tabela com linhas em branco ("GABARITO\n1 C\n2 A").
  const mapaGabarito = new Map<string, string>();
  const blocoGabarito = texto.match(
    /(?:^|\n)\s*GABARITO\s*:?([\s\S]{0,12000}?)(?=\n\s*(?:QUEST[ÃA]O\b)|$)/i
  );
  const lerGabaritoCru = (cru: string): string | null => normalizarMarcadorResposta(cru);
  if (blocoGabarito) {
    const bloco = blocoGabarito[1];
    const pareceCE =
      /\bCERTO\b|\bERRADO\b|campo designado com o código C/i.test(texto) ||
      /\bC, caso julgue\b/i.test(texto);
    const pares = bloco.matchAll(
      /(\d{1,3})\s*[-–.)]?\s*(CERTO|ERRADO|VERDADEIRO|FALSO|[A-E])\b/gi
    );
    for (const p of pares) {
      const token = p[2].trim().toUpperCase();
      const g = pareceCE
        ? lerGabaritoCru(token)
        : /^[A-E]$/.test(token)
          ? token
          : null;
      if (g) mapaGabarito.set(p[1], g);
    }
  }

  // Linhas de chave fora do bloco: "QUESTÃO 36: C" / "36) C" / "36 C".
  // Precisam ser reconhecidas ANTES de virarem "nova questão".
  const RE_CHAVE =
    /^\s*(?:QUEST[ÃA]O\s*)?(\d{1,3})(?:\s*[:\-–.)]\s*|\s+)(CERTO|ERRADO|VERDADEIRO|FALSO|[A-E])\s*$/i;
  const pareceCEGeral =
    /\bCERTO\b|\bERRADO\b|campo designado com o código C/i.test(texto) ||
    /\bC, caso julgue\b/i.test(texto);
  for (const l of linhas) {
    const m = l.match(RE_CHAVE);
    if (m) {
      const token = m[2].trim().toUpperCase();
      const g = pareceCEGeral
        ? lerGabaritoCru(token)
        : /^[A-E]$/.test(token)
          ? token
          : null;
      if (g) mapaGabarito.set(m[1], g);
    }
  }

  const iniciaQuestao = (l: string): string | null => {
    // Instrução de banca ("01 - O candidato recebeu...") NUNCA é questão.
    if (ehInstrucao(l)) return null;
    const m =
      l.match(/^\s*(?:QUEST[ÃA]O|Q)\s*(\d{1,3})\s*[).\-–:]?/i) ||
      l.match(/^\s*(\d{1,3})\s*[).\-–]\s+\S/);
    return m ? m[1] : null;
  };

  /**
   * Linha "limpa" demais para ser enunciado — número de página isolado
   * ("51"), rodapé colado ("3TRANSPETRO") ou palavra de rodapé
   * ("RASCUNHO"). Se uma linha de página vira "prosa", o número da
   * PRÓXIMA questão é rejeitado por "não é prosa" e some.
   */
  const ehLinhaDePaginaLocal = (t: string) =>
    ehLinhaDePagina(t) ||
    ehInstrucao(t) ||
    /^\s*[A-Ea-e]\s*[).\-–:]\s*\S/.test(t); // "(A) 12 (B) 18 ..." colado

  const ehProsa = (l: string) => {
    const t = l.trim();
    return t.length >= 10 && /\p{L}/u.test(t) && !ehLinhaDePaginaLocal(t);
  };

  /** Letra da última alternativa aberta — linhas seguintes são continuação. */
  let ultimaAlt: "A" | "B" | "C" | "D" | "E" | null = null;
  /**
   * Prosa aguardando destino: ocorre antes da 1ª questão ou depois de uma
   * questão já completa (A–C abertas). Se vier marcador numerado, é
   * continuação da alternativa anterior; se vier "(A)" sem número, é o
   * enunciado de uma questão sem número impresso (1ª de cada seção em
   * provas UERJ/PCI, onde o PDF engole o número da margem).
   */
  let bufferPos: string[] = [];
  const questaoCompleta = (q: QuestaoLida | null) =>
    !!q && q.formato === "multipla" && !!q.alternativas.A && !!q.alternativas.B && !!q.alternativas.C;
  const flushBuffer = () => {
    if (!bufferPos.length) return;
    for (const l of bufferPos) {
      const altAtual = atual && ultimaAlt ? atual.alternativas[ultimaAlt] : undefined;
      if (atual && ultimaAlt && altAtual) {
        atual.alternativas[ultimaAlt] = juntarLinha(altAtual, l);
      } else if (atual) {
        atual.enunciado = atual.enunciado ? juntarLinha(atual.enunciado, l) : l;
      }
    }
    bufferPos = [];
  };
  const enunciadoDoBuffer = (): string => {
    let corte = -1;
    bufferPos.forEach((l, i) => {
      if (
        /^(?:TEXTO\s*\d+|INSTRUÇÕES|INFORMAÇÕES GERAIS)\b/i.test(l) ||
        /Adaptado de\b/i.test(l) ||
        ehLinhaDePagina(l)
      ) {
        corte = i;
      }
    });
    let seg = (corte >= 0 ? bufferPos.slice(corte + 1) : bufferPos.slice()).filter(
      (l) => l.trim() && !ehInstrucao(l) && !ehLinhaDePagina(l) && !/^\s*TEXTO\s*\d+\s*$/i.test(l)
    );
    if (seg.length > 14) seg = seg.slice(-10);
    return seg.reduce((acc, l) => (acc ? juntarLinha(acc, l) : l), "");
  };
  const abrirQuestaoImplicita = (): boolean => {
    const enunciado = enunciadoDoBuffer();
    if (enunciado.length < 10 || !/\p{L}/u.test(enunciado) || ehInstrucaoGeral(enunciado)) return false;
    const ultimo = questoes.length ? Number(questoes[questoes.length - 1].numero) : 0;
    atual = {
      numero: String(ultimo + 1),
      enunciado,
      alternativas: {},
      gabarito: null,
      formato: "multipla",
      materia: secaoAtual,
    };
    questoes.push(atual);
    bufferPos = [];
    ultimaAlt = null;
    quebrouFracao = false;
    return true;
  };
  /**
   * Alternativa "letra solta" estilo ENEM: "A dar oportunidade a pessoas..."
   * (sem parêntese nem pontuação). Só vale com a sequência de letras à
   * frente confirmada — senão o "A" do início de uma frase do enunciado
   * ("A relação entre as citações...") viraria alternativa falsa.
   */
  const ORDEM_ALT = ["A", "B", "C", "D", "E"];
  const lerAlternativaBare = (idx: number, esperada: string): string | null => {
    const m = linhas[idx].match(new RegExp(`^\\s*${esperada}\\s+(\\S[\\s\\S]*)$`));
    if (!m) return null;
    const texto = m[1].trim();
    if (texto.length < 1) return null;
    const proxIdx = ORDEM_ALT.indexOf(esperada) + 1;
    if (proxIdx >= ORDEM_ALT.length) return texto; // E: já estamos nas alternativas
    let prox = proxIdx;
    let achou = 0;
    let linhasAteProx = 0;
    for (let j = idx + 1; j < Math.min(linhas.length, idx + 18); j++) {
      const l = linhas[j];
      if (/^\s*(?:QUEST[ÃA]O|Q)\s*\d/i.test(l)) break;
      const mm = l.match(/^\s*([A-E])\s+\S/);
      if (mm && mm[1] === esperada) return null; // "A" real mais adiante: esta era prosa
      if (mm && mm[1] === ORDEM_ALT[prox]) {
        achou++;
        prox++;
        linhasAteProx = 0;
        if (prox >= ORDEM_ALT.length) break;
        continue;
      }
      if (l.trim()) {
        linhasAteProx++;
        if (achou === 0 && linhasAteProx > 5) break; // próxima letra longe demais
      }
    }
    if (esperada === "A" || esperada === "B") return achou >= 2 ? texto : null;
    if (esperada === "C") return achou >= 1 ? texto : null;
    // D: com A–C já abertas, "D " no início da linha é a alternativa.
    return texto;
  };

  /** Seção atual da prova (cabeçalho) — matéria declarada pela banca. */
  let secaoAtual: string | null = null;
  /** A questão atual tem fração quebrada pelo extrator ("81 (B) 2"). */
  let quebrouFracao = false;
  /** Estamos dentro do bloco "GABARITO ..." no fim da prova. */
  let ignorandoGabarito = false;
  /** Estamos na seção de redação (pular até a próxima questão). */
  let ignorandoRedacao = false;
  /** Banca detectada: Certo/Errado quando houver instrução C/E ou comando de julgamento. */
  let formatoAtual: "multipla" | "certo_errado" = "multipla";
  let contextoAtual = "";
  let contextoAnterior = "";
  let contextoPendente = "";
  let viuComando = false;

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];

    // Cabeçalho/rodapé de página ("5TRANSPETRO", "RASCUNHO",
    // "PROFISSIONAL TRANSPETRO...") — nunca é conteúdo da questão e,
    // como prosa, colava no fim da última alternativa da página.
    if (ehLinhaDePagina(linha)) continue;
    if (ehInstrucaoGeral(linha)) continue;
    // Fim da parte objetiva: a discursiva/rascunho não deve contaminar.
    if (/^\s*PROVA DISCURSIVA\s*$/i.test(linha)) break;
    // Redação no MEIO da prova (ENEM: entre Linguagens e Humanas): pula só
    // a seção e volta a importar na próxima questão — não encerra o parse.
    if (questoes.length > 0 && /^\s*(?:PROPOSTA DE REDAÇÃO|REDAÇÃO)\s*$/i.test(linha)) {
      ignorandoRedacao = true;
      continue;
    }
    if (ignorandoRedacao) {
      if (/^\s*(?:QUEST[ÃA]O|Q)\s*\d/i.test(linha) || /^\s*\d{1,3}\s*[.)\-–]\s+\S/.test(linha)) {
        ignorandoRedacao = false;
      } else {
        // Cabeçalho da próxima área (ex.: "CIÊNCIAS HUMANAS E SUAS
        // TECNOLOGIAS" logo após a redação no ENEM) ainda vale como seção.
        const secaoRedacao = materiaDoCabecalhoSecao(linha);
        if (secaoRedacao !== undefined) secaoAtual = secaoRedacao;
        continue;
      }
    }

    // Cabeçalho de seção ("LÍNGUA PORTUGUESA", "MATEMÁTICA",
    // "CONHECIMENTOS ESPECÍFICOS") entre questões: define a matéria
    // das próximas. Só vale fora de questão em andamento (antes da
    // alternativa A) para não roubar texto do enunciado.
    const secao = materiaDoCabecalhoSecao(linha);
    // Linha SÓ com a disciplina ("MATEMÁTICA", "LÍNGUA ESTRANGEIRA INGLÊS")
    // é cabeçalho de página/seção mesmo caindo no meio do enunciado na
    // ordem de extração do PDF — nunca é texto da questão.
    const secaoPura =
      secao !== undefined &&
      /^(?:LÍNGUA PORTUGUESA|LÍNGUA ESTRANGEIRA(?:\s+(?:ESPANHOL|INGLÊS))?|MATEMÁTICA|BIOLOGIA|FÍSICA|QUÍMICA|GEOGRAFIA|HISTÓRIA|SOCIOLOGIA|FILOSOFIA|RACIOCÍNIO LÓGICO|INFORMÁTICA|CONHECIMENTOS ESPECÍFICOS)\s*$/i.test(
        linha.trim()
      );
    if (secaoPura) {
      if (atual && questaoCompleta(atual)) flushBuffer();
      else if (!atual) bufferPos = [];
      secaoAtual = secao;
      continue;
    }
    if (secao !== undefined && (!atual || atual.alternativas.A)) {
      if (atual) flushBuffer();
      else bufferPos = [];
      secaoAtual = secao;
      continue;
    }

    // Rótulo "TEXTO 1" entre a passagem e as questões: marca o corte do
    // enunciado implícito (a passagem inteira NÃO é o enunciado).
    if (/^\s*TEXTO\s*\d+\s*$/i.test(linha) && (!atual || questaoCompleta(atual))) {
      bufferPos.push(linha.trim());
      continue;
    }

    // Linha de chave ("QUESTÃO 36: C") — o mapa já foi montado acima.
    if (RE_CHAVE.test(linha)) continue;

    // Bloco de gabarito no final ("GABARITO\n36 C\n37 B") — ignorado até
    // a próxima prova começar, para a chave não virar "enunciado".
    // "Gabarito: C" (por questão) NÃO é cabeçalho de bloco.
    if (ignorandoGabarito) {
      if (/^\s*QUEST[ÃA]O\s*\d/i.test(linha)) {
        ignorandoGabarito = false;
        ultimaAlt = null;
      } else {
        continue;
      }
    }
    const ehCabecalhoGabarito =
      /^\s*(?:GABARITO|RESPOSTAS?\s+OFICIAL)\b/i.test(linha) &&
      !/^\s*(?:gabarito|resposta)\s*[:\-–]?\s*(?:CERTO|ERRADO|VERDADEIRO|FALSO|[A-E])\b/i.test(linha);
    if (ehCabecalhoGabarito) {
      ignorandoGabarito = true;
      ultimaAlt = null;
      continue;
    }

    // Formato Certo/Errado (CEBRASPE): instrução explícita C/E ou um
    // comando de julgamento seguido de item numerado sem marcador.
    // A detecção precisa vir antes do parser genérico, que trataria o
    // próprio comando como enunciado da questão anterior.
    const instrucaoCE =
      /campo designado com o código C|julgue o item CERTO|C, caso julgue|marque[^\n]{0,80}\bCERTO\b[^\n]{0,80}\bERRADO\b/i.test(linha);
    if (instrucaoCE) formatoAtual = "certo_errado";

    const ehCE = formatoAtual === "certo_errado";
    if (ehCE && ehComandoJulgamento(linha)) {
      contextoPendente = contextoPendente
        ? juntarLinha(contextoPendente, linha.trim())
        : linha.trim();
      viuComando = true;
      continue;
    }
    if (ehCE && linha.trim() && /^(?:Logo que|Um agente|Cássio|Em um restaurante|As seguintes premissas|Um homem|Uma|Um)\b/.test(linha.trim()) && !ehInicioItemCertoErrado(linha)) {
      // Novo fragmento/hipótese: vira contexto pendente para o próximo item.
      contextoPendente = linha.trim();
      viuComando = false;
      continue;
    }
    if (ehCE && contextoPendente && linha.trim() && !ehInicioItemCertoErrado(linha) && !/^\s*\d{1,3}\s*[.)]?\s*$/.test(linha)) {
      contextoPendente = juntarLinha(contextoPendente, linha.trim());
      continue;
    }

    let num = iniciaQuestao(linha);
    let itemCE: string | null = null;
    if (ehCE && ehInicioItemCertoErrado(linha)) {
      const m = linha.match(/^\s*(\d{1,3})\s+/);
      if (m) {
        const candidato = m[1];
        const esperado = questoes.length
          ? String(Number(questoes[questoes.length - 1].numero) + 1)
          : null;
        const comecaMinuscula = /^\s*\d{1,3}\s+[a-zà-ú]/.test(linha);
        if (
          esperado === null ||
          (candidato === esperado && (!comecaMinuscula || viuComando || contextoPendente))
        ) {
          itemCE = candidato;
        }
      }
    }
    if (itemCE) num = itemCE;

    // Linha numérica na página de índice ("1\n2\n3\n4\n5\n6\n" antes do
    // primeiro enunciado): sem enunciado à frente, é índice/rodapé —
    // abrir questão aqui quebra a sequência de todas as seguintes.
    if (!num && /^\s*\d{1,3}\s*[.)]?\s*$/.test(linha)) {
      const proxima = proximaProsa(linhas, i);
      if (proxima && /^\s*(?:CONHECIMENTOS|L[ÍI]NGUA|MATEM[ÁA]TICA)\b/i.test(proxima)) {
        continue;
      }
    }

    // Número SOZINHO na linha ("36") — banca costuma imprimir só o número
    // antes do enunciado. Número de página também é só um número, então
    // só abrimos questão se a numeração vier em sequência com a prova
    // (ou, em trecho que começa no meio, se houver alternativas à frente).
    if (!num && /^\s*\d{1,3}\s*[.)]?\s*$/.test(linha)) {
      const candidato = linha.trim().replace(/[.)]$/, "");

      // Corrida de números soltos (eixo de gráfico, tabela): a linha
      // seguinte também é só número — o primeiro deles satisfaz a
      // sequência por acaso e abriria uma questão fantasma com o lixo
      // ("18\n16\n14..." do gráfico viraria "questão 18").
      const proximaNua = linhas.slice(i + 1).find((l) => l.trim() !== "");
      const corrida = !!proximaNua && /^\s*\d{1,3}\s*[.)]?\s*$/.test(proximaNua);

      const esperado = questoes.length
        ? String(Number(questoes[questoes.length - 1].numero) + 1)
        : null;
      const proxima = proximaProsa(linhas, i);
      const emSequencia =
        esperado !== null &&
        candidato === esperado &&
        !!proxima &&
        ehProsa(proxima);
      const inicioDeTrecho =
        esperado === null && temAlternativasNaFrente(linhas, i);

      if (!corrida && (emSequencia || inicioDeTrecho)) {
        num = candidato;
      } else if (
        atual &&
        quebrouFracao &&
        ultimaAlt &&
        /^\d+$/.test(atual.alternativas[ultimaAlt] ?? "")
      ) {
        // Linha sozinha depois de fração entrelaçada ("...(E) 4" +
        // "9") — é o denominador da alternativa que acabou de abrir.
        atual.alternativas[ultimaAlt] = `${atual.alternativas[ultimaAlt]}/${candidato}`;
        continue;
      } else if (corrida) {
        // Lixo de eixo/tabela: some sem virar prosa também.
        continue;
      }
    }
    if (num) {
      // Prosa guardada era continuação da questão anterior (ou lixo de
      // abertura, se nenhuma questão foi aberta ainda).
      if (atual) flushBuffer();
      else bufferPos = [];
      const ehCEAtual = formatoAtual === "certo_errado";
      if (ehCEAtual && contextoPendente) {
        contextoAnterior = contextoAtual;
        contextoAtual = contextoPendente;
        contextoPendente = "";
      }
      atual = {
        numero: num,
        enunciado: "",
        alternativas: ehCEAtual ? { A: "Certo", B: "Errado" } : {},
        gabarito: null,
        formato: formatoAtual,
        materia: secaoAtual,
      };
      questoes.push(atual);
      ultimaAlt = null;
      quebrouFracao = false;
      const resto = ehCEAtual
        ? linha.replace(/^\s*\d{1,3}\s+/, "")
        : linha.replace(/^\s*(?:QUEST[ÃA]O|Q)?\s*\d{1,3}\s*[).\-–:]?\s*/i, "");
      const prefixoContexto = ehCEAtual && contextoAtual ? `${contextoAtual}\n\n` : "";
      atual.enunciado = resto.trim() ? `${prefixoContexto}${resto.trim()}` : prefixoContexto.trim();
      continue;
    }

    if (!atual) {
      // Sem questão aberta: prosa vai para o buffer (pode ser enunciado de
      // questão sem número) e "(A) ..." pode abrir a questão implícita.
      let alts0 = lerAlternativas(linha);
      if (alts0.length === 0 && formatoAtual === "multipla") {
        const bare = lerAlternativaBare(i, "A");
        if (bare) alts0 = [{ letra: "A", texto: bare }];
      }
      if (
        alts0.length > 0 &&
        alts0[0].letra === "A" &&
        formatoAtual === "multipla" &&
        abrirQuestaoImplicita()
      ) {
        for (const a of alts0) {
          const letra = a.letra.toUpperCase() as "A" | "B" | "C" | "D" | "E";
          if (!atual!.alternativas[letra]) atual!.alternativas[letra] = a.texto;
          ultimaAlt = letra;
        }
      } else if (linha.trim() && formatoAtual === "multipla") {
        bufferPos.push(linha.trim());
      }
      continue;
    }

    // Gabarito solto: "Gabarito: C" / "Resposta: Certo" (antes das alternativas)
    const g = linha.match(
      /^\s*(?:gabarito|resposta)\s*[:\-–]?\s*(CERTO|ERRADO|VERDADEIRO|FALSO|[A-E])\b/i
    );
    if (g) {
      const token = g[1].trim().toUpperCase();
      const valor =
        atual.formato === "certo_errado"
          ? lerGabaritoCru(token)
          : /^[A-E]$/.test(token)
            ? token
            : null;
      if (valor) atual.gabarito = valor;
      continue;
    }

    // Fração quebrada pelo extrator: "81 (B) 2" — o "81" é o denominador
    // da alternativa anterior (A = 2/81) e "(B) 2" abre a próxima.
    const frac = linha.match(/^(\d+)\s*\(\s*([A-E])\s*\)/);
    if (frac && ultimaAlt && /^\d+$/.test(atual.alternativas[ultimaAlt] ?? "")) {
      atual.alternativas[ultimaAlt] = `${atual.alternativas[ultimaAlt]}/${frac[1]}`;
      quebrouFracao = true;
    }

    // Formato Certo/Errado: uma nova linha numerada fora da sequência
    // esperada costuma ser referência dentro do item ("(R.8)", "18 anos")
    // ou continuação do enunciado — nunca uma alternativa.
    if (atual.formato === "certo_errado") {
      if (linha.trim()) {
        atual.enunciado = atual.enunciado
          ? juntarLinha(atual.enunciado, linha.trim())
          : linha.trim();
      }
      continue;
    }

    // Alternativas "A) texto" / "(A) texto" / letra solta estilo ENEM
    let alts = lerAlternativas(linha);
    if (alts.length === 0 && atual.formato === "multipla") {
      const tentaBare = (esperada: string) => {
        const bare = lerAlternativaBare(i, esperada);
        if (bare) alts = [{ letra: esperada, texto: bare }];
      };
      if (questaoCompleta(atual) && bufferPos.length > 0) {
        // Possível questão sem número: a letra solta "A" abre a implícita
        // (testada em `abreImplicita` logo abaixo).
        tentaBare("A");
      }
      if (alts.length === 0 && ultimaAlt && ultimaAlt !== "E") {
        tentaBare(ORDEM_ALT[ORDEM_ALT.indexOf(ultimaAlt) + 1]);
      } else if (alts.length === 0 && !ultimaAlt) {
        tentaBare("A");
      }
    }
    if (alts.length > 0) {
      // "(A)" após questão completa + prosa guardada = questão sem número.
      const abreImplicita =
        alts[0].letra === "A" &&
        formatoAtual === "multipla" &&
        questaoCompleta(atual) &&
        bufferPos.length > 0 &&
        abrirQuestaoImplicita();
      if (!abreImplicita) flushBuffer();
      for (const a of alts) {
        const letra = a.letra.toUpperCase() as "A" | "B" | "C" | "D" | "E";
        if (!atual.alternativas[letra]) atual.alternativas[letra] = a.texto;
        ultimaAlt = letra;
      }
      continue;
    }

    // Texto corrido: continuação de alternativa quebrada em várias linhas
    // ("(C) ... padrão de\nreferência rastreável") ou do enunciado. Depois
    // de questão completa, a prosa é guardada no buffer até sabermos se é
    // continuação da última alternativa ou enunciado sem número.
    if (linha.trim()) {
      if (questaoCompleta(atual)) {
        bufferPos.push(linha.trim());
      } else {
        const textoAlt = ultimaAlt ? atual.alternativas[ultimaAlt] : undefined;
        if (ultimaAlt && textoAlt) {
          atual.alternativas[ultimaAlt] = juntarLinha(textoAlt, linha.trim());
        } else {
          atual.enunciado = atual.enunciado
            ? juntarLinha(atual.enunciado, linha.trim())
            : linha.trim();
        }
      }
    }
  }

  // Aplica gabarito em bloco + valida.
  //
  // Prova REAL de banca (ex.: TRANS PETRO 2026) pode vir SEM gabarito —
  // a chave é publicada pela banca depois da prova. Nesse caso mantemos
  // as questões (upload grava placeholder "A"); descartar tudo aqui
  // faria a importação retornar "Nenhuma questão reconhecida".
  // Se PELO MENOS UMA questão tem gabarito, o arquivo tem chave e as
  // demais sem chave são itens de instrução ("11 - As questões...").
  const filtradas = questoes
    .map((q) => {
      const gabaritoCru = q.gabarito ?? mapaGabarito.get(q.numero) ?? null;
      const gabarito =
        q.formato === "certo_errado"
          ? gabaritoCru &&
            (gabaritoCru === "A" || gabaritoCru === "B")
            ? gabaritoCru
            : null
          : gabaritoCru && /^[A-E]$/.test(gabaritoCru)
            ? gabaritoCru
            : null;
      return {
        ...q,
        gabarito,
        enunciado: corrigirHifen(q.enunciado.trim()),
        alternativas: corrigirHifenAlternativas(q.alternativas),
      };
    })
    .filter(
      (q) =>
        q.enunciado.length >= 10 &&
        !!q.alternativas.A &&
        !!q.alternativas.B &&
        (q.formato === "certo_errado" ||
          !ehInstrucaoGeral(q.enunciado))
    );

  // Arquivo TEM chave (a banca publicou o gabarito): as sem chave são
  // itens de instrução ("11 - As questões...") — devolve só as com chave.
  if (filtradas.length > 0) {
    const comChave = filtradas.filter((q) => !!q.gabarito);
    if (comChave.length > 0) return comChave;
  }

  // Sem chave no arquivo: mantém as que passaram no filtro (acima) e
  // descarta itens de instrução que passaram como "questões"
  // ("01 - ...", "02 - ...") sem gabarito.
  const limpas = filtradas.filter((q) => !ehInstrucao(q.enunciado));
  return limpas.length > 0 ? limpas : filtradas;
}

/**
 * Estratégia genérica de reserva: segmenta pelas linhas de alternativa "A"
 * (qualquer estilo já suportado), sem depender de marcador de questão.
 * Pega formatos em que o número vem depois das alternativas, sem número,
 * ou com numeração que o parser principal não reconhece.
 */
function parsePorAlternativas(texto: string): QuestaoLida[] {
  const linhas = normalizarTextoProva(texto);
  const saida: QuestaoLida[] = [];
  let atual: QuestaoLida | null = null;
  let buffer: string[] = [];
  let ultimaLetra: string | null = null;
  let ultimoNumeroMarcado: string | null = null;
  let secao: string | null = null;

  const fechar = () => {
    if (atual && atual.alternativas.A && atual.alternativas.B) saida.push(atual);
    atual = null;
    ultimaLetra = null;
  };
  const letraDe = (a: { letra: string }) => a.letra.toUpperCase();

  for (const linha of linhas) {
    if (ehLinhaDePagina(linha) || ehInstrucaoGeral(linha)) continue;
    if (/^\s*PROVA DISCURSIVA\s*$/i.test(linha)) break;
    const sec = materiaDoCabecalhoSecao(linha);
    if (sec !== undefined && (!atual || atual.alternativas.A)) {
      secao = sec;
      continue;
    }
    const mNum = linha.match(/^\s*(?:QUEST[ÃA]O|Q|ITEM)\s*(\d{1,3})\b/i);
    if (mNum) {
      ultimoNumeroMarcado = mNum[1];
      const resto = linha.replace(/^\s*(?:QUEST[ÃA]O|Q|ITEM)\s*\d{1,3}\s*[).\-–:]?\s*/i, "").trim();
      if (resto) buffer.push(resto);
      continue;
    }
    const g = linha.match(
      /^\s*(?:gabarito|resposta)\s*[:\-–]?\s*(CERTO|ERRADO|VERDADEIRO|FALSO|[A-E])\b/i
    );
    if (g && atual) {
      const token = g[1].trim().toUpperCase();
      const v =
        atual.formato === "certo_errado"
          ? normalizarMarcadorResposta(token)
          : /^[A-E]$/.test(token)
            ? token
            : null;
      if (v) atual.gabarito = v;
      continue;
    }

    const alts = lerAlternativas(linha);
    const abreA = alts.length > 0 && letraDe(alts[0]) === "A";
    if (abreA) {
      fechar();
      const numero = ultimoNumeroMarcado ?? String(saida.length + 1);
      ultimoNumeroMarcado = null;
      atual = {
        numero,
        enunciado: buffer.reduce((acc, l) => (acc ? juntarLinha(acc, l) : l), ""),
        alternativas: {},
        gabarito: null,
        formato: "multipla",
        materia: secao,
      };
      buffer = [];
      for (const a of alts) {
        atual.alternativas[letraDe(a) as "A"] = a.texto;
        ultimaLetra = letraDe(a);
      }
      continue;
    }
    if (alts.length > 0 && atual) {
      for (const a of alts) {
        const letra = letraDe(a) as "A" | "B" | "C" | "D" | "E";
        if (!atual.alternativas[letra]) atual.alternativas[letra] = a.texto;
        ultimaLetra = letra;
      }
      continue;
    }
    if (!linha.trim()) continue;
    const completa = atual && atual.alternativas.A && atual.alternativas.B && atual.alternativas.C;
    if (!atual) {
      buffer.push(linha.trim());
    } else if (completa) {
      buffer.push(linha.trim());
    } else if (ultimaLetra && atual.alternativas[ultimaLetra as "A"]) {
      atual.alternativas[ultimaLetra as "A"] = juntarLinha(
        atual.alternativas[ultimaLetra as "A"] as string,
        linha.trim()
      );
    } else {
      atual.enunciado = atual.enunciado
        ? juntarLinha(atual.enunciado, linha.trim())
        : linha.trim();
    }
  }
  fechar();
  return saida.filter((q) => q.enunciado.trim().length >= 10);
}

function pontuacaoQuestoes(qs: QuestaoLida[]): number {
  return qs.filter((q) => q.alternativas.A && q.alternativas.B && q.alternativas.C).length;
}

/**
 * Ponto de entrada do importador: parser por regras (formatos conhecidos),
 * com reserva genérica por segmentação de alternativas quando o rendimento
 * é baixo. Se os dois renderem pouco, quem chama (upload) escala para
 * extração via IA — ver `src/lib/importar-ia.ts`.
 */
export function parseProva(texto: string): QuestaoLida[] {
  const principal = parseProvaRegras(texto);
  const marcadoresA = texto
    .split("\n")
    .filter((l) => /^\s*(?:\(\s*A\s*\)|A\s*[).\-–:]\s|Alternativa\s+A\b)/i.test(l)).length;
  if (principal.length >= 2 && (marcadoresA < 6 || principal.length >= marcadoresA / 2)) {
    return principal;
  }
  const reserva = parsePorAlternativas(texto);
  return pontuacaoQuestoes(reserva) > pontuacaoQuestoes(principal) ? reserva : principal;
}

/**
 * Corrige palavra hifenizada por quebra de linha que o extrator do PDF
 * deixou com espaço ("confiabi- lidade" → "confiabilidade"). Compostos
 * com mais de um hífen na palavra ("estado- de direito") mantêm o traço.
 */
function corrigirHifen(t: string): string {
  return t.replace(
    /([a-zà-ú]+(?:-[a-zà-ú]+)*)- ([a-zà-ú]+(?:-[a-zà-ú]+)*)/gi,
    (trecho, antes: string, depois: string) => {
      const hifensAntes = (antes.match(/-/g) ?? []).length;
      const hifensDepois = (depois.match(/-/g) ?? []).length;
      // Só une se este é o primeiro hífen da palavra e a palavra seguinte
      // não é parte de outro composto ("estado- de-direito" fica intacto).
      return hifensAntes === 0 && hifensDepois === 0 ? antes + depois : trecho;
    }
  );
}

function corrigirHifenAlternativas(
  alts: Partial<Record<"A" | "B" | "C" | "D" | "E", string>>
): Partial<Record<"A" | "B" | "C" | "D" | "E", string>> {
  const saida: typeof alts = {};
  for (const [letra, texto] of Object.entries(alts)) {
    saida[letra as keyof typeof alts] = corrigirHifen(String(texto));
  }
  return saida;
}
