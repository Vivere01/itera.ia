"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  DIFICULDADES_QUIZ,
  RESULTADOS_QUIZ,
  SITUACOES_QUIZ,
  TENTATIVAS_QUIZ,
  VALOR_MENSALIDADE_LANCAMENTO,
  diagnosticarQuiz,
  type DiagnosticoQuiz,
  type DificuldadeQuiz,
  type TentativasQuiz,
} from "@/lib/quiz";
import { AUTOPSIA_INFO } from "@/lib/autopsia";
import {
  trackLeadQuiz,
  trackQuizFundadorWhatsApp,
  trackQuizResultado,
} from "@/lib/meta-pixel";

/**
 * Quiz de campanha (/quiz) — página isolada para tráfego pago (Meta Ads).
 * Sem navegação pública: ninguém chega aqui pela LP nem pelo app.
 *
 * Fluxo: concurso/prova alvo → dificuldade → tentativas → 4 situações
 * de erro → resultado com a causa dominante (preview) → captura de
 * nome/WhatsApp/e-mail → CTAs finais (WhatsApp Fundador | Criar conta).
 */

/** Etapas: 0 alvo, 1 dificuldade, 2 tentativas, 3..6 situações, 7 resultado, 8 captura */
const ETAPA_RESULTADO = 7;
const ETAPA_CAPTURA = 8;
const TOTAL_ETAPAS = 9;

function lerUtms(params: URLSearchParams) {
  const pegar = (k: string) => (params.get(k) ?? "").trim().slice(0, 120);
  return {
    utm_source: pegar("utm_source"),
    utm_medium: pegar("utm_medium"),
    utm_campaign: pegar("utm_campaign"),
    utm_content: pegar("utm_content"),
    utm_term: pegar("utm_term"),
    fbclid: pegar("fbclid"),
  };
}

const INPUT =
  "w-full rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm text-gray-900 placeholder:text-gray-400 outline-none transition focus:border-violet-400 focus:ring-2 focus:ring-violet-100";

