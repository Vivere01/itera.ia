import { NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";

/**
 * GET /api/cerebro → dados do "Cérebro Graft" do usuário:
 * nós = matérias, sinapses = desempenho/progresso entre elas.
 */
export async function GET() {
  const sessao = await exigirSessao();

  // Desempenho histórico por matéria (de todas as tentativas).
  // As revisões pendentes vêm de um LEFT JOIN agregado por matéria —
  // um subselect correlacionado com q.id quebraria no GROUP BY.
  const materias = await query<{
    materia: string;
    total_questoes: number;
    acertos: number;
    erros: number;
    revisoes_pendentes: number;
  }>`
    SELECT
      q.materia,
      count(*)::int AS total_questoes,
      count(*) FILTER (WHERE tr.correta)::int AS acertos,
      count(*) FILTER (WHERE tr.resposta IS NOT NULL AND NOT tr.correta)::int AS erros,
      coalesce(rv.revisoes, 0)::int AS revisoes_pendentes
    FROM tentativa_respostas tr
    JOIN questoes q ON q.id = tr.questao_id
    JOIN tentativas t ON t.id = tr.tentativa_id
    LEFT JOIN (
      SELECT q2.materia, count(*)::int AS revisoes
      FROM revisoes r
      JOIN questoes q2 ON q2.id = r.questao_id
      WHERE r.user_id = ${sessao.userId}
        AND r.proxima_em <= now() + interval '3 days'
      GROUP BY q2.materia
    ) rv ON rv.materia = q.materia
    WHERE t.user_id = ${sessao.userId}
    GROUP BY q.materia, rv.revisoes
    ORDER BY total_questoes DESC`;

  // Matérias do banco sem tentativa ainda (nós "dormindo")
  const semTentativa = await query<{ materia: string; total: number }>`
    SELECT materia, count(*)::int AS total
    FROM questoes
    WHERE user_id = ${sessao.userId}
      AND materia NOT IN (
        SELECT q.materia FROM tentativa_respostas tr
        JOIN questoes q ON q.id = tr.questao_id
        JOIN tentativas t ON t.id = tr.tentativa_id
        WHERE t.user_id = ${sessao.userId}
      )
    GROUP BY materia`;

  const totalAcertos = materias.reduce((a, m) => a + m.acertos, 0);
  const totalTentativas = materias.reduce((a, m) => a + m.acertos + m.erros, 0);
  const notaGeral =
    totalTentativas > 0 ? Math.round((totalAcertos / totalTentativas) * 100) : 0;

  return NextResponse.json({
    notaGeral,
    totalQuestoesRespondidas: totalTentativas,
    nós: [
      ...materias.map((m) => ({
        materia: m.materia,
        questoes: m.total_questoes + m.revisoes_pendentes,
        acertos: m.acertos,
        erros: m.erros,
        revisoes: m.revisoes_pendentes,
        status: "ativo" as const,
      })),
      ...semTentativa.map((m) => ({
        materia: m.materia,
        questoes: m.total,
        acertos: 0,
        erros: 0,
        revisoes: 0,
        status: "dormindo" as const,
      })),
    ],
  });
}
