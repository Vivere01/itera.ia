import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

type Params = { params: Promise<{ id: string }> };

/** GET /api/simulados/[id] → prova SEM o gabarito (o cliente nunca vê a resposta) */
export async function GET(_req: NextRequest, { params }: Params) {
  const sessao = await exigirSessao();
  const { id } = await params;

  const simulado = await queryOne<{
    id: string;
    titulo: string;
    tempo_min: number;
    status: string;
    concurso_id: string | null;
    banca: string | null;
    concurso_nome: string | null;
    cargo: string | null;
  }>`
    SELECT s.id, s.titulo, s.tempo_min, s.status, s.concurso_id,
           c.banca, c.nome AS concurso_nome, c.cargo
    FROM simulados s
    LEFT JOIN concursos c ON c.id = s.concurso_id
    WHERE s.id = ${id} AND s.user_id = ${sessao.userId}`;
  if (!simulado) {
    return NextResponse.json({ erro: "Simulado não encontrado." }, { status: 404 });
  }

  // Já entregue? → devolve o resultado em vez da prova
  const tentativa = await queryOne<{ id: string }>`
    SELECT id FROM tentativas
    WHERE simulado_id = ${id} AND user_id = ${sessao.userId}
      AND entregue_em IS NOT NULL
    ORDER BY entregue_em DESC LIMIT 1`;
  if (tentativa) {
    return NextResponse.json({ status: "concluido", tentativaId: tentativa.id });
  }

  const questoes = await query<{
    ordem: number;
    id: string;
    materia: string;
    enunciado: string;
    alt_a: string;
    alt_b: string;
    alt_c: string | null;
    alt_d: string | null;
    alt_e: string | null;
    formato: string | null;
    fonte: string | null;
  }>`
    SELECT sq.ordem, q.id, q.materia, q.enunciado,
           q.alt_a, q.alt_b, q.alt_c, q.alt_d, q.alt_e, q.formato, q.fonte
    FROM simulado_questoes sq
    JOIN questoes q ON q.id = sq.questao_id
    WHERE sq.simulado_id = ${id}
    ORDER BY sq.ordem`;

  return NextResponse.json({
    status: "pendente",
    simulado,
    questoes: questoes.map((q) => ({
      ordem: q.ordem,
      id: q.id,
      materia: q.materia,
      enunciado: q.enunciado,
      alternativas: [
        { letra: "A", texto: q.alt_a },
        { letra: "B", texto: q.alt_b },
        ...(q.alt_c ? [{ letra: "C", texto: q.alt_c }] : []),
        ...(q.alt_d ? [{ letra: "D", texto: q.alt_d }] : []),
        ...(q.alt_e ? [{ letra: "E", texto: q.alt_e }] : []),
      ],
      formato: q.formato === "certo_errado" ? "certo_errado" : "multipla",
      fonte: q.fonte,
    })),
  });
}

/**
 * POST /api/simulados/[id] — entrega → CORREÇÃO AUTOMÁTICA.
 * Body: {
 *   respostas: { [questaoId]: "A"|"B"|...|null },
 *   tempos?: { [questaoId]: segundos gastos na questão }  // p/ Autópsia do Erro
 * }
 */
