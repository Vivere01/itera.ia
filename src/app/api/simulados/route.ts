import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { gerarEInserirQuestoes, MAX_GERACAO } from "@/lib/gerar-questoes";

// Pode completar lacunas de várias matérias com uma chamada de IA cada.
export const maxDuration = 300;

/** DELETE /api/simulados?id=... — apaga só simulados do próprio usuário.
 * Tentativas/respostas/autópsias/resoluções caem por CASCADE; as questões
 * do banco são preservadas. */
export async function DELETE(req: NextRequest) {
  const sessao = await exigirSessao();
  const id = req.nextUrl.searchParams.get("id") ?? "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)) {
    return NextResponse.json({ erro: "Simulado inválido." }, { status: 400 });
  }

  const removidos = await query<{ id: string }>`
    DELETE FROM simulados
    WHERE id = ${id}::uuid AND user_id = ${sessao.userId}
    RETURNING id`;
  if (removidos.length === 0) {
    return NextResponse.json({ erro: "Simulado não encontrado." }, { status: 404 });
  }
  return NextResponse.json({ ok: true, id });
}

/** GET /api/simulados → lista de simulados do usuário */
export async function GET() {
  const sessao = await exigirSessao();
  const rows = await query`
    SELECT s.id, s.titulo, s.tempo_min, s.status, s.criado_em,
           count(sq.questao_id)::int AS qtd_questoes,
           (SELECT round(t.nota, 1) FROM tentativas t
             WHERE t.simulado_id = s.id ORDER BY t.entregue_em DESC NULLS LAST LIMIT 1) AS melhor_nota
    FROM simulados s
    LEFT JOIN simulado_questoes sq ON sq.simulado_id = s.id
    WHERE s.user_id = ${sessao.userId}
    GROUP BY s.id
    ORDER BY s.criado_em DESC
    LIMIT 100`;
  return NextResponse.json(rows);
}

/**
 * POST /api/simulados — gera um simulado.
 * Body: {
 *   titulo?: string,
 *   tempoMin: number,          // cronômetro configurável
 *   concurso_id?: string|null,
 *   materias: { nome: string, qtd: number }[],  // quantidade por matéria
 *   completarComIa?: boolean   // cria questões novas no estilo das
 *                              // importadas para fechar lacunas (padrão on)
 * }
 * Seleciona questões do banco (as importadas do PDF), embaralha e cria
 * o simulado. Faltando questão, gera novas no mesmo padrão de enunciado
 * das importadas — ver `src/lib/gerar-questoes.ts`.
 */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: {
    titulo?: string;
    tempoMin?: number;
    concurso_id?: string | null;
    materias?: Array<{ nome: string; qtd: number }>;
    completarComIa?: boolean;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const tempoMin =
    typeof body.tempoMin === "number" && body.tempoMin > 0 && body.tempoMin <= 600
      ? Math.round(body.tempoMin)
      : 60;

  const materias = (Array.isArray(body.materias) ? body.materias : [])
    .map((m) => ({
      nome: String(m?.nome ?? "").trim(),
      qtd: Math.max(1, Math.min(60, Math.round(Number(m?.qtd) || 0))),
    }))
    .filter((m) => m.nome && m.qtd > 0)
    .slice(0, 20);

  if (materias.length === 0) {
    return NextResponse.json(
      { erro: "Escolha ao menos uma matéria com quantidade de questões." },
      { status: 400 }
    );
  }

  const completarComIa = body.completarComIa !== false;

  const concursoId =
    typeof body.concurso_id === "string" && body.concurso_id
      ? body.concurso_id
      : null;

  // ── Busca questões disponíveis por matéria ──────────────────
  const escolhidas: Array<{ id: string; materia: string }> = [];
  const faltas: Array<{ materia: string; disponivel: number; pedido: number }> = [];

  const buscar = (nome: string, qtd: number) =>
    query<{ id: string }>`
      SELECT id FROM questoes
      WHERE user_id = ${sessao.userId} AND materia = ${nome}
      ORDER BY random()
      LIMIT ${qtd}`;

  for (const m of materias) {
    let disponiveis = await buscar(m.nome, m.qtd);

    // Lacuna → cria questões novas no estilo das já importadas, em
    // lotes de até MAX_GERACAO (até 3 lotes = 60 por matéria), até
    // fechar a quantidade pedida ou a IA não gerar mais nada.
    let rodadas = 0;
    while (
      completarComIa &&
      disponiveis.length < m.qtd &&
      rodadas < 3
    ) {
      const faltam = Math.min(m.qtd - disponiveis.length, MAX_GERACAO);
      const criadas = await gerarEInserirQuestoes({
        userId: sessao.userId,
        materia: m.nome,
        qtd: faltam,
        concursoId,
      });
      rodadas++;
      if (criadas === 0) break;
      disponiveis = await buscar(m.nome, m.qtd);
    }

    if (disponiveis.length < m.qtd) {
      faltas.push({
        materia: m.nome,
        disponivel: disponiveis.length,
        pedido: m.qtd,
      });
    }
    for (const q of disponiveis) escolhidas.push({ id: q.id, materia: m.nome });
  }

  if (escolhidas.length === 0) {
    return NextResponse.json(
      {
        erro: "Não há questões no banco para as matérias escolhidas. Suba provas antigas primeiro.",
        faltas,
      },
      { status: 409 }
    );
  }

  // Embaralha a ordem das questões
  for (let i = escolhidas.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [escolhidas[i], escolhidas[j]] = [escolhidas[j], escolhidas[i]];
  }

  const titulo =
    (body.titulo ?? "").trim() ||
    `Simulado — ${escolhidas.length} questões`;

  const simulado = await queryOne<{ id: string }>`
    INSERT INTO simulados (user_id, concurso_id, titulo, tempo_min)
    VALUES (${sessao.userId}, ${concursoId}::uuid, ${titulo}, ${tempoMin})
    RETURNING id`;
  if (!simulado) {
    return NextResponse.json({ erro: "Erro ao criar simulado." }, { status: 500 });
  }

  for (let i = 0; i < escolhidas.length; i++) {
    await query`
      INSERT INTO simulado_questoes (simulado_id, questao_id, ordem)
      VALUES (${simulado.id}, ${escolhidas[i].id}, ${i + 1})`;
  }

  return NextResponse.json({
    ok: true,
    id: simulado.id,
    qtdQuestoes: escolhidas.length,
    incompleto: faltas.length > 0,
    faltas,
  });
}
