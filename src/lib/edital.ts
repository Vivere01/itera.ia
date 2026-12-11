/**
 * Heurísticas do edital — detecção de banca, tempo de prova e matérias
 * puramente por regras/regex. É o fallback do modo IA e também roda
 * quando não há chave configurada. 100% offline, sempre disponível.
 */

export type EditalInfo = {
  banca: string | null;
  bancaConfianca: number; // 0..1
  tempoProvaMin: number | null;
  materias: string[];
  orgao: string | null;
  cargo: string | null;
  fonte: "ia" | "heuristica";
};

/** Bancas brasileiras mais comuns em concursos — chave = sinônimos no texto. */
const BANCAS: Array<{ nome: string; padroes: RegExp[] }> = [
  { nome: "FGV", padroes: [/\bFGV\b/i, /Fundação Getulio Vargas/i] },
  { nome: "FCC", padroes: [/\bFCC\b/i, /Fundação Carlos Chagas/i] },
  { nome: "IBFC", padroes: [/\bIBFC\b/i] },
  { nome: "CEBRASPO", padroes: [/\bCEBRASPO\b/i, /Centro Brasileiro de Pesquisa em Avaliação e Seleção/i] },
  { nome: "VUNESP", padroes: [/\bVUNESP\b/i] },
  { nome: "CESGRANSCO", padroes: [/\bCESGRANSCO\b/i] },
  { nome: "FUNDATEC", padroes: [/\bFUNDATEC\b/i] },
  { nome: "Instituto AOCP", padroes: [/\bAOCP\b/i] },
  { nome: "CONSULPLAN", padroes: [/\bCONSULPLAN\b/i] },
  { nome: "QUADRIX", padroes: [/\bQUADRIX\b/i] },
  { nome: "Instituto Aurora", padroes: [/\bAurora\b/i, /Instituto Aurora/i] },
  { nome: "GRUPO EVOLUCIONAL", padroes: [/\bEvolucional\b/i] },
  { nome: "IBGE", padroes: [/\bIBGE\b/i] },
  { nome: "ESPM", padroes: [/\bESPM\b/i] },
  { nome: "ENEM", padroes: [/\bENEM\b/i] },
];

export function detectarBanca(texto: string): { banca: string | null; confianca: number } {
  // Frase explícita tipo "banca examinadora: FGV" vale mais que mera menção.
  const explicito = texto.match(
    /banca\s+(?:examinadora|responsável|organizadora)?\s*[:\-–]?\s*([A-Za-zÀ-ÿ\s./]{2,40})/i
  );
  if (explicito) {
    const trecho = explicito[1];
    for (const b of BANCAS) {
      if (b.padroes.some((p) => p.test(trecho))) return { banca: b.nome, confianca: 0.95 };
    }
  }

  for (const b of BANCAS) {
    const ocorrencias = b.padroes.reduce(
      (n, p) => n + (texto.match(new RegExp(p.source, p.flags + (p.flags.includes("g") ? "" : "g")))?.length ?? 0),
      0
    );
    if (ocorrencias > 0) {
      return { banca: b.nome, confianca: ocorrencias >= 2 ? 0.9 : 0.75 };
    }
  }
  return { banca: null, confianca: 0 };
}

/** Extrai a duração da prova: "4 horas", "4h30", "duração: 3 h e 30 min", "240 minutos". */
export function detectarTempoProva(texto: string): number | null {
  const normal = texto
    .replace(/\u00a0/g, " ")
    .replace(/(horas?|horas)\s*e\s*(\d{1,2})\s*(min| minutos?)/gi, "$1 $2 min");

  let m = normal.match(/(\d{1,2})\s*h(?:oras?)?\s*(?::|,)?\s*(\d{1,2})?\s*(?:min)?/i);
  if (m) {
    const h = parseInt(m[1], 10);
    const min = m[2] ? parseInt(m[2], 10) : 0;
    if (h >= 1 && h <= 12 && min < 60) return h * 60 + min;
  }

  m = normal.match(/(\d{2,3})\s*minutos/i);
  if (m) {
    const min = parseInt(m[1], 10);
    if (min >= 30 && min <= 480) return min;
  }

  // "duração da prova: 4 (quatro) horas"
  m = normal.match(/dura[çc][ãa]o[^0-9]{0,30}(\d{1,2})\s*(?:\(.*?\))?\s*horas?/i);
  if (m) {
    const h = parseInt(m[1], 10);
    if (h >= 1 && h <= 12) return h * 60;
  }
  return null;
}

