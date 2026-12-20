/**
 * Quiz de campanha (/quiz) — diagnóstico qualificado de lead.
 *
 * Fluxo: perfil do concurseiro → dificuldade auto-relatada → 4 situações
 * de erro (mapeadas para as categorias da Autópsia) → resultado com
 * causa dominante → captura de nome/e-mail/WhatsApp.
 *
 * A pontuação é determinística (sem IA): cada situação soma pontos no
 * perfil escolhido; a causa dominante define o resultado. O servidor
 * recalcula a partir das respostas brutas — nunca confia no placar do
 * cliente.
 */
import {
  AUTOPSIA_INFO,
  CATEGORIAS_AUTOPSIA,
  type CategoriaAutopsia,
} from "@/lib/autopsia";

export type PerfilQuiz = "sem-edital" | "iniciante" | "intermediario" | "avancado";

export type DificuldadeQuiz = "basico" | "intermediario" | "avancado" | "muito-avancado";

export type TentativasQuiz = "primeira" | "segunda" | "terceira-ou-mais";

export const DIFICULDADES_QUIZ: Array<{
  id: DificuldadeQuiz;
  rotulo: string;
  descricao: string;
}> = [
  {
    id: "basico",
    rotulo: "Iniciante",
    descricao: "Estou construindo a base e aprendendo a resolver questões.",
  },
  {
    id: "intermediario",
    rotulo: "Intermediário",
    descricao: "Já faço simulados, mas a nota ainda oscila.",
  },
  {
    id: "avancado",
    rotulo: "Avançado",
    descricao: "Já tenho base e busco consistência na reta final.",
  },
  {
    id: "muito-avancado",
    rotulo: "Alto desempenho",
    descricao: "Busco lapidar ritmo, precisão e gestão de prova.",
  },
];

export const TENTATIVAS_QUIZ: Array<{
  id: TentativasQuiz;
  rotulo: string;
  descricao: string;
}> = [
  {
    id: "primeira",
    rotulo: "Primeira vez",
    descricao: "Vou tentar este concurso pela primeira vez.",
  },
  {
    id: "segunda",
    rotulo: "Segunda tentativa",
    descricao: "Já prestei este concurso uma vez.",
  },
  {
    id: "terceira-ou-mais",
    rotulo: "Terceira vez ou mais",
    descricao: "Já tentei este concurso outras vezes.",
  },
];

export const PERFIS_QUIZ: Array<{
  id: PerfilQuiz;
  rotulo: string;
  descricao: string;
}> = [
  {
    id: "sem-edital",
    rotulo: "Ainda sem edital definido",
    descricao: "Estou me preparando e vou escolher o concurso ideal.",
  },
  {
    id: "iniciante",
    rotulo: "Estou começando",
    descricao: "Tenho edital, mas ainda construo a base.",
  },
  {
    id: "intermediario",
    rotulo: "Já estudo e faço simulados",
    descricao: "A nota oscila e quero consistência.",
  },
  {
    id: "avancado",
    rotulo: "Estou na reta final",
    descricao: "Resolver questões e corrigir erros é meu foco.",
  },
];

export const GRUPOS_CONCURSO_QUIZ = [
  "Tribunais (TRT, TJ, TRF)",
  "Bancários (BB, Caixa, BNB)",
  "Policial (PF, PRF, PC)",
  "Fiscal / Administrativa",
  "Educação / Saúde",
  "Outro concurso",
] as const;

export type SituacaoQuiz = {
  id: string;
  titulo: string;
  descricao: string;
  opcoes: Array<{ id: string; rotulo: string; causa: CategoriaAutopsia }>;
};

