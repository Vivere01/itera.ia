import { NextRequest, NextResponse } from "next/server";
import { rawQuery } from "@/lib/db";
import {
  RESULTADOS_QUIZ,
  concursoProvAlvoValido,
  diagnosticarQuiz,
  ehDificuldadeQuiz,
  ehTentativasQuiz,
  opcaoValida,
  textoCampanha,
  SITUACOES_QUIZ,
} from "@/lib/quiz";
import { titleCaseNome } from "@/lib/nome";

/**
 * POST /api/quiz/lead — captura o lead do quiz de campanha (/quiz).
 *
 * Recalcula o diagnóstico no servidor a partir das respostas brutas
 * (nunca confia no placar do cliente) e grava em `leads_quiz` com
 * upsert pelo WhatsApp normalizado. Nenhum e-mail é enviado por este
 * endpoint; o diagnóstico é entregue na própria tela.
 *
 * Rota pública de campanha: NÃO exige sessão nem plano (exceção no
 * proxy.ts). Body:
 * { nome, whatsapp, concursoAlvo, dificuldade, tentativas,
 *   respostas, utm_source?, utm_medium?, utm_campaign?, utm_content?,
 *   utm_term?, fbclid?, consentimento }
 */

function normalizarCelularBrasil(valor: string): string {
  const digitos = valor.replace(/\D/g, "");
  if (!digitos) return "";
  // Aceita com ou sem o 55 do Brasil.
  const nacional = digitos.startsWith("55") && digitos.length >= 12 ? digitos.slice(2) : digitos;
  if (nacional.length !== 11) return "";
  if (!/^[1-9][1-9]9\d{8}$/.test(nacional)) return "";
  return nacional;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> = {};
  try {
    body = (await req.json()) as Record<string, unknown>;
  } catch {
    return NextResponse.json({ erro: "JSON inválido." }, { status: 400 });
  }

  const nome = String(body.nome ?? "").trim().replace(/\s+/g, " ").slice(0, 80);
  const whatsappBruto = String(body.whatsapp ?? "").trim().slice(0, 40);
  const celular = normalizarCelularBrasil(whatsappBruto);
  const concursoAlvo = concursoProvAlvoValido(body.concursoAlvo);
  const consentimento = body.consentimento === true;

  if (!nome || nome.split(" ").filter(Boolean).length < 1) {
    return NextResponse.json({ erro: "Informe seu nome." }, { status: 400 });
  }
  if (!whatsappBruto) {
    return NextResponse.json({ erro: "Informe seu WhatsApp." }, { status: 400 });
  }
  if (!celular) {
    return NextResponse.json(
      { erro: "WhatsApp inválido. Use DDD + número com 9 dígitos, ex.: (22) 99999-0000." },
      { status: 400 }
    );
  }
  if (concursoAlvo.length < 2) {
    return NextResponse.json(
      { erro: "Informe o concurso/prova alvo." },
      { status: 400 }
    );
  }
  if (!ehDificuldadeQuiz(body.dificuldade)) {
    return NextResponse.json(
      { erro: "Selecione seu nível/dificuldade atual." },
      { status: 400 }
    );
  }
  if (!ehTentativasQuiz(body.tentativas)) {
    return NextResponse.json(
      { erro: "Informe quantas vezes você já tentou este concurso." },
      { status: 400 }
    );
  }
  if (!consentimento) {
    return NextResponse.json(
      {
        erro:
          "É preciso autorizar o contato para receber seu diagnóstico e materiais da ITERA.IA.",
      },
      { status: 400 }
    );
  }
  // Respostas válidas (só IDs conhecidos; ignora o resto).
  const respostasBrutas =
    body.respostas && typeof body.respostas === "object"
      ? (body.respostas as Record<string, string>)
      : {};
  const respostas: Record<string, string> = {};
  for (const s of SITUACOES_QUIZ) {
    const v = String(respostasBrutas[s.id] ?? "");
    if (opcaoValida(s.id, v)) respostas[s.id] = v;
  }
  if (Object.keys(respostas).length < SITUACOES_QUIZ.length) {
    return NextResponse.json(
      { erro: "Responda todas as situações do diagnóstico." },
      { status: 400 }
    );
  }

  const diagnostico = diagnosticarQuiz(respostas);
  const resultado = RESULTADOS_QUIZ[diagnostico.dominante];

  const utm = {
    utm_source: textoCampanha(body.utm_source),
    utm_medium: textoCampanha(body.utm_medium),
    utm_campaign: textoCampanha(body.utm_campaign),
    utm_content: textoCampanha(body.utm_content),
    utm_term: textoCampanha(body.utm_term),
    fbclid: textoCampanha(body.fbclid, 200),
  };

  try {
    await rawQuery(
      `WITH dados AS (
         SELECT
           $1::text AS nome,
           $2::text AS whatsapp,
           $3::text AS celular_normalizado,
           $4::text AS concurso_alvo,
           $5::text AS dificuldade,
           $6::text AS tentativas,
           $7::text AS causa_dominante,
           $8::text AS causa_secundaria,
           $9::jsonb AS placar,
           $10::jsonb AS respostas,
           $11::text AS utm_source,
           $12::text AS utm_medium,
           $13::text AS utm_campaign,
           $14::text AS utm_content,
           $15::text AS utm_term,
           $16::text AS fbclid
       ), atualizado AS (
         UPDATE leads_quiz l
         SET nome = d.nome,
             whatsapp = d.whatsapp,
             perfil = '',
             grupo_concurso = '',
             concurso_alvo = d.concurso_alvo,
             dificuldade = d.dificuldade,
             tentativas = d.tentativas,
             causa_dominante = d.causa_dominante,
             causa_secundaria = d.causa_secundaria,
             placar = d.placar,
             respostas = d.respostas,
             utm_source = d.utm_source,
             utm_medium = d.utm_medium,
             utm_campaign = d.utm_campaign,
             utm_content = d.utm_content,
             utm_term = d.utm_term,
             fbclid = d.fbclid,
             consentimento = true,
             atualizado_em = now()
         FROM dados d
         WHERE l.celular_normalizado = d.celular_normalizado
         RETURNING l.id
       )
       INSERT INTO leads_quiz
         (nome, email, whatsapp, celular_normalizado, perfil, grupo_concurso,
          concurso_alvo, dificuldade, tentativas,
          causa_dominante, causa_secundaria, placar, respostas, consentimento,
          utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid)
       SELECT
         d.nome, NULL, d.whatsapp, d.celular_normalizado, '', '',
         d.concurso_alvo, d.dificuldade, d.tentativas,
         d.causa_dominante, d.causa_secundaria, d.placar, d.respostas, true,
         d.utm_source, d.utm_medium, d.utm_campaign, d.utm_content, d.utm_term, d.fbclid
       FROM dados d
       WHERE NOT EXISTS (SELECT 1 FROM atualizado)`,
      [
        nome,
        whatsappBruto,
        celular,
        concursoAlvo,
        body.dificuldade as string,
        body.tentativas as string,
        diagnostico.dominante,
        diagnostico.secundario,
        JSON.stringify(diagnostico.placar),
        JSON.stringify(respostas),
        utm.utm_source,
        utm.utm_medium,
        utm.utm_campaign,
        utm.utm_content,
        utm.utm_term,
        utm.fbclid,
      ]
    );
  } catch (e) {
    console.error("[quiz/lead] erro ao gravar:", e);
    return NextResponse.json(
      { erro: "Não foi possível salvar seu diagnóstico agora. Tente de novo." },
      { status: 500 }
    );
  }

  return NextResponse.json({
    ok: true,
    nome: titleCaseNome(nome),
    diagnostico,
    resultado,
  });
}