/** Linhas de uma seção "MATERIAS: ..." → itens "1. X", "• X", "a) X". */
function materiasPorSecao(linhas: string[]): string[] {
  const achadas: string[] = [];
  const inicioSecao =
    /^\s*(?:mat[ée]rias|disciplinas|conte[úu]do program[áa]tico|objetos de conhecimento|habilidades)\b/i;
  let dentro = false;
  let emBranco = 0;

  for (const linha of linhas) {
    const limpa = linha.replace(/\s+/g, " ").trim();

    if (!dentro) {
      if (inicioSecao.test(limpa) && limpa.length <= 60) dentro = true;
      continue;
    }

    // Duas linhas em branco encerram a seção
    if (!limpa) {
      if (++emBranco >= 2) break;
      continue;
    }
    emBranco = 0;

    // Cabeçalho de nova seção (ex.: "PROVA OBJETIVA:", "DURAÇÃO DA PROVA:")
    if (/:$/.test(limpa) && !/^\d/.test(limpa) && limpa.length <= 60) {
      if (!inicioSecao.test(limpa)) break;
    }

    const m = limpa.match(
      /^(?:[•·▪◦o]\s*|\(?\d{1,2}[).]\s*|\(?[a-z][).]\s*)?([A-Za-zÀ-ÿ][^:]{3,59})$/i
    );
    if (m) {
      const nome = m[1].replace(/[.\-–,]+$/, "").trim();
      if (nome.length >= 4 && !/^\d+$/.test(nome)) achadas.push(nome);
    }
    if (achadas.length >= 40) break;
  }
  return achadas;
}

/**
 * Léxico de matérias comuns em editais — usado quando o texto não traz
 * seção estruturada (ex.: lista simples sem pesos).
 */
const LEXICO_MATERIAS: Array<{ materia: string; padroes: RegExp[] }> = [
  { materia: "Língua Portuguesa", padroes: [/[Ll][íi]ngua [Pp]ortuguesa|\bPortuguês\b/] },
  { materia: "Redação", padroes: [/\bReda[çc][ãa]o\b/] },
  { materia: "Raciocínio Lógico", padroes: [/[Rr]acioc[íi]nio [Ll][óo]gico|\bRLM\b/] },
  { materia: "Matemática", padroes: [/\bMatem[áa]tica\b/] },
  { materia: "Direito Constitucional", padroes: [/[Dd]ireito [Cc]onstitucional|\bCF\/88\b/] },
  { materia: "Direito Administrativo", padroes: [/[Dd]ireito [Aa]dministrativo/] },
  { materia: "Direito Civil", padroes: [/[Dd]ireito [Cc]ivil/] },
  { materia: "Direito Penal", padroes: [/[Dd]ireito [Pp]enal/] },
  { materia: "Direito do Trabalho", padroes: [/[Dd]ireito do [Tt]rabalho|\bCLT\b/] },
  { materia: "Direito Processual Civil", padroes: [/[Pp]rocessual [Cc]ivil|\bCPC\b/] },
  { materia: "Direito Processual Penal", padroes: [/[Pp]rocessual [Pp]enal|\bCPP\b/] },
  { materia: "Processo Administrativo", padroes: [/[Pp]rocesso [Aa]dministrativo/] },
  { materia: "Administração Pública", padroes: [/[Aa]dministra[çc][ãa]o [Pp][úu]blica/] },
  { materia: "Administração Geral", padroes: [/[Aa]dministra[çc][ãa]o [Gg]eral/] },
  { materia: "Contabilidade", padroes: [/\bContabilidade\b|\bCont[áa]bil\b/] },
  { materia: "Auditoria", padroes: [/\bAuditoria\b/] },
  { materia: "Estatística", padroes: [/\bEstat[íi]stica\b/] },
  { materia: "Informática", padroes: [/\bInform[áa]tica\b/] },
  { materia: "Segurança da Informação", padroes: [/[Ss]eguran[çc]a da [Ii]nforma[çc][ãa]o/] },
  { materia: "Ética", padroes: [/\b[Ée]tica\b/] },
  { materia: "Legislação", padroes: [/\bLegisla[çc][ãa]o\b/] },
  { materia: "Atualidades", padroes: [/\bAtualidades\b/] },
  { materia: "Economia", padroes: [/\bEconomia\b/] },
  { materia: "Geografia", padroes: [/\bGeografia\b/] },
  { materia: "História", padroes: [/\bHist[óo]ria\b/] },
  { materia: "Ciências", padroes: [/\bCi[êe]ncias\b/] },
  { materia: "Biologia", padroes: [/\bBiologia\b/] },
  { materia: "Física", padroes: [/\bF[íi]sica\b/] },
  { materia: "Química", padroes: [/\bQu[íi]mica\b/] },
  { materia: "Sociologia", padroes: [/\bSociologia\b/] },
  { materia: "Filosofia", padroes: [/\bFilosofia\b/] },
  { materia: "Comportamento Organizacional", padroes: [/[Cc]omportamento [Oo]rganizacional/] },
  { materia: "Planejamento", padroes: [/\bPlanejamento\b/] },
  { materia: "Recursos Humanos", padroes: [/[Rr]ecursos [Hh]umanos|\bRH\b/] },
];

