import { NextResponse } from "next/server";
import { redirect } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { ehAdmin } from "@/lib/admin";
import { rawQuery } from "@/lib/db";
import {
  AUTOPSIA_INFO,
  CATEGORIAS_AUTOPSIA,
  type CategoriaAutopsia,
} from "@/lib/autopsia";
import {
  DIFICULDADES_QUIZ,
  SITUACOES_QUIZ,
  TENTATIVAS_QUIZ,
} from "@/lib/quiz";

function csvCell(valor: unknown): string {
  const texto = String(valor ?? "");
  return `"${texto.replace(/"/g, '""')}"`;
}

export async function GET(req: Request) {
  const sessao = await exigirSessao();
  if (!(await ehAdmin(sessao.userId, sessao.email))) redirect("/app");

  const url = new URL(req.url);
  const periodo = url.searchParams.get("periodo") ?? "30d";
  const dias = periodo === "7d" ? 7 : periodo === "90d" ? 90 : periodo === "tudo" ? 0 : 30;
  const busca = (url.searchParams.get("leadQ") ?? "").trim().slice(0, 120).toLowerCase();
  const causa = (CATEGORIAS_AUTOPSIA as readonly string[]).includes(url.searchParams.get("causa") ?? "")
    ? url.searchParams.get("causa")
    : null;
  const dificuldade = DIFICULDADES_QUIZ.some((d) => d.id === url.searchParams.get("dificuldade"))
    ? url.searchParams.get("dificuldade")
    : null;
  const tentativas = TENTATIVAS_QUIZ.some((t) => t.id === url.searchParams.get("tentativas"))
    ? url.searchParams.get("tentativas")
    : null;

  const linhas = await rawQuery<any>(
    `SELECT nome, whatsapp, celular_normalizado, concurso_alvo, dificuldade, tentativas,
            causa_dominante, causa_secundaria, placar, respostas,
            utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid,
            consentimento, criado_em::text AS criado_em, atualizado_em::text AS atualizado_em
     FROM leads_quiz
     WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
       AND ($2 = '' OR lower(nome) LIKE $2 OR lower(coalesce(whatsapp,'')) LIKE $2 OR lower(coalesce(celular_normalizado,'')) LIKE $2 OR lower(coalesce(concurso_alvo,'')) LIKE $2)
       AND ($3::text IS NULL OR causa_dominante = $3)
       AND ($4::text IS NULL OR dificuldade = $4)
       AND ($5::text IS NULL OR tentativas = $5)
     ORDER BY criado_em DESC
     LIMIT 5000`,
    [dias, busca ? `%${busca}%` : "", causa, dificuldade, tentativas]
  );

  const rotuloCausa = (valor: string | null | undefined) =>
    valor && (CATEGORIAS_AUTOPSIA as readonly string[]).includes(valor)
      ? AUTOPSIA_INFO[valor as CategoriaAutopsia].rotulo
      : valor ?? "";
  const rotuloDificuldade = (valor: string | null | undefined) =>
    DIFICULDADES_QUIZ.find((d) => d.id === valor)?.rotulo ?? valor ?? "";
  const rotuloTentativas = (valor: string | null | undefined) =>
    TENTATIVAS_QUIZ.find((t) => t.id === valor)?.rotulo ?? valor ?? "";
  const rotuloResposta = (situacaoId: string, opcaoId: string) =>
    SITUACOES_QUIZ.find((s) => s.id === situacaoId)?.opcoes.find((o) => o.id === opcaoId)?.rotulo ?? opcaoId;

  const cabecalho = [
    "criado_em",
    "nome",
    "whatsapp",
    "celular_normalizado",
    "concurso_alvo",
    "dificuldade",
    "tentativas",
    "causa_dominante",
    "causa_secundaria",
    ...SITUACOES_QUIZ.map((s) => `resposta_${s.id}`),
    "placar_atencao",
    "placar_conhecimento",
    "placar_interpretacao",
    "placar_tempo",
    "utm_source",
    "utm_medium",
    "utm_campaign",
    "utm_content",
    "utm_term",
    "fbclid",
    "consentimento",
    "atualizado_em",
  ];

  const corpo = linhas.map((l: any) => {
    const respostas: Record<string, string> =
      l.respostas && typeof l.respostas === "object" ? l.respostas : {};
    const placar: Record<string, number> =
      l.placar && typeof l.placar === "object" ? l.placar : {};
    return [
      l.criado_em,
      l.nome,
      l.whatsapp,
      l.celular_normalizado,
      l.concurso_alvo,
      rotuloDificuldade(l.dificuldade),
      rotuloTentativas(l.tentativas),
      rotuloCausa(l.causa_dominante),
      rotuloCausa(l.causa_secundaria),
      ...SITUACOES_QUIZ.map((s) => (respostas[s.id] ? rotuloResposta(s.id, respostas[s.id]) : "")),
      placar.atencao ?? 0,
      placar.conhecimento ?? 0,
      placar.interpretacao ?? 0,
      placar.tempo ?? 0,
      l.utm_source,
      l.utm_medium,
      l.utm_campaign,
      l.utm_content,
      l.utm_term,
      l.fbclid,
      l.consentimento ? "sim" : "não",
      l.atualizado_em,
    ]
      .map(csvCell)
      .join(";");
  });

  const csv = `\uFEFF${[cabecalho.map(csvCell).join(";"), ...corpo].join("\n")}`;

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="leads-quiz-${periodo}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
