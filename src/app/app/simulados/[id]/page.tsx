"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import {
  AUTOPSIA_INFO,
  CATEGORIAS_AUTOPSIA,
  type CategoriaAutopsia,
} from "@/lib/autopsia";
import type { ResolucaoSalva } from "@/lib/resolucao";

type Alternativa = { letra: string; texto: string };
type QuestaoProva = {
  ordem: number;
  id: string;
  materia: string;
  enunciado: string;
  alternativas: Alternativa[];
  formato?: "multipla" | "certo_errado";
  fonte: string | null;
};
type SimuladoInfo = {
  id: string;
  titulo: string;
  tempo_min: number;
  banca: string | null;
  concurso_nome: string | null;
  cargo: string | null;
};
type Resultado = {
  tentativa: {
    id: string;
    titulo: string;
    nota: number;
    acertos: number;
    erros: number;
    brancos: number;
    total: number;
    banca: string | null;
    concursoNome: string | null;
    cargo: string | null;
  };
  porMateria: Array<{ materia: string; acertos: number; total: number; pct: number }>;
  questoes: Array<{
    ordem: number;
    questaoId: string;
    materia: string;
    enunciado: string;
    alternativas: Alternativa[];
    gabarito: string;
    formato?: "multipla" | "certo_errado";
    resposta: string | null;
    correta: boolean;
    tempoSegundos: number | null;
  }>;
  autopsias: AutopsiaSalva[];
  resolucoes: ResolucaoSalva[];
};

type AutopsiaSalva = {
  questaoId: string;
  categoria: CategoriaAutopsia | null;
  sugestaoIa: CategoriaAutopsia | null;
  justificativa: string | null;
  sabiaConteudo?: boolean | null;
  percebeuComando?: boolean | null;
  estavaCorrido?: boolean | null;
};

