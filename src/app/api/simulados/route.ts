import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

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
 *   materias: { nome: string, qtd: number }[]  // quantidade por matéria
 * }
 * Seleciona questões do banco, embaralha e cria o simulado.
 */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: {
    titulo?: string;
    tempoMin?: number;
    concurso_id?: string | null;
    materias?: Array<{ nome: string; qtd: number }>;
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
      qtd: Math.max(1, Math.min(100, Math.round(Number(m?.qtd) || 0))),
    }))
    .filter((m) => m.nome && m.qtd > 0)
    .slice(0, 20);

  if (materias.length === 0) {
    return NextResponse.json(
      { erro: "Escolha ao menos uma matéria com quantidade de questões." },
      { status: 400 }
    );
  }

  // ── Busca questões disponíveis por matéria ──────────────────
  const escolhidas: Array<{ id: string; materia: string }> = [];
  const faltas: Array<{ materia: string; disponivel: number; pedido: number }> = [];

  for (const m of materias) {
    const disponiveis = await query<{ id: string }>`
      SELECT id FROM questoes
      WHERE user_id = ${sessao.userId} AND materia = ${m.nome}
      ORDER BY random()
      LIMIT ${m.qtd}`;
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

  const concursoId =
    typeof body.concurso_id === "string" && body.concurso_id
      ? body.concurso_id
      : null;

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
