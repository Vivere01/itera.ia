import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { queryOne, rawQuery } from "@/lib/db";
import { gerarJson, iaDisponivel } from "@/lib/ia";
import {
  AUTOPSIA_INFO,
  ehCategoriaAutopsia,
  type CategoriaAutopsia,
} from "@/lib/autopsia";
import {
  normalizarResolucao,
  type ResolucaoConteudo,
} from "@/lib/resolucao";

// Resolução completa (explicação + conceito + exercícios) leva mais tempo.
export const maxDuration = 120;

/** Como cada causa da Autópsia do Erro deve moldar o material gerado. */
const FOCO: Record<CategoriaAutopsia, string> = {
  atencao:
    "A causa do erro foi FALTA DE ATENÇÃO: o aluno provavelmente sabe o conteúdo, então o conceito deve ser só um refresco curto. O centro é o DESLIZE exato (o que ele trocou/leu rápido demais) e um protocolo de conferência em 3 checagens antes de marcar. Macetes = conferência e pegadinhas de distração. Direção de estudo = treino de conferência com exercícios cada vez mais cheios de distratores parecidos.",
  conhecimento:
    "A causa do erro foi FALTA DE COMPREENSÃO DO CONHECIMENTO: priorize uma mini-explicação sólida do conceito (com os pontos essenciais), corrija o conceito errado que a alternativa escolhida revela e monte uma direção de estudo do zero: pré-requisitos primeiro, depois o conceito, depois aplicação. Exercícios em escada real: reconhecer → aplicar → estilo banca.",
  interpretacao:
    "A causa do erro foi FALTA DE INTERPRETAÇÃO DO ENUNCIADO: ensine o método de leitura — sublinhar o comando e os dados, reescrever a pergunta com as próprias palavras, caçar 'EXCETO/NÃO' e condições escondidas. O conceito entra só no necessário. Exercícios progressivos com enunciados cada vez mais traiçoeiros (comando invertido, condição dupla, dado distrator).",
  tempo:
    "A causa do erro foi FALTA DE TEMPO PARA RACIOCINAR: ensine gestão de tempo na prova (orçamento de segundos por questão, triagem do que fazer agora/depois, eliminação rápida de alternativas, conta por etapas sem refazer). Exercícios progressivos em tamanho/complexidade, como uma prova de verdade, e direção de estudo com treino cronometrado.",
};