export async function POST(req: NextRequest, { params }: Params) {
  const sessao = await exigirSessao();
  const { id } = await params;

  const simulado = await queryOne<{ id: string; titulo: string }>`
    SELECT id, titulo FROM simulados
    WHERE id = ${id} AND user_id = ${sessao.userId}`;
  if (!simulado) {
    return NextResponse.json({ erro: "Simulado não encontrado." }, { status: 404 });
  }

  let respostas: Record<string, string | null>;
  let temposBrutos: Record<string, unknown> = {};
  try {
    const body = await req.json();
    respostas = body?.respostas ?? {};
    if (body?.tempos && typeof body.tempos === "object") {
      temposBrutos = body.tempos;
    }
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  // Segundos por questão (limitados e saneados) — só para diagnóstico.
  const tempos = new Map<string, number>();
  for (const [qid, seg] of Object.entries(temposBrutos)) {
    const n = Math.round(Number(seg));
    if (Number.isFinite(n) && n > 0) tempos.set(qid, Math.min(n, 21600));
  }

  // Gabarito real (só no servidor)
  const gabaritos = await query<{ id: string; gabarito: string; materia: string; formato: string }>`
    SELECT q.id, q.gabarito, q.materia, q.formato
    FROM simulado_questoes sq
    JOIN questoes q ON q.id = sq.questao_id
    WHERE sq.simulado_id = ${id}`;
  if (gabaritos.length === 0) {
    return NextResponse.json({ erro: "Simulado sem questões." }, { status: 400 });
  }

  let acertos = 0;
  let erros = 0;
  let brancos = 0;
  const porMateria = new Map<string, { acertos: number; total: number }>();

  type Linha = {
    questao_id: string;
    resposta: string | null;
    correta: boolean;
    tempo_segundos: number | null;
  };
  const linhas: Linha[] = [];

  for (const g of gabaritos) {
    const respostaRaw = respostas[g.id];
    const resposta =
      typeof respostaRaw === "string" ? respostaRaw.trim().toUpperCase() : null;
    const permitidas =
      g.formato === "certo_errado" ? ["A", "B"] : ["A", "B", "C", "D", "E"];
    const valida = !!resposta && permitidas.includes(resposta);
    const correta = valida && g.gabarito !== "X" && resposta === g.gabarito;

    if (!valida) brancos++;
    else if (correta) acertos++;
    else erros++;

    const stat = porMateria.get(g.materia) ?? { acertos: 0, total: 0 };
    stat.total++;
    if (correta) stat.acertos++;
    porMateria.set(g.materia, stat);

    linhas.push({
      questao_id: g.id,
      resposta: valida ? resposta : null,
      correta,
      tempo_segundos: tempos.get(g.id) ?? null,
    });
  }

  const total = gabaritos.length;
  const nota = Math.round((acertos / total) * 10000) / 100;

  // ── Persistência: tentativa + respostas + estatísticas ──────
  const tentativa = await queryOne<{ id: string }>`
    INSERT INTO tentativas (simulado_id, user_id, entregue_em, acertos, erros, brancos, nota)
    VALUES (${id}, ${sessao.userId}, now(), ${acertos}, ${erros}, ${brancos}, ${nota})
    RETURNING id`;
  if (!tentativa) {
    return NextResponse.json({ erro: "Erro ao registrar tentativa." }, { status: 500 });
  }

  for (const l of linhas) {
    await query`
      INSERT INTO tentativa_respostas (tentativa_id, questao_id, resposta, correta, tempo_segundos)
      VALUES (${tentativa.id}, ${l.questao_id}, ${l.resposta}, ${l.correta}, ${l.tempo_segundos})`;
  }

  await query`
    UPDATE simulados SET status = 'concluido' WHERE id = ${id}`;

  // Revisão espaçada: erros voltam em 1 dia, acertos vão para o próximo intervalo
  for (const l of linhas) {
    if (l.correta) {
      await query`
        INSERT INTO revisoes (user_id, questao_id, proxima_em, intervalo_dias)
        VALUES (${sessao.userId}, ${l.questao_id},
                now() + interval '3 days', 3)
        ON CONFLICT (user_id, questao_id) DO UPDATE SET
          proxima_em = now() + interval '3 days',
          intervalo_dias = 3`;
    } else {
      await query`
        INSERT INTO revisoes (user_id, questao_id, proxima_em, intervalo_dias)
        VALUES (${sessao.userId}, ${l.questao_id}, now() + interval '1 day', 1)
        ON CONFLICT (user_id, questao_id) DO UPDATE SET
          proxima_em = now() + interval '1 day',
          intervalo_dias = 1`;
    }
  }

  return NextResponse.json({
    ok: true,
    tentativaId: tentativa.id,
    resultado: {
      total,
      acertos,
      erros,
      brancos,
      nota,
      porMateria: [...porMateria.entries()].map(([materia, s]) => ({
        materia,
        acertos: s.acertos,
        total: s.total,
        pct: Math.round((s.acertos / s.total) * 100),
      })),
    },
  });
}
