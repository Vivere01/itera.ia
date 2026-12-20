import { NextRequest, NextResponse } from "next/server";
import { query, rawQuery } from "@/lib/db";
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
import { enviarEmailDiagnosticoQuiz } from "@/lib/email-quiz";
import { titleCaseNome } from "@/lib/nome";

/**
 * POST /api/quiz/lead — captura o lead do quiz de campanha (/quiz).
 *
 * Recalcula o diagnóstico no servidor a partir das respostas brutas
 * (nunca confia no placar do cliente), grava em `leads_quiz` (upsert
 * por e-mail), manda o diagnóstico por e-mail (Resend, no-op sem
 * chave) e devolve o diagnóstico para a tela de resultado.
 *
 * Rota pública de campanha: NÃO exige sessão nem plano (exceção no
 * proxy.ts). Body:
 * { nome, email, whatsapp, concursoAlvo, dificuldade, tentativas,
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
  const email = String(body.email ?? "").trim().toLowerCase().slice(0, 254);
  const whatsappBruto = String(body.whatsapp ?? "").trim().slice(0, 40);
  const celular = normalizarCelularBrasil(whatsappBruto);
  const concursoAlvo = concursoProvAlvoValido(body.concursoAlvo);
  const consentimento = body.consentimento === true;

  if (!nome || nome.split(" ").filter(Boolean).length < 1) {
    return NextResponse.json({ erro: "Informe seu nome." }, { status: 400 });
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ erro: "E-mail inválido." }, { status: 400 });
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
      `INSERT INTO leads_quiz
         (nome, email, whatsapp, celular_normalizado, perfil, grupo_concurso,
          concurso_alvo, dificuldade, tentativas,
          causa_dominante, causa_secundaria, placar, respostas, consentimento,
          utm_source, utm_medium, utm_campaign, utm_content, utm_term, fbclid)
       VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12::jsonb,$13::jsonb,$14,$15,$16,$17,$18,$19,$20)
       ON CONFLICT (lower(email)) DO UPDATE SET
         nome = EXCLUDED.nome,
         whatsapp = EXCLUDED.whatsapp,
         celular_normalizado = EXCLUDED.celular_normalizado,
         perfil = EXCLUDED.perfil,
         grupo_concurso = EXCLUDED.grupo_concurso,
         concurso_alvo = EXCLUDED.concurso_alvo,
         dificuldade = EXCLUDED.dificuldade,
         tentativas = EXCLUDED.tentativas,
         causa_dominante = EXCLUDED.causa_dominante,
         causa_secundaria = EXCLUDED.causa_secundaria,
         placar = EXCLUDED.placar,
         respostas = EXCLUDED.respostas,
         utm_source = EXCLUDED.utm_source,
         utm_medium = EXCLUDED.utm_medium,
         utm_campaign = EXCLUDED.utm_campaign,
         utm_content = EXCLUDED.utm_content,
         utm_term = EXCLUDED.utm_term,
         fbclid = EXCLUDED.fbclid,
         consentimento = EXCLUDED.consentimento,
         atualizado_em = now()`,
      [
        nome,
        email,
        whatsappBruto,
        celular,
        "",
        "",
        concursoAlvo,
        body.dificuldade as string,
        body.tentativas as string,
        diagnostico.dominante,
        diagnostico.secundario,
        JSON.stringify(diagnostico.placar),
        JSON.stringify(respostas),
        true,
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

  // Diagnóstico por e-mail (não bloqueia a tela se falhar/sem chave).
  const origem = new URL(req.url).origin;
  void enviarEmailDiagnosticoQuiz({
    nome,
    email,
    tituloCausa: resultado.titulo,
    textoCausa: resultado.texto,
    proximoPasso: resultado.proximoPasso,
    origem,
    dashboardUrl: `${origem}/cadastro`,
  }).catch(() => undefined);

  return NextResponse.json({
    ok: true,
    nome: titleCaseNome(nome),
    diagnostico,
    resultado,
  });
}