export default function QuizPage() {
  // UTMs/fbclid da campanha (lidos uma vez na montagem)
  const searchParams = useSearchParams();
  const utms = useMemo(() => lerUtms(searchParams), [searchParams]);

  const [etapa, setEtapa] = useState(0);
  const [concursoAlvo, setConcursoAlvo] = useState("");
  const [dificuldade, setDificuldade] = useState<DificuldadeQuiz | null>(null);
  const [tentativas, setTentativas] = useState<TentativasQuiz | null>(null);
  const [respostas, setRespostas] = useState<Record<string, string>>({});

  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [consentimento, setConsentimento] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const [capturado, setCapturado] = useState(false);
  const [primeiroNome, setPrimeiroNome] = useState("");

  const diagnosticoPreview: DiagnosticoQuiz | null = useMemo(() => {
    if (etapa < ETAPA_RESULTADO) return null;
    return diagnosticarQuiz(respostas);
  }, [etapa, respostas]);

  const progresso = Math.min(
    100,
    Math.round(((etapa + 1) / TOTAL_ETAPAS) * 100)
  );
  const percentualLancamento = Math.round(
    (VALOR_MENSALIDADE_LANCAMENTO / 49.9) * 100
  );

  function responder(situacaoId: string, opcaoId: string) {
    setRespostas((r) => ({ ...r, [situacaoId]: opcaoId }));
    setErro("");
  }

  function avancar() {
    setErro("");
    if (etapa === 0 && concursoAlvo.trim().length < 2) {
      setErro("Informe o concurso ou a prova que você quer passar.");
      return;
    }
    if (etapa === 1 && !dificuldade) {
      setErro("Selecione seu nível atual para continuar.");
      return;
    }
    if (etapa === 2 && !tentativas) {
      setErro("Informe quantas vezes você já tentou este concurso.");
      return;
    }
    if (etapa >= 3 && etapa < ETAPA_RESULTADO) {
      const s = SITUACOES_QUIZ[etapa - 3];
      if (!respostas[s.id]) {
        setErro("Escolha uma resposta para continuar.");
        return;
      }
    }
    if (etapa === ETAPA_RESULTADO - 1) {
      // Última situação respondida → resultado (preview) + ViewContent
      const diag = diagnosticarQuiz(respostas);
      trackQuizResultado(diag.dominante);
    }
    setEtapa((e) => e + 1);
  }

  async function enviarLead(e: React.FormEvent) {
    e.preventDefault();
    setErro("");
    if (!consentimento) {
      setErro("Autorize o contato para receber seu diagnóstico.");
      return;
    }
    const canaisTracejados = whatsapp.replace(/\D/g, "");
    if (!canaisTracejados) {
      setErro("Informe seu WhatsApp com DDD.");
      return;
    }
    const nacional = canaisTracejados.startsWith("55") && canaisTracejados.length >= 12
      ? canaisTracejados.slice(2)
      : canaisTracejados;
    if (!/^[1-9][1-9]9\d{8}$/.test(nacional)) {
      setErro("WhatsApp inválido. Use DDD + número com 9 dígitos, ex.: (22) 99999-0000.");
      return;
    }
    setEnviando(true);
    try {
      const res = await fetch("/api/quiz/lead", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome: nome.trim(),
          email: email.trim().toLowerCase(),
          whatsapp: whatsapp.trim(),
          concursoAlvo: concursoAlvo.trim(),
          dificuldade,
          tentativas,
          respostas,
          consentimento,
          ...utms,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.ok) {
        throw new Error(json?.erro ?? "Não foi possível salvar seu diagnóstico.");
      }
      trackLeadQuiz({
        causa: json.diagnostico?.dominante,
        concursoAlvo: concursoAlvo.trim(),
        dificuldade: dificuldade ?? undefined,
        tentativas: tentativas ?? undefined,
      });
      setPrimeiroNome(
        typeof json.nome === "string" && json.nome
          ? json.nome.split(" ")[0]
          : nome.trim().split(" ")[0] ?? ""
      );
      try {
        window.sessionStorage.setItem("quiz-email", email.trim().toLowerCase());
      } catch {
        // sem sessionStorage — segue sem atribuição reforçada
      }
      setCapturado(true);
    } catch (err) {
      setErro(
        err instanceof Error ? err.message : "Tente de novo em instantes."
      );
    } finally {
      setEnviando(false);
    }
  }

  const situacaoAtual =
    etapa >= 3 && etapa < ETAPA_RESULTADO ? SITUACOES_QUIZ[etapa - 3] : null;
  const linkWhatsFundador = diagnosticoPreview
    ? `https://wa.me/552231900615?text=${encodeURIComponent(
        `Olá! Fiz o diagnóstico do ITERA.IA. Meu concurso alvo é ${concursoAlvo.trim()}. Quero pegar o acesso de fundador.`
      )}`
    : "https://wa.me/552231900615";

  return (
    <main className="mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pb-14 pt-10 lg:pt-16">
      {/* Marca mínima (sem navegação) */}
      <div className="flex items-center justify-between">
        <span className="text-lg font-bold tracking-tight text-gray-900">
          ITERA<span className="text-violet-600">.IA</span>
        </span>
        <span className="chip border-violet-200 bg-violet-50 font-medium text-violet-700">
          Diagnóstico gratuito · 2 min
        </span>
      </div>

      {/* Barra de progresso */}
      <div className="mt-6 h-2 overflow-hidden rounded-full bg-gray-200">
        <div
          className="h-full rounded-full bg-violet-500 transition-all duration-500"
          style={{ width: `${progresso}%` }}
        />
      </div>
      <p className="mt-2 text-center text-xs text-gray-500">
        {capturado
          ? "Diagnóstico completo"
          : `Etapa ${Math.min(etapa + 1, TOTAL_ETAPAS)} de ${TOTAL_ETAPAS}`}
      </p>

      <div className="card mt-6 p-6 animate-fade-up lg:p-8" key={etapa}>
        {capturado ? (
          <div className="text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-2xl font-bold text-emerald-700">
              ✓
            </div>
            <h1 className="mt-4 text-2xl font-bold tracking-tight text-gray-900">
              {primeiroNome ? `${primeiroNome}, seu` : "Seu"} diagnóstico foi
              enviado
            </h1>
            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-600">
              {diagnosticoPreview
                ? `${RESULTADOS_QUIZ[diagnosticoPreview.dominante].titulo} para ${concursoAlvo.trim()}. `
                : ""}
              Enviamos a leitura completa para{" "}
              <strong className="text-gray-900">{email}</strong>. Dentro da
              plataforma, cada simulado seu passa pela mesma autópsia —
              questão a questão.
            </p>
            <div className="mt-6 space-y-3">
              <a
                href={linkWhatsFundador}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() =>
                  diagnosticoPreview &&
                  diagnosticoPreview && trackQuizFundadorWhatsApp(diagnosticoPreview.dominante)
                }
                className="inline-flex w-full items-center justify-center rounded-xl bg-[#25D366] px-5 py-3.5 text-base font-semibold text-white shadow-[0_10px_30px_rgba(37,211,102,0.35)] transition hover:bg-[#1eb856]"
              >
                Pegar acesso de fundador — WhatsApp
              </a>
              <Link
                href="/cadastro"
                className="btn-primary inline-flex w-full py-3.5 text-base"
              >
                Criar conta no ITERA.IA — mensalidade de lançamento
              </Link>
            </div>
            <p className="mt-3 text-xs text-gray-500">
              Mensalidade de lançamento: R$ 39,90/mês · Pix, cartão ou boleto ·
              cancele quando quiser
            </p>
          </div>
        ) : etapa === 0 ? (
          <>
            <h1 className="text-2xl font-bold leading-tight tracking-tight text-gray-900">
              Qual concurso ou prova você quer passar?
            </h1>
            <p className="mt-3 text-sm leading-relaxed text-gray-600">
              Escreva o órgão, a banca ou o cargo — por exemplo: “Petrobras
              Manutenção Eletrônica”, “TRT SP” ou “PF Agente”.
            </p>
            <div className="mt-6">
              <label htmlFor="quiz-concurso-alvo" className="label">
                Concurso / prova alvo
              </label>
              <input
                id="quiz-concurso-alvo"
                type="text"
                value={concursoAlvo}
                onChange={(e) => {
                  setConcursoAlvo(e.target.value);
                  setErro("");
                }}
                placeholder="Ex.: Petrobras — Manutenção Eletrônica"
                className={INPUT}
                autoComplete="off"
              />
              <p className="mt-2 text-xs text-gray-400">
                Usamos isso para personalizar seu diagnóstico e o plano de estudo.
              </p>
            </div>
          </>
        ) : etapa === 1 ? (
          <>
            <h2 className="text-xl font-bold tracking-tight text-gray-900">
              Qual é a sua dificuldade atual?
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Escolha o nível mais próximo do seu momento hoje.
            </p>
            <div className="mt-6 space-y-2.5">
              {DIFICULDADES_QUIZ.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => {
                    setDificuldade(d.id);
                    setErro("");
                  }}
                  className={`w-full rounded-xl border px-4 py-3.5 text-left transition ${
                    dificuldade === d.id
                      ? "border-violet-400 bg-violet-50 ring-2 ring-violet-100"
                      : "border-gray-200 bg-white hover:border-violet-300"
                  }`}
                >
                  <span className="block text-sm font-semibold text-gray-900">
                    {d.rotulo}
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500">
                    {d.descricao}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : etapa === 2 ? (
          <>
            <h2 className="text-xl font-bold tracking-tight text-gray-900">
              Quantas vezes você já tentou este concurso?
            </h2>
            <p className="mt-2 text-sm text-gray-600">
              Isso ajuda a ITERA.IA a calibrar o diagnóstico para a sua fase.
            </p>
            <div className="mt-6 space-y-2.5">
              {TENTATIVAS_QUIZ.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setTentativas(t.id);
                    setErro("");
                  }}
                  className={`w-full rounded-xl border px-4 py-3.5 text-left transition ${
                    tentativas === t.id
                      ? "border-violet-400 bg-violet-50 ring-2 ring-violet-100"
                      : "border-gray-200 bg-white hover:border-violet-300"
                  }`}
                >
                  <span className="block text-sm font-semibold text-gray-900">
                    {t.rotulo}
                  </span>
                  <span className="mt-0.5 block text-xs text-gray-500">
                    {t.descricao}
                  </span>
                </button>
              ))}
            </div>
          </>
        ) : situacaoAtual ? (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-600">
              Situação {etapa - 2} de {SITUACOES_QUIZ.length} · para {concursoAlvo.trim()}
            </p>
            <h2 className="mt-2 text-xl font-bold leading-snug tracking-tight text-gray-900">
              {situacaoAtual.titulo}
            </h2>
            <p className="mt-1.5 text-sm text-gray-500">
              {situacaoAtual.descricao}
            </p>
            <div className="mt-5 space-y-2.5">
              {situacaoAtual.opcoes.map((op) => {
                const marcada = respostas[situacaoAtual.id] === op.id;
                return (
                  <button
                    key={op.id}
                    type="button"
                    onClick={() => responder(situacaoAtual.id, op.id)}
                    className={`flex w-full items-start gap-3 rounded-xl border px-4 py-3.5 text-left text-sm leading-relaxed transition ${
                      marcada
                        ? "border-violet-400 bg-violet-50 text-gray-900 ring-2 ring-violet-100"
                        : "border-gray-200 bg-white text-gray-800 hover:border-violet-300"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${
                        marcada
                          ? "border-violet-600 bg-violet-600 text-white"
                          : "border-gray-300 text-gray-500"
                      }`}
                    >
                      {marcada ? "✓" : op.id.toUpperCase()}
                    </span>
                    <span>{op.rotulo}</span>
                  </button>
                );
              })}
            </div>
          </>
        ) : etapa === ETAPA_RESULTADO && diagnosticoPreview ? (
          <>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-600">
              Seu diagnóstico rápido
            </p>
            <h2 className="mt-2 text-2xl font-bold leading-tight tracking-tight text-gray-900">
              {RESULTADOS_QUIZ[diagnosticoPreview.dominante].titulo} para{" "}
              {concursoAlvo.trim()}
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-gray-700">
              {RESULTADOS_QUIZ[diagnosticoPreview.dominante].texto}
            </p>
            <div className="mt-5 space-y-2">
              {(
                Object.entries(diagnosticoPreview.placar) as Array<
                  [keyof typeof diagnosticoPreview.placar, number]
                >
              )
                .sort((a, b) => b[1] - a[1])
                .map(([cat, pontos]) => (
                  <div key={cat}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-gray-700">
                        {AUTOPSIA_INFO[cat].rotulo}
                      </span>
                      <span className="text-gray-500">{pontos} pts</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-gray-100">
                      <div
                        className="h-full rounded-full bg-violet-500"
                        style={{ width: `${Math.min(100, pontos * 12)}%` }}
                      />
                    </div>
                  </div>
                ))}
            </div>
            <p className="mt-5 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm leading-relaxed text-gray-700">
              {RESULTADOS_QUIZ[diagnosticoPreview.dominante].proximoPasso}
            </p>
            <p className="mt-4 text-sm text-gray-600">
              Quer receber o plano completo — com o passo a passo para
              atacar essa causa — no seu e-mail?
            </p>
          </>
        ) : null}

        {!capturado && (
          <>
            {erro && etapa === ETAPA_CAPTURA ? null : erro ? (
              <p className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                {erro}
              </p>
            ) : null}

            {etapa === ETAPA_CAPTURA ? (
              <form onSubmit={enviarLead} className="mt-6 space-y-4">
                <div>
                  <label htmlFor="quiz-nome" className="label">
                    Nome
                  </label>
                  <input
                    id="quiz-nome"
                    type="text"
                    required
                    value={nome}
                    onChange={(e) => setNome(e.target.value)}
                    placeholder="Seu nome"
                    autoComplete="name"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label htmlFor="quiz-email" className="label">
                    E-mail
                  </label>
                  <input
                    id="quiz-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="voce@exemplo.com.br"
                    autoComplete="email"
                    className={INPUT}
                  />
                </div>
                <div>
                  <label htmlFor="quiz-whatsapp" className="label">
                    WhatsApp
                  </label>
                  <input
                    id="quiz-whatsapp"
                    type="tel"
                    required
                    value={whatsapp}
                    onChange={(e) => setWhatsapp(e.target.value)}
                    placeholder="(22) 99999-0000"
                    autoComplete="tel"
                    className={INPUT}
                  />
                </div>
                <label className="flex cursor-pointer items-start gap-2.5 text-xs leading-relaxed text-gray-600">
                  <input
                    type="checkbox"
                    checked={consentimento}
                    onChange={(e) => setConsentimento(e.target.checked)}
                    className="mt-0.5 h-4 w-4 shrink-0 accent-violet-600"
                  />
                  <span>
                    Autorizo a ITERA.IA a enviar meu diagnóstico e conteúdos
                    sobre concursos para o meu e-mail e WhatsApp. Posso sair a
                    qualquer momento.
                  </span>
                </label>
                {erro && (
                  <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
                    {erro}
                  </p>
                )}
                <button
                  type="submit"
                  disabled={enviando}
                  className="btn-primary w-full py-3.5 text-base disabled:opacity-60"
                >
                  {enviando ? "Enviando seu diagnóstico…" : "Receber meu diagnóstico"}
                </button>
                <p className="text-center text-[11px] text-gray-400">
                  Sem spam. Seus dados ficam no nosso banco e você pode pedir
                  remoção a qualquer momento.
                </p>
              </form>
            ) : (
              <button
                type="button"
                onClick={avancar}
                className="btn-primary mt-6 w-full py-3.5 text-base"
              >
                {etapa === ETAPA_RESULTADO - 1
                  ? "Ver meu diagnóstico"
                  : etapa === ETAPA_RESULTADO
                    ? `Receber o plano completo — ${percentualLancamento}% do preço normal`
                    : "Continuar"}
              </button>
            )}

            {etapa > 0 && etapa < ETAPA_CAPTURA && (
              <button
                type="button"
                onClick={() => {
                  setEtapa((e) => Math.max(0, e - 1));
                  setErro("");
                }}
                className="mt-3 w-full text-center text-sm text-gray-500 underline underline-offset-2 hover:text-gray-700"
              >
                ← Voltar
              </button>
            )}
          </>
        )}
      </div>

      <p className="mt-6 text-center text-[11px] text-gray-400">
        ITERA.IA — Diagnóstico rápido de erros para concursos
      </p>
    </main>
  );
}
