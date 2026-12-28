import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { gerarJson, iaDisponivel } from "@/lib/ia";
import { ehCategoriaAutopsia } from "@/lib/autopsia";

// Diagnóstico por questão errada — uma chamada curta à IA.
export const maxDuration = 60;

/**
 * POST /api/ia/autopsia — Autópsia do Erro (sugestão automática).
 *
 * Body: { tentativaId, questaoId, sabiaConteudo?, percebeuComando?, estavaCorrido? }
 * (autorrelato estruturado do aluno — true/false/null; diferenciação da causa)
 * Resp: { ok, questaoId, sugestao, justificativa }
 *
 * A IA apenas SUGERE a causa; a classificação final é sempre do
 * usuário (gravada em POST /api/tentativas/[id]/autopsia). Sem chave
 * de IA, responde 503 e a tela cai para a classificação manual.
 */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: {
    tentativaId?: string;
    questaoId?: string;
    sabiaConteudo?: boolean | null;
    percebeuComando?: boolean | null;
    estavaCorrido?: boolean | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }
  const autorrelato = {
    sabiaConteudo: typeof body.sabiaConteudo === "boolean" ? body.sabiaConteudo : null,
    percebeuComando: typeof body.percebeuComando === "boolean" ? body.percebeuComando : null,
    estavaCorrido: typeof body.estavaCorrido === "boolean" ? body.estavaCorrido : null,
  };

  const tentativaId = String(body.tentativaId ?? "");
  const questaoId = String(body.questaoId ?? "");
  if (!tentativaId || !questaoId) {
    return NextResponse.json(
      { erro: "Informe a tentativa e a questão." },
      { status: 400 }
    );
  }

  // Busca no servidor (nunca confia no enunciado/gabarito do cliente).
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
    tempo_min: number;
    total: number;
  }>`
    SELECT q.materia, q.enunciado, q.alt_a, q.alt_b, q.alt_c, q.alt_d,
           q.alt_e, q.gabarito, q.formato, tr.resposta, tr.correta,
           tr.tempo_segundos, s.tempo_min,
           (SELECT count(*) FROM simulado_questoes sq
             WHERE sq.simulado_id = s.id)::int AS total
    FROM tentativa_respostas tr
    JOIN tentativas t ON t.id = tr.tentativa_id
    JOIN simulados s ON s.id = t.simulado_id
    JOIN questoes q ON q.id = tr.questao_id
    WHERE tr.tentativa_id = ${tentativaId}
      AND tr.questao_id = ${questaoId}
      AND t.user_id = ${sessao.userId}`;

  if (!r) {
    return NextResponse.json(
      { erro: "Questão não encontrada nesta tentativa." },
      { status: 404 }
    );
  }
  if (r.correta) {
    return NextResponse.json(
      { erro: "A autópsia do erro vale só para questões erradas ou em branco." },
      { status: 400 }
    );
  }

  if (!iaDisponivel()) {
    return NextResponse.json(
      {
        erro:
          "Diagnóstico automático indisponível no momento. Classifique manualmente a causa do erro.",
      },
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
        letra === r.gabarito
          ? " ← GABARITO"
          : letra === r.resposta
            ? " ← RESPOSTA DO ALUNO"
            : "";
      return `${letra}) ${texto}${marca}`;
    })
    .join("\n");

  const tempoPorQuestao =
    r.total > 0 ? Math.round((r.tempo_min * 60) / r.total) : null;

  const prompt = `Você é um tutor de concursos experiente fazendo a "Autópsia do Erro" de um aluno. Descubra a causa NATURAL mais provável do erro e responda SOMENTE com JSON válido neste formato exato:
{"categoria":"atencao|conhecimento|interpretacao|tempo","justificativa":"1 ou 2 frases diretas explicando por que essa é a causa mais provável, citando a alternativa escolhida e a correta"}

Categorias (escolha UMA):
- "atencao" = FALTA DE ATENÇÃO: o aluno provavelmente sabia o conteúdo, mas cometeu um deslize pontual (trocou sinal/número/palavra parecida, marcou a alternativa vizinha à correta, leu rápido demais). Sinal forte: tempo gasto muito baixo numa questão que exigia cuidado.
- "conhecimento" = FALTA DE COMPREENSÃO DO CONHECIMENTO: faltou o conteúdo. A alternativa escolhida revela um conceito errado ou superficial sobre o tema; com o enunciado bem interpretado, ele ainda erraria.
- "interpretacao" = FALTA DE INTERPRETAÇÃO DO ENUNCIADO: o aluno provavelmente sabe o conteúdo, mas entendeu outra pergunta — ignorou um "EXCETO"/"NÃO", uma condição do comando, trocou quem pergunta com quem afirma, ou interpretou errado dados do enunciado.
- "tempo" = FALTA DE TEMPO PARA RACIOCINAR: a questão é longa/demorada (cálculo, várias etapas, texto extenso) e não houve tempo de concluir o raciocínio. Resposta em branco em questão longa também aponta para cá. Considere o tempo gasto registrado e o tempo médio disponível por questão.

Matéria: ${r.materia}
Tempo gasto pelo aluno nesta questão: ${
    r.tempo_segundos !== null ? `${r.tempo_segundos} segundos` : "não registrado"
  }${
    tempoPorQuestao !== null
      ? ` (tempo médio disponível por questão na prova: cerca de ${tempoPorQuestao} segundos)`
      : ""
  }
Formato da questão: ${r.formato === "certo_errado" ? "Certo/Errado (A=Certo, B=Errado)" : "múltipla escolha"}
Resposta do aluno: ${r.resposta ?? "(em branco)"}
Gabarito: ${r.gabarito === "X" ? "não informado no arquivo" : r.gabarito}
Autorrelato do aluno (evidência direta dele — pese mais que sua inferência pelo texto):
- Sabia o conteúdo necessário? ${autorrelato.sabiaConteudo === null ? "não respondeu" : autorrelato.sabiaConteudo ? "SIM" : "NÃO"}
- Percebeu o comando da questão (EXCETO, NÃO, condição, quem pergunta)? ${autorrelato.percebeuComando === null ? "não respondeu" : autorrelato.percebeuComando ? "SIM" : "NÃO"}
- Estava corrido/sem tempo nesta questão? ${autorrelato.estavaCorrido === null ? "não respondeu" : autorrelato.estavaCorrido ? "SIM" : "NÃO"}
Como usar: sabia=NÃO ⇒ incline fortemente para "conhecimento". Sabia=SIM e percebeu=NÃO ⇒ incline fortemente para "interpretacao". Sabia=SIM, percebeu=SIM e (estavaCorrido=SIM ou tempo muito baixo em questão longa) ⇒ "tempo"; percebeu=SIM, sem pressa e questão curta ⇒ "atencao". Se o autorrelato contradizer os demais sinais, siga o autorrelato e explique na justificativa.

Enunciado:
${r.enunciado}

Alternativas:
${alternativas}

Lembre: diagnóstico é probabilístico — escolha a causa MAIS provável com as informações acima. Justificativa curta, em português, sem rodeio.`;

  const gerado = await gerarJson<{ categoria?: unknown; justificativa?: unknown }>(
    prompt,
    {
      system:
        "Você diagnostica a causa provável de erros em questões de concurso. Responde apenas JSON válido, sem markdown e sem comentários.",
      timeoutMs: 30_000,
      uso: {
        endpoint: "autopsia",
        userId: sessao.userId,
        tentativaId,
        questaoId,
        materia: r.materia,
      },
    }
  );

  if (!gerado.ok || !ehCategoriaAutopsia(gerado.data.categoria)) {
    return NextResponse.json(
      {
        erro:
          "Não consegui diagnosticar agora. Classifique manualmente a causa do erro.",
      },
      { status: 503 }
    );
  }

  const sugestao = gerado.data.categoria;
  const justificativa = String(gerado.data.justificativa ?? "")
    .trim()
    .slice(0, 400);

  // Guarda a sugestão (e o autorrelato) sem tocar na categoria final do aluno.
  // Resposta null do autorrelato não apaga resposta já salva anteriormente.
  await query`
    INSERT INTO autopsias_erro (tentativa_id, questao_id, sugestao_ia, justificativa, sabia_conteudo, percebeu_comando, estava_corrido)
    VALUES (${tentativaId}, ${questaoId}, ${sugestao}, ${justificativa || null}, ${autorrelato.sabiaConteudo}, ${autorrelato.percebeuComando}, ${autorrelato.estavaCorrido})
    ON CONFLICT (tentativa_id, questao_id) DO UPDATE SET
      sugestao_ia = EXCLUDED.sugestao_ia,
      justificativa = EXCLUDED.justificativa,
      sabia_conteudo = coalesce(EXCLUDED.sabia_conteudo, autopsias_erro.sabia_conteudo),
      percebeu_comando = coalesce(EXCLUDED.percebeu_comando, autopsias_erro.percebeu_comando),
      estava_corrido = coalesce(EXCLUDED.estava_corrido, autopsias_erro.estava_corrido),
      atualizado_em = now()`;

  return NextResponse.json({
    ok: true,
    questaoId,
    sugestao,
    justificativa: justificativa || null,
    autorrelato,
  });
}