export default function ProvaPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;

  const [carregando, setCarregando] = useState(true);
  const [simulado, setSimulado] = useState<SimuladoInfo | null>(null);
  const [questoes, setQuestoes] = useState<QuestaoProva[]>([]);
  const [resultado, setResultado] = useState<Resultado | null>(null);

  const [respostas, setRespostas] = useState<Record<string, string>>({});
  const [atual, setAtual] = useState(0);
  const [entregando, setEntregando] = useState(false);
  const [segundos, setSegundos] = useState<number | null>(null);
  const [confirmar, setConfirmar] = useState(false);
  const [erro, setErro] = useState("");

  const enviandoRef = useRef(false);

  // Tempo gasto em cada questão (alimenta a Autópsia do Erro)
  const temposRef = useRef<Record<string, number>>({});
  const atualRef = useRef(0);
  const questoesRef = useRef<QuestaoProva[]>([]);
  useEffect(() => {
    atualRef.current = atual;
  }, [atual]);
  useEffect(() => {
    questoesRef.current = questoes;
  }, [questoes]);
  useEffect(() => {
    const t = setInterval(() => {
      const q = questoesRef.current[atualRef.current];
      if (q) temposRef.current[q.id] = (temposRef.current[q.id] ?? 0) + 1;
    }, 1000);
    return () => clearInterval(t);
  }, []);

  // ── Carrega prova ou resultado ─────────────────────────────
  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const res = await fetch(`/api/simulados/${id}`);
        if (!res.ok) throw new Error();
        const json = await res.json();
        if (!vivo) return;

        if (json.status === "concluido") {
          const r = await fetch(`/api/tentativas/${json.tentativaId}`);
          if (r.ok) setResultado(await r.json());
        } else {
          setSimulado(json.simulado);
          setQuestoes(json.questoes);
          setSegundos(json.simulado.tempo_min * 60);
        }
      } catch {
        if (vivo) setErro("Não foi possível carregar o simulado.");
      } finally {
        if (vivo) setCarregando(false);
      }
    })();
    return () => {
      vivo = false;
    };
  }, [id]);

  // ── Cronômetro regressivo ──────────────────────────────────
  const entregar = useCallback(async () => {
    if (enviandoRef.current) return;
    enviandoRef.current = true;
    setEntregando(true);
    try {
      const res = await fetch(`/api/simulados/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ respostas, tempos: temposRef.current }),
      });
      const json = await res.json();
      if (!res.ok) {
        setErro(json.erro ?? "Erro ao entregar a prova.");
        enviandoRef.current = false;
        setEntregando(false);
        return;
      }
      // Busca o resultado completo
      const r = await fetch(`/api/tentativas/${json.tentativaId}`);
      if (r.ok) setResultado(await r.json());
      setSegundos(null);
    } catch {
      setErro("Falha ao entregar. Verifique sua conexão e tente de novo.");
      enviandoRef.current = false;
      setEntregando(false);
    }
  }, [id, respostas]);

  useEffect(() => {
    if (segundos === null || resultado) return;
    const t = setTimeout(() => {
      if (segundos <= 0) void entregar();
      else setSegundos((s) => (s ?? 1) - 1);
    }, 1000);
    return () => clearTimeout(t);
  }, [segundos, resultado, entregar]);

  // ── Carregando ─────────────────────────────────────────────
  if (carregando) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-gray-500">
        Carregando prova…
      </div>
    );
  }

  if (erro && !simulado && !resultado) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {erro}
        </p>
        <Link href="/app/simulados" className="btn-ghost">← Voltar</Link>
      </div>
    );
  }

  // ── RESULTADO ──────────────────────────────────────────────
  if (resultado) return <ResultadoView r={resultado} />;

  if (!simulado) return null;

  const q = questoes[atual];
  const minutos = Math.floor((segundos ?? 0) / 60);
  const secs = (segundos ?? 0) % 60;
  const urgentes = (segundos ?? 0) <= 60;
  const respondidas = Object.keys(respostas).length;

  return (
    <div className="space-y-5 animate-fade-up">
      {/* Cabeçalho estilo banca real */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-3 sm:p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 text-left">
            {simulado.banca && (
              <p className="truncate text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
                {simulado.banca}
              </p>
            )}
            {simulado.concurso_nome && (
              <p className="mt-0.5 break-words text-sm font-semibold">{simulado.concurso_nome}</p>
            )}
            <p className="break-words text-xs text-gray-600">{simulado.titulo}</p>
            {simulado.cargo && (
              <p className="break-words text-[11px] text-gray-500">{simulado.cargo}</p>
            )}
          </div>
          <div
            className={`shrink-0 rounded-lg border px-3 py-2 text-center font-mono sm:px-4 ${
              urgentes
                ? "border-red-300 bg-red-50 text-red-700"
                : "border-violet-200 bg-violet-50 text-violet-700"
            }`}
          >
            <p className="text-[10px] uppercase tracking-wide opacity-70">Tempo</p>
            <p className="text-xl font-bold tabular-nums">
              {String(minutos).padStart(2, "0")}:{String(secs).padStart(2, "0")}
            </p>
          </div>
        </div>
      </div>

      {/* Navegação de questões */}
      <div className="flex flex-wrap gap-1.5">
        {questoes.map((item, i) => {
          const marcada = respostas[item.id];
          return (
            <button
              key={item.id}
              onClick={() => setAtual(i)}
              className={`h-10 min-w-10 rounded-md px-2 text-xs font-medium transition sm:h-8 sm:min-w-8 sm:px-0 ${
                i === atual
                  ? "bg-[#1e2530] text-white"
                  : marcada
                    ? "border border-emerald-300 bg-emerald-50 text-emerald-700"
                    : "border border-gray-200 text-gray-600 hover:border-gray-300"
              }`}
            >
              {item.ordem}
            </button>
          );
        })}
        <span className="ml-2 self-center text-xs text-gray-500">
          {respondidas}/{questoes.length} respondidas
        </span>
      </div>

      {/* Questão */}
      {q && (
        <div className="card p-4 sm:p-5 lg:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="chip">Questão {q.ordem}</span>
            <span className="chip max-w-full truncate">{q.materia}</span>
          </div>
          <p className="mt-4 whitespace-pre-line break-words text-base leading-relaxed text-gray-900 sm:text-sm">
            {q.enunciado}
          </p>

          <div className="mt-5 space-y-2">
            {q.alternativas.map((alt) => {
              const marcada = respostas[q.id] === alt.letra;
              return (
                <button
                  key={alt.letra}
                  onClick={() =>
                    setRespostas((r) => {
                      const novo = { ...r };
                      if (novo[q.id] === alt.letra) delete novo[q.id];
                      else novo[q.id] = alt.letra;
                      return novo;
                    })
                  }
                  className={`flex min-h-12 w-full items-start gap-3 rounded-lg border px-3.5 py-3 text-left text-base leading-relaxed transition sm:text-sm ${
                    marcada
                      ? "border-violet-400 bg-violet-50 text-gray-900"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300"
                  }`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${
                      marcada
                        ? "bg-[#1e2530] text-white"
                        : "border border-gray-300 text-gray-500"
                    }`}
                  >
                    {alt.letra}
                  </span>
                  <span>{alt.texto}</span>
                </button>
              );
            })}
          </div>
          {q.formato === "certo_errado" && (
            <p className="mt-3 rounded-md bg-violet-50 px-3 py-2 text-xs font-medium text-violet-700">
              Formato Certo/Errado — A = Certo · B = Errado
            </p>
          )}

          {q.fonte && (
            <p className="mt-4 text-[11px] text-gray-600">Fonte: {q.fonte}</p>
          )}
        </div>
      )}

      {/* Ações */}
      <div className="sticky bottom-[4.5rem] z-30 -mx-1 flex items-center justify-between gap-3 rounded-2xl border border-gray-200 bg-white/95 p-2 shadow-sm backdrop-blur lg:static lg:border-0 lg:bg-transparent lg:p-0 lg:shadow-none">
        <button
          className="btn-ghost flex-1 sm:flex-none"
          onClick={() => setAtual((a) => Math.max(0, a - 1))}
          disabled={atual === 0}
        >
          ← Anterior
        </button>

        {atual < questoes.length - 1 ? (
          <button className="btn-ghost flex-1 sm:flex-none" onClick={() => setAtual((a) => a + 1)}>
            Próxima →
          </button>
        ) : (
          <button className="btn-primary flex-1 sm:flex-none" onClick={() => setConfirmar(true)}>
            Entregar prova
          </button>
        )}
      </div>

      {erro && (
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          {erro}
        </p>
      )}

      {/* Confirmação de entrega */}
      {confirmar && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="card w-full max-w-md space-y-4 p-6 animate-fade-up">
            <h2 className="text-lg font-semibold">Entregar prova?</h2>
            <p className="text-sm text-gray-600">
              {respondidas} de {questoes.length} questões respondidas.
              {respondidas < questoes.length && (
                <> As {questoes.length - respondidas} em branco contarão como erro.</>
              )}
            </p>
            <div className="flex flex-col-reverse gap-3 sm:flex-row">
              <button className="btn-primary flex-1" onClick={entregar} disabled={entregando}>
                {entregando ? "Corrigindo..." : "Sim, entregar"}
              </button>
              <button className="btn-ghost flex-1" onClick={() => setConfirmar(false)}>
                Continuar prova
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function rotuloCategoria(a: AutopsiaSalva | null | undefined): string | null {
  return a?.categoria ? AUTOPSIA_INFO[a.categoria].rotulo : null;
}

function ResultadoView({ r }: { r: Resultado }) {
  const { tentativa, porMateria, questoes } = r;
  const nota = Number(tentativa.nota);

  // Deep link #q-<questaoId> (vindo da aba Autópsia): abre a questão.
  useEffect(() => {
    const hash = window.location.hash;
    if (hash.startsWith("#q-")) {
      const el = document.getElementById(hash.slice(1));
      if (el instanceof HTMLDetailsElement) el.open = true;
    }
  }, []);

  // Autópsia do Erro (classificação com o usuário) por questão
  const [autopsias, setAutopsias] = useState<Record<string, AutopsiaSalva>>(() =>
    Object.fromEntries((r.autopsias ?? []).map((a) => [a.questaoId, a]))
  );
  const erradas = questoes.filter((q) => !q.correta);
  const classificadas = erradas.filter(
    (q) => autopsias[q.questaoId]?.categoria
  ).length;
  const porCategoria = CATEGORIAS_AUTOPSIA.map((cat) => ({
    categoria: cat,
    rotulo: AUTOPSIA_INFO[cat].rotulo,
    qtd: erradas.filter((q) => autopsias[q.questaoId]?.categoria === cat)
      .length,
  }));

  const aoSalvar = useCallback(
    (
      questaoId: string,
      categoria: CategoriaAutopsia,
      autorrelato?: { sabiaConteudo: boolean | null; percebeuComando: boolean | null; estavaCorrido: boolean | null }
    ) => {
      setAutopsias((prev) => ({
        ...prev,
        [questaoId]: {
          ...prev[questaoId],
          questaoId,
          categoria,
          sugestaoIa: prev[questaoId]?.sugestaoIa ?? null,
          justificativa: prev[questaoId]?.justificativa ?? null,
          ...(autorrelato ? autorrelato : {}),
        },
      }));
    },
    []
  );

  const aoDiagnosticar = useCallback(
    (
      questaoId: string,
      sugestao: CategoriaAutopsia,
      justificativa: string | null,
      autorrelato?: { sabiaConteudo: boolean | null; percebeuComando: boolean | null; estavaCorrido: boolean | null }
    ) => {
      setAutopsias((prev) => ({
        ...prev,
        [questaoId]: {
          ...prev[questaoId],
          questaoId,
          categoria: prev[questaoId]?.categoria ?? null,
          sugestaoIa: sugestao,
          justificativa,
          ...(autorrelato ? autorrelato : {}),
        },
      }));
    },
    []
  );

  // Resoluções comentadas adaptativas já geradas (cache) por questão
  const [resolucoes, setResolucoes] = useState<
    Record<string, ResolucaoSalva>
  >(() => Object.fromEntries((r.resolucoes ?? []).map((x) => [x.questaoId, x])));
  const aoGerarResolucao = useCallback((salva: ResolucaoSalva) => {
    setResolucoes((prev) => ({ ...prev, [salva.questaoId]: salva }));
  }, []);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Cabeçalho do resultado */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4 text-center sm:p-5">
        {tentativa.banca && (
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
            {tentativa.banca}
          </p>
        )}
        {tentativa.concursoNome && (
          <p className="mt-0.5 text-sm font-semibold">{tentativa.concursoNome}</p>
        )}
        <p className="text-xs text-gray-600">Resultado — {tentativa.titulo}</p>

        <p
          className={`mt-5 text-5xl font-bold sm:text-6xl ${
            nota >= 70 ? "text-emerald-600" : nota >= 50 ? "text-amber-600" : "text-red-600"
          }`}
        >
          {nota.toFixed(1)}
          <span className="text-lg text-gray-500">/100</span>
        </p>

        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <span className="chip border-emerald-200 text-emerald-700">
            ✓ {tentativa.acertos} acertos
          </span>
          <span className="chip border-red-200 text-red-600">
            ✗ {tentativa.erros} erros
          </span>
          <span className="chip border-gray-200 text-gray-500">
            ○ {tentativa.brancos} em branco
          </span>
          <span className="chip">de {tentativa.total} questões</span>
        </div>
      </div>

      {/* Desempenho por matéria */}
      <div className="card p-4 sm:p-5">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Desempenho por matéria
        </h2>
        <div className="mt-4 space-y-3">
          {porMateria.map((m) => (
            <div key={m.materia}>
              <div className="flex items-center justify-between text-sm">
                <span>{m.materia}</span>
                <span className="text-gray-600">
                  {m.acertos}/{m.total} ({m.pct}%)
                </span>
              </div>
              <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                <div
                  className={`h-full rounded-full ${
                    m.pct >= 70
                      ? "bg-emerald-500"
                      : m.pct >= 50
                        ? "bg-amber-500"
                        : "bg-red-500"
                  }`}
                  style={{ width: `${m.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Autópsia do Erro — resumo das causas classificadas */}
      {erradas.length > 0 && (
        <div className="card p-4 sm:p-5">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Autópsia do erro
          </h2>
          <p className="mt-2 text-sm text-gray-600">
            Para cada questão errada ou em branco, descubra a causa natural
            do erro: a IA sugere e você confirma. É assim que se mostra onde
            treinar — atenção, conteúdo, interpretação ou gestão do tempo.
          </p>
          <p className="mt-3 text-sm text-gray-900">
            <strong>
              {classificadas} de {erradas.length}
            </strong>{" "}
            erros classificados
          </p>
          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
            <div
              className="h-full rounded-full bg-violet-500 transition-all"
              style={{
                width: `${Math.round((classificadas / erradas.length) * 100)}%`,
              }}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {porCategoria.map((c) => (
              <span key={c.categoria} className="chip">
                {c.rotulo}: {c.qtd}
              </span>
            ))}
          </div>
          <Link
            href="/app/autopsia"
            className="mt-4 inline-block text-sm font-medium text-violet-700 underline underline-offset-2 hover:text-violet-900"
          >
            Ver a evolução dos seus erros →
          </Link>
        </div>
      )}

      {/* Revisão questão a questão */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Revisão — gabarito
        </h2>
        {questoes.map((q) => (
          <details key={q.questaoId} id={`q-${q.questaoId}`} className="card scroll-mt-24 p-3 sm:p-4">
            <summary className="min-h-11 cursor-pointer text-sm leading-relaxed">
              <span
                className={`mb-1 mr-2 inline-flex chip ${
                  q.correta
                    ? "border-emerald-200 text-emerald-700"
                    : "border-red-200 text-red-600"
                }`}
              >
                {q.ordem} · {q.correta ? "✓ certo" : q.resposta ? "✗ errado" : "○ branco"}
              </span>
              {rotuloCategoria(autopsias[q.questaoId]) && (
                <span className="mr-2 text-[11px] font-medium text-violet-700">
                  {rotuloCategoria(autopsias[q.questaoId])}
                </span>
              )}
                  {q.formato === "certo_errado" ? (
                    <>
                      <span className="chip mr-2 border-violet-200 bg-violet-50 text-violet-700">
                        Certo/Errado
                      </span>
                      <span className="text-gray-700">
                        {q.enunciado.slice(0, 100)}…
                      </span>
                    </>
                  ) : (
                    <span className="text-gray-700">{q.enunciado.slice(0, 100)}…</span>
                  )}
            </summary>
            <div className="mt-3 space-y-2 text-sm leading-relaxed sm:text-xs">
              {q.formato === "certo_errado" && (
                <p className="rounded-md bg-violet-50 px-2 py-1 text-[11px] font-medium text-violet-700">
                  Formato Certo/Errado — A = Certo · B = Errado
                </p>
              )}
              {q.gabarito === "X" && (
                <p className="rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-800">
                  Gabarito não estava no arquivo importado.
                </p>
              )}
              {q.alternativas.map((alt) => (
                <p
                  key={alt.letra}
                  className={`break-words ${
                    alt.letra === q.gabarito
                      ? "text-emerald-700"
                      : alt.letra === q.resposta
                        ? "text-red-600"
                        : "text-gray-600"
                  }`}
                >
                  <strong>{alt.letra})</strong> {alt.texto}
                  {alt.letra === q.gabarito && "  ← gabarito"}
                  {alt.letra === q.resposta && !q.correta && "  ← sua resposta"}
                </p>
              ))}
            </div>
            <ResolucaoEstudo
              tentativaId={tentativa.id}
              questao={q}
              resolucao={resolucoes[q.questaoId] ?? null}
              causaAtual={autopsias[q.questaoId]?.categoria ?? null}
              onGerar={aoGerarResolucao}
            />
            {!q.correta && (
              <AutopsiaErro
                tentativaId={tentativa.id}
                questao={q}
                autopsia={autopsias[q.questaoId] ?? null}
                onSalvar={aoSalvar}
                onDiagnosticar={aoDiagnosticar}
              />
            )}
          </details>
        ))}
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
        <Link href="/app/simulados/novo" className="btn-primary">
          Novo simulado
        </Link>
        <Link href="/app/cerebro" className="btn-ghost">
          Ver meu cérebro
        </Link>
        <Link href="/app/simulados" className="btn-ghost">
          Voltar
        </Link>
      </div>
    </div>
  );
}

/**
 * Autópsia do Erro de UMA questão errada/em branco: a IA sugere a
 * causa natural do erro, o usuário confere e escolhe a categoria
 * final (persistida via /api/tentativas/[id]/autopsia).
 */
function AutopsiaErro({
  tentativaId,
  questao,
  autopsia,
  onSalvar,
  onDiagnosticar,
}: {
  tentativaId: string;
  questao: Resultado["questoes"][number];
  autopsia: AutopsiaSalva | null;
  onSalvar: (
    questaoId: string,
    categoria: CategoriaAutopsia,
    autorrelato?: { sabiaConteudo: boolean | null; percebeuComando: boolean | null; estavaCorrido: boolean | null }
  ) => void;
  onDiagnosticar: (
    questaoId: string,
    sugestao: CategoriaAutopsia,
    justificativa: string | null,
    autorrelato?: { sabiaConteudo: boolean | null; percebeuComando: boolean | null; estavaCorrido: boolean | null }
  ) => void;
}) {
  const [diagnosticando, setDiagnosticando] = useState(false);
  const [salvando, setSalvando] = useState<CategoriaAutopsia | null>(null);
  const [erroMsg, setErroMsg] = useState("");
  // Autorrelato estruturado (diferenciação da causa) — começa do salvo.
  const [autorrelato, setAutorrelato] = useState<{
    sabiaConteudo: boolean | null;
    percebeuComando: boolean | null;
    estavaCorrido: boolean | null;
  }>(() => ({
    sabiaConteudo: autopsia?.sabiaConteudo ?? null,
    percebeuComando: autopsia?.percebeuComando ?? null,
    estavaCorrido: autopsia?.estavaCorrido ?? null,
  }));

  const sugestao = autopsia?.sugestaoIa ?? null;
  const escolhida = autopsia?.categoria ?? null;

  const diagnosticar = async () => {
    setDiagnosticando(true);
    setErroMsg("");
    try {
      const res = await fetch("/api/ia/autopsia", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tentativaId,
          questaoId: questao.questaoId,
          ...autorrelato,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(
          json?.erro ?? "Não consegui diagnosticar agora. Classifique manualmente."
        );
      }
      onDiagnosticar(
        questao.questaoId,
        json.sugestao,
        json.justificativa ?? null,
        autorrelato
      );
    } catch (e) {
      setErroMsg(
        e instanceof Error
          ? e.message
          : "Não consegui diagnosticar agora. Classifique manualmente."
      );
    } finally {
      setDiagnosticando(false);
    }
  };

  const escolher = async (categoria: CategoriaAutopsia) => {
    setSalvando(categoria);
    setErroMsg("");
    try {
      const res = await fetch(`/api/tentativas/${tentativaId}/autopsia`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ questaoId: questao.questaoId, categoria, ...autorrelato }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.erro ?? "Não consegui salvar a classificação.");
      }
      onSalvar(questao.questaoId, categoria, autorrelato);
    } catch (e) {
      setErroMsg(
        e instanceof Error ? e.message : "Não consegui salvar a classificação."
      );
    } finally {
      setSalvando(null);
    }
  };

  const perguntasAutorrelato = [
    { campo: "sabiaConteudo", texto: "Você sabia o conteúdo necessário para resolver?" },
    { campo: "percebeuComando", texto: "Você percebeu o comando (EXCETO, NÃO, alguma condição)?" },
    { campo: "estavaCorrido", texto: "Você estava corrido ou sem tempo nesta questão?" },
  ] as const;

  return (
    <div className="mt-4 rounded-lg border border-violet-200 bg-violet-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-violet-700">
          Autópsia do erro
        </h3>
        {questao.tempoSegundos !== null && (
          <span className="text-[11px] text-gray-600">
            Tempo nesta questão: {questao.tempoSegundos}s
          </span>
        )}
      </div>

      {!questao.resposta && (
        <p className="mt-1 text-xs text-gray-600">
          Você deixou esta questão em branco.
        </p>
      )}

      {/* Autorrelato: só o aluno sabe se sabia o conteúdo / percebeu o comando */}
      <div className="mt-3 space-y-2.5">
        <p className="text-xs font-medium text-gray-700">
          Responda com sinceridade — isso deixa o diagnóstico bem mais preciso:
        </p>
        {perguntasAutorrelato.map(({ campo, texto }) => (
          <div key={campo} className="flex flex-wrap items-center gap-2">
            <span className="w-full text-xs text-gray-600 sm:w-auto sm:min-w-72">{texto}</span>
            {(
              [
                { rotulo: "Sim", valor: true },
                { rotulo: "Não", valor: false },
                { rotulo: "Não sei", valor: null },
              ] as const
            ).map(({ rotulo, valor }) => (
              <button
                key={rotulo}
                type="button"
                aria-pressed={autorrelato[campo] === valor}
                onClick={() => setAutorrelato((prev) => ({ ...prev, [campo]: valor }))}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition ${
                  autorrelato[campo] === valor
                    ? "border-violet-500 bg-violet-600 text-white"
                    : "border-gray-300 bg-white text-gray-600 hover:border-violet-300"
                }`}
              >
                {rotulo}
              </button>
            ))}
          </div>
        ))}
      </div>

      {sugestao ? (
        <div className="mt-2 text-sm">
          <p className="text-gray-900">
            Sugestão da IA:{" "}
            <strong>{AUTOPSIA_INFO[sugestao].rotulo}</strong>
          </p>
          {autopsia?.justificativa && (
            <p className="mt-1 text-gray-700">{autopsia.justificativa}</p>
          )}
          <p className="mt-2 text-xs text-gray-600">
            Confira com a sua experiência nesta prova e escolha a causa:
          </p>
          <button
            type="button"
            className="btn-ghost mt-1 px-3 py-1.5 text-xs"
            onClick={diagnosticar}
            disabled={diagnosticando}
          >
            {diagnosticando ? "Diagnosticando…" : "Refazer diagnóstico com as respostas acima"}
          </button>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <button
            className="btn-primary px-3 py-1.5 text-xs"
            onClick={diagnosticar}
            disabled={diagnosticando}
          >
            {diagnosticando ? "Diagnosticando…" : "Diagnosticar com IA"}
          </button>
          <span className="text-xs text-gray-600">
            ou escolha manualmente abaixo.
          </span>
        </div>
      )}

      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        {CATEGORIAS_AUTOPSIA.map((cat) => {
          const info = AUTOPSIA_INFO[cat];
          const marcada = escolhida === cat;
          return (
            <button
              key={cat}
              onClick={() => escolher(cat)}
              disabled={salvando !== null}
              className={`rounded-lg border px-3 py-2 text-left transition ${
                marcada
                  ? "border-violet-400 bg-white text-gray-900"
                  : "border-gray-200 bg-white text-gray-700 hover:border-violet-300"
              }`}
            >
              <span className="block text-xs font-semibold">
                {info.rotulo}
                {marcada && " ✓"}
              </span>
              <span className="mt-0.5 block text-[11px] leading-snug text-gray-500">
                {info.descricao}
              </span>
            </button>
          );
        })}
      </div>

      {escolhida && (
        <p className="mt-2 text-[11px] text-emerald-700">
          Causa registrada: {AUTOPSIA_INFO[escolhida].rotulo}
          {sugestao && sugestao !== escolhida
            ? " (diferente da sugestão da IA)"
            : ""}
        </p>
      )}
      {salvando && (
        <p className="mt-1 text-[11px] text-gray-500">Salvando…</p>
      )}
      {erroMsg && <p className="mt-2 text-xs text-red-600">{erroMsg}</p>}
    </div>
  );
}

