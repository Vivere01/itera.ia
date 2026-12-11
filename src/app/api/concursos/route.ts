import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

/** GET /api/concursos → lista com contagem de questões por concurso */
export async function GET() {
  const sessao = await exigirSessao();
  const rows = await query`
    SELECT c.id, c.nome, c.banca, c.orgao, c.cargo, c.tempo_prova_min, c.criado_em,
           (SELECT count(*)::int FROM materias m WHERE m.concurso_id = c.id) AS qtd_materias,
           (SELECT count(*)::int FROM questoes q WHERE q.concurso_id = c.id) AS qtd_questoes
    FROM concursos c
    WHERE c.user_id = ${sessao.userId}
    ORDER BY c.criado_em DESC`;
  return NextResponse.json(rows);
}

/** POST /api/concursos — cria concurso alvo + matérias sugeridas */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: {
    nome?: string;
    banca?: string | null;
    orgao?: string | null;
    cargo?: string | null;
    tempoProvaMin?: number | null;
    edital?: string | null;
    materias?: string[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const nome = String(body.nome ?? "").trim();
  if (!nome) {
    return NextResponse.json({ erro: "Informe o nome do concurso." }, { status: 400 });
  }

  const tempo =
    typeof body.tempoProvaMin === "number" && body.tempoProvaMin > 0
      ? Math.round(body.tempoProvaMin)
      : null;

  const concurso = await queryOne<{ id: string }>`
    INSERT INTO concursos (user_id, nome, banca, orgao, cargo, tempo_prova_min, edital_text)
    VALUES (${sessao.userId}, ${nome}, ${body.banca ?? null}, ${body.orgao ?? null},
            ${body.cargo ?? null}, ${tempo}, ${body.edital ?? null})
    RETURNING id`;

  // Matérias vindas do edital (IA/heurística) ou informadas manualmente
  const materias = Array.isArray(body.materias)
    ? body.materias.map((m) => String(m).trim()).filter(Boolean).slice(0, 40)
    : [];

  if (concurso?.id && materias.length > 0) {
    for (const materia of materias) {
      await query`
        INSERT INTO materias (concurso_id, nome)
        VALUES (${concurso.id}, ${materia})
        ON CONFLICT (concurso_id, nome) DO NOTHING`;
    }
  }

  return NextResponse.json({ ok: true, id: concurso?.id });
}
