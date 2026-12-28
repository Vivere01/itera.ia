import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";

/**
 * POST /api/provas/upload-finalizar — remonta o arquivo fatiado (ver
 * upload-chunk), extrai o texto e apaga os pedaços. Mesmo formato de
 * resposta de /api/provas/extract: { texto, nome, paginas?, aviso? }.
 *
 * Body: { uploadId: string(uuid), nome?: string }
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BYTES = 60 * 1024 * 1024; // 60 MB (60 pedaços de ~1,2 MB)

function decodeTexto(buffer: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    try {
      return new TextDecoder("windows-1252").decode(buffer);
    } catch {
      return buffer.toString("latin1");
    }
  }
}

export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: { uploadId?: string; nome?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const uploadId = String(body.uploadId ?? "");
  if (!UUID_RE.test(uploadId)) {
    return NextResponse.json({ erro: "Identificador de upload inválido." }, { status: 400 });
  }
  const nome = String(body.nome ?? "arquivo").slice(0, 200);

  try {
    const partes = await query<{ parte: number; total: number; dados: string }>`
      SELECT parte, total, dados FROM uploads_temp
      WHERE user_id = ${sessao.userId} AND upload_id = ${uploadId}
      ORDER BY parte ASC`;

    if (partes.length === 0) {
      return NextResponse.json(
        { erro: "Nenhum pedaço encontrado para este upload. Envie o arquivo novamente." },
        { status: 404 }
      );
    }
    const total = partes[0].total;
    if (partes.length !== total || partes.some((p, i) => p.parte !== i)) {
      return NextResponse.json(
        { erro: `Upload incompleto (${partes.length} de ${total} pedaços). Envie o arquivo novamente.` },
        { status: 422 }
      );
    }

    const buffer = Buffer.concat(partes.map((p) => Buffer.from(p.dados, "base64")));
    if (buffer.length === 0 || buffer.length > MAX_BYTES) {
      return NextResponse.json({ erro: "Arquivo inválido ou grande demais." }, { status: 400 });
    }

    const assinatura = buffer.subarray(0, 5).toString("latin1");
    const ext = (nome.split(".").pop() ?? "").toLowerCase();
    let textoLimpo = "";
    let totalPages: number | undefined;

    if (ext === "pdf" || assinatura.startsWith("%PDF")) {
      const { extractText } = await import("unpdf");
      const bytes = new Uint8Array(buffer);
      try {
        const r = await extractText(bytes, { mergePages: true });
        textoLimpo = String(r.text ?? "");
        totalPages = r.totalPages;
      } catch {
        const paginas = await extractText(bytes, { mergePages: false });
        const arr = Array.isArray(paginas.text) ? paginas.text : [paginas.text];
        textoLimpo = arr.filter(Boolean).join("\n");
        totalPages = paginas.totalPages;
      }
    } else {
      textoLimpo = decodeTexto(buffer);
    }

    const limpo = textoLimpo.replace(/\r\n?/g, "\n").replace(/\uFEFF/g, "").trim();
    if (!limpo) {
      return NextResponse.json(
        {
          erro:
            "Não consegui extrair texto desse arquivo (parece ser digitalizado/imagem). " +
            "Salve a prova como .txt ou cole o texto manualmente.",
        },
        { status: 422 }
      );
    }

    const marcadoresA = limpo
      .split("\n")
      .filter((l) => /^\s*(?:\(\s*A\s*\)|A\s*[).\-–:]\s|Alternativa\s+A\b)/i.test(l)).length;
    const aviso =
      totalPages && totalPages >= 3 && marcadoresA === 0
        ? "Texto extraído, mas nenhuma alternativa (A) foi encontrada — se o PDF for digitalizado/imagem, as questões não serão reconhecidas na importação."
        : undefined;

    return NextResponse.json({
      texto: limpo,
      nome,
      ...(totalPages ? { paginas: totalPages } : {}),
      ...(aviso ? { aviso } : {}),
    });
  } catch (e) {
    console.error("[provas/upload-finalizar]", e);
    return NextResponse.json(
      {
        erro:
          "Não consegui ler esse arquivo (PDF protegido ou com estrutura incompatível). " +
          "Tente baixar a prova novamente do site da banca, salvar como .txt ou colar o texto manualmente.",
      },
      { status: 422 }
    );
  } finally {
    await query`DELETE FROM uploads_temp WHERE user_id = ${sessao.userId} AND upload_id = ${uploadId}`;
  }
}
