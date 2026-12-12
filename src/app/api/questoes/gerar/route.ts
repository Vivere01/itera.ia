import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  gerarEInserirQuestoes,
  geracaoDisponivel,
  MAX_GERACAO,
} from "@/lib/gerar-questoes";

// Geração pode levar dezenas de segundos (chamada única à IA).
export const maxDuration = 180;

/**
 * POST /api/questoes/gerar — cria questões novas NO ESTILO das questões
 * já importadas do usuário (prova antiga em PDF/texto).
 *
 * Body: { materia: string, qtd?: number, concurso_id?: string|null }
 *
 * As questões importadas viram exemplares de estilo; a IA produz novas
 * seguindo o mesmo padrão de enunciado e já entra no banco (fonte:
 * "IA — no estilo de ..."). Usado pelo banco e pelo preenchimento de
 * lacunas na criação de simulados.
 */
export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: { materia?: string; qtd?: number; concurso_id?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const materia = String(body.materia ?? "").trim();
  if (!materia) {
    return NextResponse.json(
      { erro: "Informe a matéria das questões a gerar." },
      { status: 400 }
    );
  }

  const qtd = Math.max(
    1,
    Math.min(MAX_GERACAO, Math.round(Number(body.qtd) || 5))
  );

  const concursoId =
    typeof body.concurso_id === "string" && body.concurso_id
      ? body.concurso_id
      : null;

  // Precisa de exemplares reais do banco para usar como modelo.
  const exemplares = await query<{ n: string }>`
    SELECT count(*)::text AS n FROM questoes
    WHERE user_id = ${sessao.userId} AND materia = ${materia}`;
  if (Number(exemplares[0]?.n ?? 0) === 0) {
    return NextResponse.json(
      {
        erro:
          "Não há questões dessa matéria no banco para servir de modelo. Importe uma prova antiga primeiro.",
      },
      { status: 409 }
    );
  }

  if (!geracaoDisponivel()) {
    return NextResponse.json(
      { erro: "A geração de questões não está disponível no momento." },
      { status: 503 }
    );
  }

  const inseridas = await gerarEInserirQuestoes({
    userId: sessao.userId,
    materia,
    qtd,
    concursoId,
  });

  if (inseridas === 0) {
    return NextResponse.json(
      { erro: "Não foi possível gerar questões agora. Tente novamente." },
      { status: 502 }
    );
  }

  return NextResponse.json({ ok: true, inseridas, materia });
}
