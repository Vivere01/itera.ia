import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";

/** GET /api/questoes?materia=&concurso= → banco do usuário */
export async function GET(req: NextRequest) {
  const sessao = await exigirSessao();
  const { searchParams } = new URL(req.url);
  const materia = searchParams.get("materia");
  const concurso = searchParams.get("concurso");

  const rows = await query`
    SELECT id, materia, enunciado, alt_a, alt_b, alt_c, alt_d, alt_e,
           gabarito, formato, comentario, fonte, concurso_id, criado_em
    FROM questoes
    WHERE user_id = ${sessao.userId}
      AND (${materia ?? null}::text IS NULL OR materia = ${materia ?? null})
      AND (${concurso ?? null}::text IS NULL OR concurso_id = ${concurso ?? null}::uuid)
    ORDER BY criado_em DESC
    LIMIT 500`;
  return NextResponse.json(rows);
}

/** POST /api/questoes — cadastro manual de uma questão */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const enunciado = String(body.enunciado ?? "").trim();
  const formato = String(body.formato ?? "multipla").trim() || "multipla";
  const materia = String(body.materia ?? "Geral").trim() || "Geral";
  let altA = String(body.alt_a ?? "").trim();
  let altB = String(body.alt_b ?? "").trim();
  let gabarito = String(body.gabarito ?? "").trim().toUpperCase();

  if (formato === "certo_errado") {
    if (!enunciado) {
      return NextResponse.json({ erro: "Enunciado é obrigatório." }, { status: 400 });
    }
    if (["C", "CERTO", "V", "VERDADEIRO"].includes(gabarito)) gabarito = "A";
    else if (["E", "ERRADO", "F", "FALSO"].includes(gabarito)) gabarito = "B";
    if (!["A", "B"].includes(gabarito)) {
      return NextResponse.json({ erro: "Gabarito Certo/Errado inválido." }, { status: 400 });
    }
    altA = "Certo";
    altB = "Errado";
  } else if (formato === "multipla") {
    if (!enunciado || !altA || !altB) {
      return NextResponse.json(
        { erro: "Enunciado e alternativas A e B são obrigatórios." },
        { status: 400 }
      );
    }
    if (!["A", "B", "C", "D", "E"].includes(gabarito)) {
      return NextResponse.json({ erro: "Gabarito inválido (A–E)." }, { status: 400 });
    }
  } else {
    return NextResponse.json({ erro: "Formato inválido." }, { status: 400 });
  }

  const linha = await queryOne<{ id: string }>`
    INSERT INTO questoes
      (user_id, concurso_id, materia, enunciado, alt_a, alt_b, alt_c, alt_d, alt_e, gabarito, formato, comentario, fonte)
    VALUES (${sessao.userId},
            ${body.concurso_id ? String(body.concurso_id) : null}::uuid,
            ${materia}, ${enunciado}, ${altA}, ${altB},
            ${formato === "certo_errado" ? null : body.alt_c ? String(body.alt_c) : null},
            ${formato === "certo_errado" ? null : body.alt_d ? String(body.alt_d) : null},
            ${formato === "certo_errado" ? null : body.alt_e ? String(body.alt_e) : null},
            ${gabarito}, ${formato},
            ${body.comentario ? String(body.comentario) : null},
            ${body.fonte ? String(body.fonte) : null})
    RETURNING id`;

  return NextResponse.json({ ok: true, id: linha?.id });
}