/**
 * POST /api/ia/resolucao — gera (ou devolve em cache) a RESOLUÇÃO
 * COMENTADA adaptativa de uma questão da tentativa: explicação passo a
 * passo, mini-conceito, macetes, direção de estudo e exercícios de
 * fixação progressivos, focados na causa da Autópsia do Erro.
 *
 * Body: { tentativaId, questaoId, regenerar?: boolean }
 * Resp: { ok, questaoId, categoria, cached, conteudo }
 *
 * Sem `regenerar`, a resolução já gerada volta do banco (0 tokens).
 */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: { tentativaId?: string; questaoId?: string; regenerar?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const tentativaId = String(body.tentativaId ?? "");
  const questaoId = String(body.questaoId ?? "");
  const regenerar = body.regenerar === true;
  if (!tentativaId || !questaoId) {
    return NextResponse.json(
      { erro: "Informe a tentativa e a questão." },
      { status: 400 }
    );
  }

  // Questão + resposta real do banco (nunca confia no cliente).
  const r = await queryOne<{
    materia: string;
    enunciado: string;
    alt_a: string;
    alt_b: string;
    alt_c: string | null;
    alt_d: string | null;
    alt_e: string | null;
    gabarito: string;
    formato: string | null;
    resposta: string | null;
    correta: boolean;
    tempo_segundos: number | null;
    aut_categoria: string | null;
    aut_sugestao: string | null;
  }>`
    SELECT q.materia, q.enunciado, q.alt_a, q.alt_b, q.alt_c, q.alt_d,
           q.alt_e, q.gabarito, q.formato, tr.resposta, tr.correta, tr.tempo_segundos,
           ae.categoria AS aut_categoria, ae.sugestao_ia AS aut_sugestao
    FROM tentativa_respostas tr
    JOIN tentativas t ON t.id = tr.tentativa_id
    JOIN questoes q ON q.id = tr.questao_id
    LEFT JOIN autopsias_erro ae
      ON ae.tentativa_id = tr.tentativa_id AND ae.questao_id = tr.questao_id
    WHERE tr.tentativa_id = ${tentativaId}
      AND tr.questao_id = ${questaoId}
      AND t.user_id = ${sessao.userId}`;

  if (!r) {
    return NextResponse.json(
      { erro: "Questão não encontrada nesta tentativa." },
      { status: 404 }
    );
  }

  const categoriaUsada: CategoriaAutopsia | null = ehCategoriaAutopsia(
    r.aut_categoria
  )
    ? r.aut_categoria
    : ehCategoriaAutopsia(r.aut_sugestao)
      ? r.aut_sugestao
      : null;

  // Cache: já gerada uma vez (e o cliente não pediu para refazer).
  if (!regenerar) {
    const emCache = await queryOne<{
      categoria: string | null;
      conteudo: ResolucaoConteudo;
    }>`
      SELECT categoria, conteudo FROM resolucoes
      WHERE tentativa_id = ${tentativaId} AND questao_id = ${questaoId}`;
    if (emCache?.conteudo) {
      return NextResponse.json({
        ok: true,
        questaoId,
        categoria: emCache.categoria,
        cached: true,
        conteudo: emCache.conteudo,
      });
    }
  }

  if (!iaDisponivel()) {
    return NextResponse.json(
      { erro: "Resolução automática indisponível no momento. Tente novamente mais tarde." },
      { status: 503 }
    );
  }

  const alternativas = [
    ["A", r.alt_a],
    ["B", r.alt_b],
    ["C", r.alt_c],
    ["D", r.alt_d],
    ["E", r.alt_e],
  ]
    .filter(([, texto]) => !!texto)
    .map(([letra, texto]) => {
      const marca =
        letra === r.gabarito && letra === r.resposta
          ? " ← GABARITO (resposta do aluno)"
          : letra === r.gabarito
            ? " ← GABARITO"
            : letra === r.resposta
              ? " ← RESPOSTA DO ALUNO"
              : "";
      return `${letra}) ${texto}${marca}`;
    })
    .join("\n");

  const foco = categoriaUsada
    ? FOCO[categoriaUsada]
    : "A causa do erro ainda NÃO foi classificada na Autópsia do Erro: no campo porQueErrou, diagnostique com cuidado a partir da alternativa escolhida (sem afirmar uma causa da autópsia), e foque o material na explicação e no conceito.";
  const acertoOuErro = r.correta
    ? "O aluno ACERTOU esta questão. Então: explique a resolução normalmente; em porQueErrou, explique o que separa a alternativa correta das pegadinhas mais perigosas (reforço); os exercícios devem CONSOLIDAR subindo o nível, não remediar."
    : "O aluno ERROU (ou deixou em branco). Explique onde a resposta dele desviou.";

  const prompt = `Você é um tutor de concursos de elite. Para ESTA questão, produza um material completo para o aluno DOMINAR o conteúdo. Responda SOMENTE com JSON válido, neste formato exato:
{"resumo":"1-2 frases: a ideia central da questão e por que o gabarito é o gabarito","explicacao":["passo a passo curto da resolução, 3 a 5 passos, em linguagem simples"],"porQueErrou":"2-3 frases sobre o erro do aluno (ou, se ele acertou, o que separa a correta das pegadinhas)","conceitoTitulo":"nome curto do conceito-chave","conceito":"mini-explicação do conceito em 1 parágrafo curto e direto","conceitoPontos":["3 a 4 pontos essenciais do conceito, frases curtas"],"macetes":["3 a 4 macetes/atalhos/pegadinhas clássicas da banca sobre este tema, frases curtas e práticas"],"direcaoEstudo":["4 a 6 passos ORDENADOS do que estudar e em que ordem para dominar o tema (do mais básico ao desafio), frases curtas e acionáveis"],"exercicios":[{"nivel":1,"rotulo":"Nível 1 — Direto","enunciado":"...","alternativas":[{"letra":"A","texto":"..."},{"letra":"B","texto":"..."},{"letra":"C","texto":"..."},{"letra":"D","texto":"..."}],"correta":"A","explicacao":"1-2 frases conferindo o gabarito do exercício"},{"nivel":2,"rotulo":"Nível 2 — Aplicação","enunciado":"...","alternativas":[{"letra":"A","texto":"..."},{"letra":"B","texto":"..."},{"letra":"C","texto":"..."},{"letra":"D","texto":"..."}],"correta":"B","explicacao":"..."},{"nivel":3,"rotulo":"Nível 3 — Estilo banca","enunciado":"...","alternativas":[{"letra":"A","texto":"..."},{"letra":"B","texto":"..."},{"letra":"C","texto":"..."},{"letra":"D","texto":"..."}],"correta":"C","explicacao":"..."}]}

Regras dos exercícios de fixação: EXATAMENTE 3, subindo de nível — Nível 1 direto/reconhecimento do conceito; Nível 2 aplicação com uma pegadinha; Nível 3 estilo banca, mais difícil. Enunciados curtos, 4 alternativas plausíveis cada, gabarito conferido por você com atenção (o campo correta DEVE estar certo) e explicação breve. Os exercícios devem ser NOVOS (não cópia da questão original), sobre o mesmo conceito.

FOCO ADAPTATIVO (a causa do erro orienta todo o material):
${foco}
${acertoOuErro}
${categoriaUsada ? `Causa classificada: ${AUTOPSIA_INFO[categoriaUsada].rotulo}.` : ""}
${r.tempo_segundos !== null ? `Tempo que o aluno gastou nesta questão: ${r.tempo_segundos} segundos.` : ""}

Matéria: ${r.materia}
Formato da questão: ${r.formato === "certo_errado" ? "Certo/Errado (A=Certo, B=Errado)" : "múltipla escolha"}
Resposta do aluno: ${r.resposta ?? "(em branco)"}
Gabarito: ${r.gabarito === "X" ? "não informado no arquivo" : r.gabarito}

Enunciado:
${r.enunciado}

Alternativas:
${alternativas}

Seja enxuto mas completo: nada de enrolação, português claro, frases curtas. Responda apenas o JSON.`;

  const gerado = await gerarJson<{ [k: string]: unknown }>(prompt, {
    system:
      "Você é um tutor de concursos. Monta resoluções comentadas com conceito, macetes, direção de estudo e exercícios progressivos com gabarito correto. Responde apenas JSON válido, sem markdown e sem comentários.",
    timeoutMs: 90_000,
    maxOutputTokens: 4096,
    uso: {
      endpoint: "resolucao",
      userId: sessao.userId,
      tentativaId,
      questaoId,
      materia: r.materia,
    },
  });

  const conteudo = gerado.ok ? normalizarResolucao(gerado.data) : null;
  if (!conteudo) {
    console.error(
      "[ia/resolucao] geração inválida:",
      gerado.ok
        ? `normalizacao (chaves=${Object.keys(gerado.data ?? {}).join(",")})`
        : gerado.motivo
    );
    return NextResponse.json(
      { erro: "Não consegui gerar a resolução completa agora. Tente novamente." },
      { status: 503 }
    );
  }

  await rawQuery(
    `INSERT INTO resolucoes (tentativa_id, questao_id, categoria, conteudo)
     VALUES ($1, $2, $3, $4::jsonb)
     ON CONFLICT (tentativa_id, questao_id) DO UPDATE SET
       categoria = EXCLUDED.categoria,
       conteudo = EXCLUDED.conteudo,
       atualizado_em = now()`,
    [tentativaId, questaoId, categoriaUsada, JSON.stringify(conteudo)]
  );

  return NextResponse.json({
    ok: true,
    questaoId,
    categoria: categoriaUsada,
    cached: false,
    conteudo,
  });
}