/** Cada situação tem um perfil dominante e um secundário (voto dividido). */
export const SITUACOES_QUIZ: SituacaoQuiz[] = [
  {
    id: "revisao",
    titulo: "Quando você revisa uma questão errada, o que mais acontece?",
    descricao: "Pense na sua última revisão de simulado.",
    opcoes: [
      {
        id: "a",
        rotulo: "Percebo que sabia fazer, mas troquei uma palavra ou alternativa parecida.",
        causa: "atencao",
      },
      {
        id: "b",
        rotulo: "Não entendo o raciocínio da resolução nem relendo com calma.",
        causa: "conhecimento",
      },
      {
        id: "c",
        rotulo: "Entendo o conteúdo, mas percebo que respondi outra pergunta.",
        causa: "interpretacao",
      },
      {
        id: "d",
        rotulo: "Sei resolver, mas paro no meio porque o tempo acaba.",
        causa: "tempo",
      },
    ],
  },
  {
    id: "comando",
    titulo: "Em enunciados com “EXCETO”, “NÃO” ou condições duplas, você:",
    descricao: "Seja honesto — é aqui que muita nota escapa.",
    opcoes: [
      {
        id: "a",
        rotulo: "Leio rápido e só percebo depois que a pegadinha era essa.",
        causa: "interpretacao",
      },
      {
        id: "b",
        rotulo: "Conheço a regra de leitura, mas marco correndo.",
        causa: "atencao",
      },
      {
        id: "c",
        rotulo: "Fico inseguro porque não domino bem o assunto cobrado.",
        causa: "conhecimento",
      },
      {
        id: "d",
        rotulo: "Gasto tanto tempo que deixo outras questões para depois.",
        causa: "tempo",
      },
    ],
  },
  {
    id: "prova",
    titulo: "Na reta final da prova, o que mais tira seus pontos?",
    descricao: "Escolha a situação mais frequente para você.",
    opcoes: [
      {
        id: "a",
        rotulo: "A prova longa consome o tempo e eu acelero no fim.",
        causa: "tempo",
      },
      {
        id: "b",
        rotulo: "O nervosismo faz eu marcar alternativa vizinha à certa.",
        causa: "atencao",
      },
      {
        id: "c",
        rotulo: "Cai conteúdo que eu ainda não estudei o suficiente.",
        causa: "conhecimento",
      },
      {
        id: "d",
        rotulo: "Interpreto mal dados, comandos ou condições do enunciado.",
        causa: "interpretacao",
      },
    ],
  },
  {
    id: "evolucao",
    titulo: "Quando um erro volta em simulados seguintes, geralmente é porque:",
    descricao: "O padrão costuma dizer mais do que uma questão isolada.",
    opcoes: [
      {
        id: "a",
        rotulo: "Não criei um ritual de conferência antes de marcar.",
        causa: "atencao",
      },
      {
        id: "b",
        rotulo: "Não volto ao conceito base para reconstruir o aprendizado.",
        causa: "conhecimento",
      },
      {
        id: "c",
        rotulo: "Não treino leitura ativa do comando e das condições.",
        causa: "interpretacao",
      },
      {
        id: "d",
        rotulo: "Faço treinos sem cronômetro nem estratégia de prova.",
        causa: "tempo",
      },
    ],
  },
];

export const RESULTADOS_QUIZ: Record<
  CategoriaAutopsia,
  { titulo: string; texto: string; proximoPasso: string }
> = {
  atencao: {
    titulo: "Seu maior vazamento é atenção",
    texto:
      "Você demonstra saber boa parte do conteúdo, mas perde pontos em trocas, alternativa vizinha e conferência rápida demais. O problema não é “estudar mais”; é criar um ritual de marcação.",
    proximoPasso:
      "No ITERA.IA, cada erro vira uma autópsia com o deslize exato, um protocolo de conferência e exercícios com distratores parecidos para você marcar certo sob pressão.",
  },
  conhecimento: {
    titulo: "Seu maior gargalo é conceito",
    texto:
      "Suas respostas indicam lacunas de base: mesmo interpretando e com tempo, o raciocínio ainda não fecha. Reforçar o conceito certo vale mais do que resolver listas aleatórias.",
    proximoPasso:
      "No ITERA.IA, a resolução traz o mini-conceito, os pontos essenciais e uma escada de exercícios — reconhecer, aplicar e chegar ao estilo banca.",
  },
  interpretacao: {
    titulo: "Seu maior gargalo é interpretação",
    texto:
      "Você parece saber resolver, mas perde pontos quando o comando muda, aparece um “EXCETO” ou uma condição passa despercebida. É um problema de leitura estratégica, não de inteligência.",
    proximoPasso:
      "No ITERA.IA, a autópsia aponta onde a leitura desviou e treina o método: grifar o comando, reescrever a pergunta e caçar condições antes de resolver.",
  },
  tempo: {
    titulo: "Seu maior gargalo é gestão de tempo",
    texto:
      "Você sabe resolver, mas a prova vira corrida: questões longas consomem o relógio e o fim vira chute. Sem estratégia de triagem, conhecimento não vira nota.",
    proximoPasso:
      "No ITERA.IA, simulados cronometrados e a progressão dos erros ajudam você a montar ritmo de prova, eliminar alternativas e proteger as questões que já sabe.",
  },
};

