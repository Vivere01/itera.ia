import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";
import { parseProva, classificarMateria } from "@/lib/prova";
import { iaDisponivel } from "@/lib/ia";
import { extrairQuestoesViaIA } from "@/lib/importar-ia";

// A extração via IA (quando as regras falham) pode levar minutos.
export const maxDuration = 300;

/**
 * POST /api/provas/upload — importa prova antiga em texto.
 *
 * Body: {
 *   texto: string,            // prova colada (enunciado + alternativas + gabarito)
 *   concurso_id?: string|null,
 *   materia?: string,         // matéria padrão (opcional)
 *   fonte?: string            // ex.: "TRT-SP 2022"
 * }
 *
 * Format aceito (flexível):
 *   QUESTÃO 12 (ou Q12 / 12.)
 *   Enunciado...
 *   A) alt   B) alt   C) alt   D) alt   E) alt
 *   Gabarito: C   (ou "Resposta: C", ou linha "GABARITO: 1-C 2-A ...")
 *
 * Classificação automática por matéria via palavras-chave quando
 * `materia` não é informada. Ver `src/lib/prova.ts`.
 *
 * Formatos suportados: múltipla escolha (A-E, A-D, com/sem gabarito) e
 * certo/errado C/E ou V/F (CEBRASPE/CESPE). Sem gabarito no arquivo, a
 * questão é importada com placeholder "X" e precisa do gabarito real
 * para correção.
 */

export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: {
    texto?: string;
    concurso_id?: string | null;
    materia?: string;
    fonte?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const texto = String(body.texto ?? "");
  if (texto.trim().length < 50) {
    return NextResponse.json(
      { erro: "Texto muito curto. Cole a prova inteira (mín. 50 caracteres)." },
      { status: 400 }
    );
  }

  let questoes = parseProva(texto);
  let metodoImportacao: "regras" | "ia" = "regras";
  // Diagnóstico de rendimento: quantas alternativas "A" o texto parece ter
  // vs. quantas questões o parser reconheceu. Fica no log do servidor para
  // caçarmos formatos novos de banca antes que virem reclamação.
  const marcadoresA = texto
    .split("\n")
    .filter((l) => /^\s*(?:\(\s*A\s*\)|A\s*[).\-–:]\s|Alternativa\s+A\b)/i.test(l)).length;
  const rendimentoBaixo =
    questoes.length === 0 || (marcadoresA >= 6 && questoes.length < marcadoresA / 2);
  if (questoes.length === 0 || questoes.length < Math.max(2, marcadoresA / 3)) {
    console.warn("[provas/upload] rendimento baixo", {
      caracteres: texto.length,
      marcadoresA,
      questoes: questoes.length,
      fonte: String(body.fonte ?? "").slice(0, 80),
    });
  }
  // Cascata: formato que as regras não reconhecem escala para a IA montar
  // as questões — o usuário não precisa mais esperar uma correção manual.
  if (rendimentoBaixo && iaDisponivel()) {
    try {
      const viaIa = await extrairQuestoesViaIA(texto, sessao.userId);
      if (viaIa.length > questoes.length) {
        questoes = viaIa;
        metodoImportacao = "ia";
      }
    } catch (e) {
      console.error("[provas/upload] extração via IA falhou:", e);
    }
  }
  if (questoes.length === 0) {
    return NextResponse.json(
      {
        erro:
          "Nenhuma questão reconhecida nesse texto. Suportamos múltipla escolha A–E/A–D e Certo/Errado (C/E ou V/F). " +
          "Se o PDF for digitalizado (só imagem), extraia o texto antes (OCR) ou cole o texto da prova manualmente.",
      },
      { status: 422 }
    );
  }
  const avisoRendimento =
    marcadoresA >= 10 && questoes.length < marcadoresA / 2
      ? `Reconhecemos ${questoes.length} questões, mas o texto parece ter cerca de ${marcadoresA} — confira antes de simular; o restante pode estar em formato não reconhecido.`
      : undefined;

  const materiaPadrao = String(body.materia ?? "").trim();
  const fonte = String(body.fonte ?? "").trim() || null;
  const concursoId =
    typeof body.concurso_id === "string" && body.concurso_id
      ? body.concurso_id
      : null;

  let inseridas = 0;
  let duplicadas = 0;
  let ignoradas = 0;
  const porMateria = new Map<string, number>();

  for (const q of questoes) {
    // Tolerância a erro por questão: uma linha ruim NÃO pode derrubar a
    // importação inteira (era o comportamento anterior — tudo ou nada).
    try {
      if (q.enunciado.trim().length < 10 || !q.alternativas.A || !q.alternativas.B) {
        ignoradas++;
        continue;
      }
      // Matéria: a da seção da prova (declarada pela banca) tem prioridade
      // sobre a heurística de palavras-chave, que erra em conteúdos
      // técnicos específicos (aí inventava Informática/Direito Civil etc.).
      const materia =
        materiaPadrao ||
        q.materia ||
        classificarMateria(`${q.enunciado} ${fonte ?? ""}`);
      const fonteQ = fonte ? `${fonte} — Q${q.numero}` : `Q${q.numero}`;

      // Reimportar o mesmo arquivo (ou clique duplicado) não duplica o banco.
      const jaExiste = await query<{ id: string }>`
        SELECT id FROM questoes
        WHERE user_id = ${sessao.userId} AND fonte = ${fonteQ} AND enunciado = ${q.enunciado}
        LIMIT 1`;
      if (jaExiste.length > 0) {
        duplicadas++;
        continue;
      }

      await query`
        INSERT INTO questoes
          (user_id, concurso_id, materia, enunciado, alt_a, alt_b, alt_c, alt_d, alt_e, gabarito, formato, fonte)
        VALUES (
          ${sessao.userId},
          ${concursoId}::uuid,
          ${materia},
          ${q.enunciado},
          ${q.alternativas.A ?? ""},
          ${q.alternativas.B ?? ""},
          ${q.alternativas.C ?? null},
          ${q.alternativas.D ?? null},
          ${q.alternativas.E ?? null},
          ${q.gabarito ?? "X"},
          ${q.formato},
          ${fonteQ}
        )`;

      inseridas++;
      porMateria.set(materia, (porMateria.get(materia) ?? 0) + 1);
    } catch (e) {
      console.error("[provas/upload] questão ignorada", q.numero, e);
      ignoradas++;
    }
  }

  if (inseridas === 0 && duplicadas === 0) {
    return NextResponse.json(
      {
        erro: `Nenhuma questão pôde ser salva (${ignoradas} reconhecidas, mas inválidas para o banco). Confira o texto e tente importar novamente.`,
        totalLidas: questoes.length,
      },
      { status: 422 }
    );
  }

  return NextResponse.json({
    ok: true,
    inseridas,
    duplicadas,
    ignoradas,
    metodo: metodoImportacao,
    totalLidas: questoes.length,
    ...(avisoRendimento ? { aviso: avisoRendimento } : {}),
    porMateria: [...porMateria.entries()].map(([nome, qtd]) => ({ nome, qtd })),
  });
}