function materiasPorLexico(texto: string): string[] {
  const achadas: string[] = [];
  for (const item of LEXICO_MATERIAS) {
    if (item.padroes.some((p) => p.test(texto))) achadas.push(item.materia);
  }
  return achadas;
}

/**
 * Matérias prováveis: linhas em CAIXA ALTA com % ou nº de questões,
 * ex.: "DIREITO CONSTITUCIONAL ......... 10 questões (10%)".
 * Fallbacks: seção "MATERIAS:" com lista numerada e léxico de matérias.
 */
export function detectarMaterias(texto: string): string[] {
  // chave (maiúscula, p/ dedupe) → nome exibido
  const vistas = new Map<string, string>();
  const linhas = texto.split(/\r?\n/);

  const adicionar = (nome: string) => {
    const chave = nome.toUpperCase();
    if (!vistas.has(chave)) vistas.set(chave, nome);
  };

  for (const linha of linhas) {
    const limpa = linha.replace(/\s+/g, " ").trim();
    if (limpa.length < 5 || limpa.length > 90) continue;

    const temPeso = /\d{1,3}\s*%/.test(limpa) || /\d{1,3}\s*quest(?:ões|oes)/i.test(limpa);
    // Razão medida só no trecho ANTES do peso/pontilhado — "questões" é
    // minúsculo e diluiria a razão se entrasse na conta.
    const cabecalho = limpa.split(/[.\d]/)[0];
    const maiusculas = cabecalho.replace(/[^A-Za-zÀ-ÿ]/g, "");
    const ratio = maiusculas.length > 0
      ? (maiusculas.match(/[A-ZÀ-Þ]/g)?.length ?? 0) / maiusculas.length
      : 0;

    if (temPeso && ratio > 0.7) {
      const nome = limpa
        .replace(/[.\s]*\d{1,3}\s*%.*$/i, "")
        .replace(/[.\s]*\d{1,3}\s*quest(?:ões|oes).*$/i, "")
        .replace(/^[\d.\s]+/, "")
        .replace(/[.\-–:]+$/, "")
        .trim();
      // Falsos positivos: linhas de cabeçalho tipo "PROVA OBJETIVA: 100 questões"
      const naoMateria =
        nome.includes(":") ||
        /^(prova|dura[çc]|tempo|banca|cargo|data|local|inscri|pontua|nota|m[ée]dia|programa|conte[úu]do|quest)[\s:]/i.test(nome);
      if (nome.length >= 4 && nome.length <= 60 && !naoMateria) {
        adicionar(paraExibicao(nome));
      }
    }
  }

  // Fallback 1: seção explícita com lista ("MATERIAS: 1. X / • Y")
  if (vistas.size === 0) {
    for (const nome of materiasPorSecao(linhas)) adicionar(nome);
  }

  // Fallback 2: léxico de matérias comuns mencionadas no texto
  if (vistas.size === 0) {
    for (const nome of materiasPorLexico(texto)) adicionar(nome);
  }

  return [...vistas.values()];
}

/** "DIREITO CONSTITUCIONAL" → "Direito Constitucional" (siglas ≤3 letras intactas). */
function paraExibicao(nome: string): string {
  if (nome !== nome.toUpperCase()) return nome;
  return nome
    .split(/\s+/)
    .map((p) => (p.replace(/[^A-Za-zÀ-ÿ]/g, "").length <= 3 ? p : p.charAt(0) + p.slice(1).toLowerCase()))
    .join(" ");
}

export function detectarOrgao(texto: string): string | null {
  const m =
    texto.match(/(?:órgão|orgao|entidade)\s*(?:promotor|responsável)?\s*[:\-–]\s*([^\n.]{5,80})/i) ||
    texto.match(/(?:Ministério|Secretaria|Tribunal|Prefeitura|Universidade|Autarquia)[^\n.]{3,70}/i);
  return m ? m[1]?.trim() ?? m[0].trim() : null;
}

export function detectarCargo(texto: string): string | null {
  const m = texto.match(
    /(?:cargo|função)\s*[:\-–]\s*([^\n.]{3,70})/i
  );
  return m ? m[1].trim() : null;
}

/** Orquestra tudo — modo heurístico completo. */
export function analisarEditalHeuristico(texto: string): EditalInfo {
  const { banca, confianca } = detectarBanca(texto);
  return {
    banca,
    bancaConfianca: confianca,
    tempoProvaMin: detectarTempoProva(texto),
    materias: detectarMaterias(texto),
    orgao: detectarOrgao(texto),
    cargo: detectarCargo(texto),
    fonte: "heuristica",
  };
}