/**
 * Resolução comentada adaptativa de UMA questão: explicação passo a
 * passo, mini-conceito, macetes, direção de estudo e exercícios de
 * fixação progressivos — focados na causa classificada na Autópsia
 * do Erro. Gerada sob demanda e cacheada no servidor.
 */
function ResolucaoEstudo({
  tentativaId,
  questao,
  resolucao,
  causaAtual,
  onGerar,
}: {
  tentativaId: string;
  questao: Resultado["questoes"][number];
  resolucao: ResolucaoSalva | null;
  causaAtual: CategoriaAutopsia | null;
  onGerar: (salva: ResolucaoSalva) => void;
}) {
  const [gerando, setGerando] = useState(false);
  const [erroMsg, setErroMsg] = useState("");

  const gerar = async (regenerar: boolean) => {
    setGerando(true);
    setErroMsg("");
    try {
      const res = await fetch("/api/ia/resolucao", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          tentativaId,
          questaoId: questao.questaoId,
          regenerar,
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json?.conteudo) {
        throw new Error(
          json?.erro ?? "Não consegui gerar a resolução agora. Tente de novo."
        );
      }
      onGerar({
        questaoId: questao.questaoId,
        categoria: json.categoria ?? null,
        conteudo: json.conteudo,
      });
    } catch (e) {
      setErroMsg(
        e instanceof Error
          ? e.message
          : "Não consegui gerar a resolução agora. Tente de novo."
      );
    } finally {
      setGerando(false);
    }
  };

  const sub = "text-xs font-semibold uppercase tracking-wide text-gray-500";

  if (!resolucao?.conteudo?.resumo) {
    return (
      <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 bg-gray-50 p-3">
        <p className="min-w-0 flex-1 text-sm leading-relaxed text-gray-700">
          <strong className="text-gray-900">
            Resolução comentada + direção de estudo:
          </strong>{" "}
          explicação passo a passo, mini-conceito, macetes e 3 exercícios de
          fixação subindo de nível
          {causaAtual
            ? ` — focados em “${AUTOPSIA_INFO[causaAtual].rotulo}”.`
            : !questao.correta
              ? " — classifique a causa na autópsia abaixo para focar ainda mais."
              : "."}
        </p>
        <button
          className="btn-primary px-3 py-1.5 text-xs"
          onClick={() => gerar(false)}
          disabled={gerando}
        >
          {gerando ? "Gerando… (pode levar até 1 min)" : "Gerar resolução"}
        </button>
        {erroMsg && <p className="w-full text-xs text-red-600">{erroMsg}</p>}
      </div>
    );
  }

  const c = resolucao.conteudo;
  const focadaNoutraCausa =
    causaAtual !== null && resolucao.categoria !== causaAtual;

  return (
    <div className="mt-4 rounded-lg border border-gray-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase tracking-wide text-violet-700">
          Resolução comentada
        </h3>
        <button
          className="btn-ghost px-2 py-1 text-[11px]"
          onClick={() => gerar(true)}
          disabled={gerando}
        >
          {gerando ? "Gerando…" : "Gerar de novo"}
        </button>
      </div>

      {focadaNoutraCausa && (
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-violet-50 px-3 py-2 text-xs text-gray-700">
          <span>
            A causa classificada é{" "}
            <strong>{AUTOPSIA_INFO[causaAtual].rotulo}</strong> — gere a
            versão focada nela:
          </span>
          <button
            className="btn-primary px-2 py-1 text-[11px]"
            onClick={() => gerar(true)}
            disabled={gerando}
          >
            {gerando ? "Gerando…" : "Gerar versão focada"}
          </button>
        </div>
      )}
      {resolucao.categoria && (
        <p className="mt-1 text-[11px] text-gray-500">
          Gerada a partir de: {AUTOPSIA_INFO[resolucao.categoria].rotulo}
        </p>
      )}

      <p className="mt-2 text-sm font-medium text-gray-900">{c.resumo}</p>

      {c.explicacao?.length > 0 && (
        <div className="mt-3">
          <h4 className={sub}>Resolução passo a passo</h4>
          <ol className="ml-5 mt-1 list-decimal space-y-1 text-sm text-gray-700">
            {c.explicacao.map((passo, i) => (
              <li key={i}>{passo}</li>
            ))}
          </ol>
        </div>
      )}

      {c.porQueErrou && (
        <div className="mt-3">
          <h4 className={sub}>
            {questao.correta
              ? "O que separa a correta das pegadinhas"
              : "Onde a sua resposta desviou"}
          </h4>
          <p className="mt-1 text-sm text-gray-700">{c.porQueErrou}</p>
        </div>
      )}

      {c.conceito && (
        <div className="mt-3">
          <h4 className={sub}>Conceito: {c.conceitoTitulo}</h4>
          <p className="mt-1 whitespace-pre-line text-sm text-gray-700">
            {c.conceito}
          </p>
          {c.conceitoPontos?.length > 0 && (
            <ul className="ml-5 mt-1 list-disc space-y-1 text-sm text-gray-700">
              {c.conceitoPontos.map((p, i) => (
                <li key={i}>{p}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      {c.macetes?.length > 0 && (
        <div className="mt-3">
          <h4 className={sub}>Macetes</h4>
          <ul className="ml-5 mt-1 list-disc space-y-1 text-sm text-gray-700">
            {c.macetes.map((m, i) => (
              <li key={i}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {c.direcaoEstudo?.length > 0 && (
        <div className="mt-3">
          <h4 className={sub}>Direção de estudo</h4>
          <ol className="ml-5 mt-1 list-decimal space-y-1 text-sm text-gray-700">
            {c.direcaoEstudo.map((passo, i) => (
              <li key={i}>{passo}</li>
            ))}
          </ol>
        </div>
      )}

      {c.exercicios?.length > 0 && (
        <div className="mt-4">
          <h4 className={sub}>Fixação — subindo de nível</h4>
          <div className="mt-2 space-y-2">
            {c.exercicios.map((ex) => (
              <div
                key={ex.nivel}
                className="rounded-lg border border-gray-200 bg-gray-50 p-3"
              >
                <p className="text-[11px] font-semibold uppercase tracking-wide text-violet-700">
                  {ex.rotulo}
                </p>
                <p className="mt-1 whitespace-pre-line text-sm text-gray-900">
                  {ex.enunciado}
                </p>
                <ul className="mt-2 space-y-1 text-xs text-gray-700">
                  {ex.alternativas.map((alt) => (
                    <li key={alt.letra}>
                      <strong>{alt.letra})</strong> {alt.texto}
                    </li>
                  ))}
                </ul>
                <details className="mt-2">
                  <summary className="cursor-pointer text-xs font-medium text-violet-700">
                    Ver resposta
                  </summary>
                  <p className="mt-1 text-xs text-gray-700">
                    <strong>Correta: {ex.correta}</strong>
                    {ex.explicacao ? ` — ${ex.explicacao}` : ""}
                  </p>
                </details>
              </div>
            ))}
          </div>
        </div>
      )}

      {erroMsg && <p className="mt-2 text-xs text-red-600">{erroMsg}</p>}
    </div>
  );
}
