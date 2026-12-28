import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query, queryOne } from "@/lib/db";
import { ehCategoriaAutopsia } from "@/lib/autopsia";

type Params = { params: Promise<{ id: string }> };

/**
 * POST /api/tentativas/[id]/autopsia — grava a categoria FINAL da
 * Autópsia do Erro escolhida pelo usuário.
 *
 * Body: { questaoId: string, categoria: "atencao"|"conhecimento"|"interpretacao"|"tempo" }
 *
 * A sugestão da IA (se houver) é preservada para comparação; só a
 * categoria final muda. Vale apenas para questões erradas/em branco.
 */
export async function POST(req: NextRequest, { params }: Params) {
  const sessao = await exigirSessao();
  const { id } = await params;

  let body: {
    questaoId?: string;
    categoria?: string;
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

  const questaoId = String(body.questaoId ?? "");
  if (!questaoId) {
    return NextResponse.json(
      { erro: "Informe a questão." },
      { status: 400 }
    );
  }
  if (!ehCategoriaAutopsia(body.categoria)) {
    return NextResponse.json(
      { erro: "Categoria inválida para a autópsia do erro." },
      { status: 400 }
    );
  }
  const categoria = body.categoria;

  const resposta = await queryOne<{ correta: boolean }>`
    SELECT tr.correta
    FROM tentativa_respostas tr
    JOIN tentativas t ON t.id = tr.tentativa_id
    WHERE tr.tentativa_id = ${id}
      AND tr.questao_id = ${questaoId}
      AND t.user_id = ${sessao.userId}`;

  if (!resposta) {
    return NextResponse.json(
      { erro: "Questão não encontrada nesta tentativa." },
      { status: 404 }
    );
  }
  if (resposta.correta) {
    return NextResponse.json(
      { erro: "A autópsia do erro vale só para questões erradas ou em branco." },
      { status: 400 }
    );
  }

  await query`
    INSERT INTO autopsias_erro (tentativa_id, questao_id, categoria, sabia_conteudo, percebeu_comando, estava_corrido)
    VALUES (${id}, ${questaoId}, ${categoria}, ${autorrelato.sabiaConteudo}, ${autorrelato.percebeuComando}, ${autorrelato.estavaCorrido})
    ON CONFLICT (tentativa_id, questao_id) DO UPDATE SET
      categoria = EXCLUDED.categoria,
      sabia_conteudo = coalesce(EXCLUDED.sabia_conteudo, autopsias_erro.sabia_conteudo),
      percebeu_comando = coalesce(EXCLUDED.percebeu_comando, autopsias_erro.percebeu_comando),
      estava_corrido = coalesce(EXCLUDED.estava_corrido, autopsias_erro.estava_corrido),
      atualizado_em = now()`;

  return NextResponse.json({ ok: true, questaoId, categoria });
}
