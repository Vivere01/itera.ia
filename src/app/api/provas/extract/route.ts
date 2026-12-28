import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";

/**
 * POST /api/provas/extract — recebe um arquivo (.txt / .pdf) e devolve o
 * texto extraído, para o usuário revisar antes de importar no banco.
 *
 * Body: multipart/form-data com o campo `arquivo`
 * Resp: { texto: string, nome: string, paginas?: number }
 *
 * Formatos: .txt .md .csv (texto puro) e .pdf (extração com unpdf).
 * PDFs digitalizados (só imagem) não têm texto — respondemos 422.
 */

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const TEXTO_EXT = ["txt", "text", "md", "csv", "log"];

export async function POST(req: NextRequest) {
  await exigirSessao();

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json(
      { erro: "Envie o arquivo como multipart/form-data." },
      { status: 400 }
    );
  }

  const arquivo = form.get("arquivo");
  if (!(arquivo instanceof File)) {
    return NextResponse.json({ erro: "Nenhum arquivo recebido." }, { status: 400 });
  }
  if (arquivo.size === 0) {
    return NextResponse.json({ erro: "O arquivo está vazio." }, { status: 400 });
  }
  if (arquivo.size > MAX_BYTES) {
    return NextResponse.json({ erro: "Arquivo muito grande (máx. 8 MB)." }, { status: 413 });
  }

  const nome = arquivo.name || "arquivo";
  const ext = (nome.split(".").pop() ?? "").toLowerCase();
  const buffer = Buffer.from(await arquivo.arrayBuffer());
  const assinatura = buffer.subarray(0, 5).toString("latin1");

  try {
    // PDF — detecta pela extensão ou pela assinatura %PDF-
    if (ext === "pdf" || assinatura.startsWith("%PDF")) {
      const { extractText } = await import("unpdf");
      const bytes = new Uint8Array(buffer);
      let text: unknown;
      let totalPages = 0;
      try {
        ({ text, totalPages } = await extractText(bytes, { mergePages: true }));
      } catch {
        // PDFs de bancas/sites antigos às vezes têm estrutura inválida para
        // o extrator mesclado; página a página costuma recuperar o texto.
        const paginas = await extractText(bytes, { mergePages: false });
        const arr = Array.isArray(paginas.text) ? paginas.text : [paginas.text];
        text = arr.filter(Boolean).join("\n");
        totalPages = paginas.totalPages;
      }
      const limpo = String(text ?? "")
        .replace(/\r\n?/g, "\n")
        .replace(/\uFEFF/g, "")
        .trim();

      if (!limpo) {
        return NextResponse.json(
          {
            erro:
              "Não consegui extrair texto desse PDF (parece ser digitalizado/imagem). " +
              "Salve a prova como .txt ou cole o texto manualmente.",
          },
          { status: 422 }
        );
      }
      const marcadoresA = limpo
        .split("\n")
        .filter((l) => /^\s*(?:\(\s*A\s*\)|A\s*[).\-–])/.test(l)).length;
      const aviso =
        totalPages >= 3 && marcadoresA === 0
          ? "Texto extraído, mas nenhuma alternativa (A) foi encontrada — se o PDF for digitalizado/imagem, as questões não serão reconhecidas na importação."
          : marcadoresA > 0 && marcadoresA < 3 && totalPages >= 3
            ? `Texto extraído com poucas alternativas reconhecíveis (~${marcadoresA}). Confira o texto antes de importar.`
            : undefined;
      return NextResponse.json({
        texto: limpo,
        nome,
        paginas: totalPages,
        ...(aviso ? { aviso } : {}),
      });
    }

    // Texto puro
    if (TEXTO_EXT.includes(ext) || ext === "") {
      const texto = decodeTexto(buffer)
        .replace(/\r\n?/g, "\n")
        .replace(/\uFEFF/g, "")
        .trim();

      if (!texto) {
        return NextResponse.json(
          { erro: "O arquivo não contém texto legível." },
          { status: 422 }
        );
      }
      return NextResponse.json({ texto, nome });
    }

    return NextResponse.json(
      { erro: `Formato ".${ext}" não suportado. Use .txt, .md ou .pdf.` },
      { status: 415 }
    );
  } catch (e) {
    console.error("[provas/extract]", e);
    return NextResponse.json(
      {
        erro:
          "Não consegui ler esse arquivo (PDF protegido ou com estrutura incompatível). " +
          "Tente baixar a prova novamente do site da banca, salvar como .txt ou colar o texto manualmente na importação.",
      },
      { status: 422 }
    );
  }
}

/**
 * UTF-8 com fallback para Windows-1252/Latin-1 — provas antigas costumam
 * vir em codificação antiga (ç, ã, acentos quebrados).
 */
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
