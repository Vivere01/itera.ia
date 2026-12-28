import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import type { ResolucaoConteudo } from "@/lib/resolucao";

type Params = { params: Promise<{ id: string }> };

/**
 * GET /api/tentativas/[id] → resultado completo da tentativa
 * (nota, acertos/erros/brancos, desempenho por matéria e revisão questão a questão).
 */
export async function GET(_req: NextRequest, { params }: Params) {
  const sessao = await exigirSessao();
  const { id } = await params;

  const tentativa = await queryOne<{
    id: string;
    simulado_id: string;
    acertos: number;
    erros: number;
    brancos: number;
    nota: number;
    entregue_em: string;
    titulo: string;
    tempo_min: number;
    banca: string | null;
    concurso_nome: string | null;
    cargo: string | null;
  }>`
    SELECT t.id, t.simulado_id, t.acertos, t.erros, t.brancos, t.nota,
           t.entregue_em::text, s.titulo, s.tempo_min,
           c.banca, c.nome AS concurso_nome, c.cargo
    FROM tentativas t
    JOIN simulados s ON s.id = t.simulado_id
    LEFT JOIN concursos c ON c.id = s.concurso_id
    WHERE t.id = ${id} AND t.user_id = ${sessao.userId}`;

  if (!tentativa) {
    return NextResponse.json({ erro: "Tentativa não encontrada." }, { status: 404 });
  }

  const questoes = await query<{
    ordem: number;
    questao_id: string;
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
  }>`
    SELECT sq.ordem, q.id AS questao_id, q.materia, q.enunciado,
           q.alt_a, q.alt_b, q.alt_c, q.alt_d, q.alt_e, q.gabarito, q.formato,
           tr.resposta, tr.correta, tr.tempo_segundos
    FROM simulado_questoes sq
    JOIN questoes q ON q.id = sq.questao_id
    LEFT JOIN tentativa_respostas tr
      ON tr.tentativa_id = ${id} AND tr.questao_id = q.id
    WHERE sq.simulado_id = ${tentativa.simulado_id}
    ORDER BY sq.ordem`;

  const porMateria = new Map<string, { acertos: number; total: number }>();
  for (const q of questoes) {
    const stat = porMateria.get(q.materia) ?? { acertos: 0, total: 0 };
    stat.total++;
    if (q.correta) stat.acertos++;
    porMateria.set(q.materia, stat);
  }

  // Autópsia do Erro já classificada nesta tentativa (se houver).
  const autopsias = await query<{
    questao_id: string;
    categoria: string | null;
    sugestao_ia: string | null;
    justificativa: string | null;
    sabia_conteudo: boolean | null;
    percebeu_comando: boolean | null;
    estava_corrido: boolean | null;
  }>`
    SELECT questao_id, categoria, sugestao_ia, justificativa,
           sabia_conteudo, percebeu_comando, estava_corrido
    FROM autopsias_erro
    WHERE tentativa_id = ${id}`;

  // Resoluções comentadas já geradas (cache) nesta tentativa.
  const resolucoes = await query<{
    questao_id: string;
    categoria: string | null;
    conteudo: ResolucaoConteudo;
  }>`
    SELECT questao_id, categoria, conteudo
    FROM resolucoes
    WHERE tentativa_id = ${id}`;

  return NextResponse.json({
    tentativa: {
      id: tentativa.id,
      titulo: tentativa.titulo,
      nota: tentativa.nota,
      acertos: tentativa.acertos,
      erros: tentativa.erros,
      brancos: tentativa.brancos,
      total: questoes.length,
      entregueEm: tentativa.entregue_em,
      tempoMin: tentativa.tempo_min,
      banca: tentativa.banca,
      concursoNome: tentativa.concurso_nome,
      cargo: tentativa.cargo,
    },
    porMateria: [...porMateria.entries()].map(([materia, s]) => ({
      materia,
      acertos: s.acertos,
      total: s.total,
      pct: Math.round((s.acertos / s.total) * 100),
    })),
    questoes: questoes.map((q) => ({
      ordem: q.ordem,
      questaoId: q.questao_id,
      materia: q.materia,
      enunciado: q.enunciado,
      alternativas: [
        { letra: "A", texto: q.alt_a },
        { letra: "B", texto: q.alt_b },
        ...(q.alt_c ? [{ letra: "C", texto: q.alt_c }] : []),
        ...(q.alt_d ? [{ letra: "D", texto: q.alt_d }] : []),
        ...(q.alt_e ? [{ letra: "E", texto: q.alt_e }] : []),
      ],
      gabarito: q.gabarito,
      formato: q.formato === "certo_errado" ? "certo_errado" : "multipla",
      resposta: q.resposta,
      correta: q.correta,
      tempoSegundos: q.tempo_segundos,
    })),
    autopsias: autopsias.map((a) => ({
      questaoId: a.questao_id,
      categoria: a.categoria,
      sugestaoIa: a.sugestao_ia,
      justificativa: a.justificativa,
      sabiaConteudo: a.sabia_conteudo,
      percebeuComando: a.percebeu_comando,
      estavaCorrido: a.estava_corrido,
    })),
    resolucoes: resolucoes.map((r) => ({
      questaoId: r.questao_id,
      categoria: r.categoria,
      conteudo: r.conteudo,
    })),
  });
}