export type DiagnosticoQuiz = {
  placar: Record<CategoriaAutopsia, number>;
  dominante: CategoriaAutopsia;
  secundario: CategoriaAutopsia | null;
  totalRespondido: number;
};

/** Percentual da mensalidade de lançamento exibido no quiz (R$ 39,90 = 100%). */
export const VALOR_MENSALIDADE_LANCAMENTO = 39.9;

/**
 * IDs válidos por situação (para validar a submissão no servidor).
 */
export function opcaoValida(situacaoId: string, opcaoId: string): boolean {
  return SITUACOES_QUIZ.some(
    (s) => s.id === situacaoId && s.opcoes.some((o) => o.id === opcaoId)
  );
}

/**
 * Calcula o diagnóstico a partir das respostas { situacaoId: opcaoId }.
 * A opção escolhida vale 2 pontos para a causa dela; a segunda causa
 * mais votada nas situações vale 1 ponto de “reforço” — desempate
 * determinístico pela ordem das categorias.
 */
export function diagnosticarQuiz(
  respostas: Record<string, string>
): DiagnosticoQuiz {
  const placar = Object.fromEntries(
    CATEGORIAS_AUTOPSIA.map((c) => [c, 0])
  ) as Record<CategoriaAutopsia, number>;

  const votos: CategoriaAutopsia[] = [];
  for (const s of SITUACOES_QUIZ) {
    const escolha = s.opcoes.find((o) => o.id === respostas[s.id]);
    if (escolha) {
      placar[escolha.causa] += 2;
      votos.push(escolha.causa);
    }
  }

  // Reforço: causa secundária mais frequente ganha +1.
  const freq = new Map<CategoriaAutopsia, number>();
  for (const v of votos) freq.set(v, (freq.get(v) ?? 0) + 1);
  const ordenadas = [...freq.entries()].sort((a, b) => b[1] - a[1]);
  const secundarioVotos = ordenadas[1]?.[0] ?? null;
  if (secundarioVotos) placar[secundarioVotos] += 1;

  const ranking = [...CATEGORIAS_AUTOPSIA].sort(
    (a, b) => placar[b] - placar[a]
  );
  const dominante = ranking[0];
  const secundario =
    ranking[1] && placar[ranking[1]] > 0 ? ranking[1] : null;

  const totalRespondido = votos.length;
  return { placar, dominante, secundario, totalRespondido };
}

export function ehPerfilQuiz(valor: unknown): valor is PerfilQuiz {
  return PERFIS_QUIZ.some((p) => p.id === valor);
}

export function ehDificuldadeQuiz(valor: unknown): valor is DificuldadeQuiz {
  return DIFICULDADES_QUIZ.some((d) => d.id === valor);
}

export function ehTentativasQuiz(valor: unknown): valor is TentativasQuiz {
  return TENTATIVAS_QUIZ.some((t) => t.id === valor);
}

export function concursoProvAlvoValido(valor: unknown): string {
  return typeof valor === "string"
    ? valor.trim().replace(/\s+/g, " ").slice(0, 120)
    : "";
}

export function ehGrupoConcursoQuiz(valor: unknown): valor is (typeof GRUPOS_CONCURSO_QUIZ)[number] {
  return (GRUPOS_CONCURSO_QUIZ as readonly string[]).includes(String(valor));
}

/** Sanitiza um campo de UTM/campanha (só leitura, teto curto). */
export function textoCampanha(valor: unknown, max = 120): string {
  return typeof valor === "string"
    ? valor.trim().replace(/\s+/g, " ").slice(0, max)
    : "";
}

export { AUTOPSIA_INFO };
