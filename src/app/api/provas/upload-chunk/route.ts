import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";

/**
 * POST /api/provas/upload-chunk — recebe um pedaço (base64) de um arquivo
 * grande de prova. Arquivos acima de ~4,5 MB estouram o limite de corpo da
 * plataforma num POST único; fatiar no cliente contorna isso. Os pedaços
 * ficam em `uploads_temp` até `/api/provas/upload-finalizar` remontar,
 * extrair o texto e apagar tudo.
 *
 * Body: { uploadId: string(uuid), parte: number, total: number, dadosB64: string }
 */

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_PARTES = 60;
const MAX_B64 = 1_600_000; // ~1,2 MB de arquivo por pedaço

export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();

  let body: { uploadId?: string; parte?: number; total?: number; dadosB64?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const uploadId = String(body.uploadId ?? "");
  const parte = Number(body.parte);
  const total = Number(body.total);
  const dadosB64 = String(body.dadosB64 ?? "");
  if (!UUID_RE.test(uploadId)) {
    return NextResponse.json({ erro: "Identificador de upload inválido." }, { status: 400 });
  }
  if (!Number.isInteger(parte) || parte < 0 || !Number.isInteger(total) || total < 1 || total > MAX_PARTES || parte >= total) {
    return NextResponse.json({ erro: "Fatiamento inválido." }, { status: 400 });
  }
  if (!dadosB64 || dadosB64.length > MAX_B64) {
    return NextResponse.json({ erro: "Pedaço inválido ou grande demais." }, { status: 400 });
  }

  // Limpeza preguiçosa de uploads abandonados (>2h) do próprio usuário.
  await query`DELETE FROM uploads_temp WHERE user_id = ${sessao.userId} AND criado_em < now() - interval '2 hours'`;

  await query`
    INSERT INTO uploads_temp (user_id, upload_id, parte, total, dados)
    VALUES (${sessao.userId}, ${uploadId}, ${parte}, ${total}, ${dadosB64})
    ON CONFLICT (user_id, upload_id, parte)
    DO UPDATE SET dados = EXCLUDED.dados, total = EXCLUDED.total, criado_em = now()`;

  return NextResponse.json({ ok: true, parte, recebidas: parte + 1, total });
}
