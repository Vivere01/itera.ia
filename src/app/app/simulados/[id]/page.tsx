"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";

type Alternativa = { letra: string; texto: string };
type QuestaoProva = {
  ordem: number;
  id: string;
  materia: string;
  enunciado: string;
  alternativas: Alternativa[];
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
    resposta: string | null;
    correta: boolean;
  }>;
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
        body: JSON.stringify({ respostas }),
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
    if (segundos <= 0) {
      entregar();
      return;
    }
    const t = setTimeout(() => setSegundos((s) => (s ?? 1) - 1), 1000);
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
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="text-center sm:text-left">
            {simulado.banca && (
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-violet-700">
                {simulado.banca}
              </p>
            )}
            {simulado.concurso_nome && (
              <p className="mt-0.5 text-sm font-semibold">{simulado.concurso_nome}</p>
            )}
            <p className="text-xs text-gray-600">{simulado.titulo}</p>
            {simulado.cargo && (
              <p className="text-[11px] text-gray-500">{simulado.cargo}</p>
            )}
          </div>
          <div
            className={`rounded-lg border px-4 py-2 text-center font-mono ${
              urgentes
                ? "border-red-300 bg-red-50 text-red-700"
                : "border-violet-200 bg-violet-50 text-violet-700"
            }`}
          >
            <p className="text-[10px] uppercase tracking-wide opacity-70">Tempo</p>
            <p className="text-xl font-bold">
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
              className={`h-8 w-8 rounded-md text-xs font-medium transition ${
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
        <div className="card p-5 lg:p-6">
          <div className="flex items-center justify-between">
            <span className="chip">Questão {q.ordem}</span>
            <span className="chip">{q.materia}</span>
          </div>
          <p className="mt-4 whitespace-pre-line text-sm leading-relaxed text-gray-900">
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
                  className={`flex w-full items-start gap-3 rounded-lg border px-4 py-3 text-left text-sm transition ${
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

          {q.fonte && (
            <p className="mt-4 text-[11px] text-gray-600">Fonte: {q.fonte}</p>
          )}
        </div>
      )}

      {/* Ações */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          className="btn-ghost"
          onClick={() => setAtual((a) => Math.max(0, a - 1))}
          disabled={atual === 0}
        >
          ← Anterior
        </button>

        {atual < questoes.length - 1 ? (
          <button className="btn-ghost" onClick={() => setAtual((a) => a + 1)}>
            Próxima →
          </button>
        ) : (
          <button className="btn-primary" onClick={() => setConfirmar(true)}>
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
            <div className="flex gap-3">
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

function ResultadoView({ r }: { r: Resultado }) {
  const { tentativa, porMateria, questoes } = r;
  const nota = Number(tentativa.nota);

  return (
    <div className="space-y-6 animate-fade-up">
      {/* Cabeçalho do resultado */}
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-5 text-center">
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
          className={`mt-5 text-6xl font-bold ${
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
      <div className="card p-5">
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

      {/* Revisão questão a questão */}
      <div className="space-y-3">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          Revisão — gabarito
        </h2>
        {questoes.map((q) => (
          <details key={q.questaoId} className="card p-4">
            <summary className="cursor-pointer text-sm">
              <span
                className={`mr-2 chip ${
                  q.correta
                    ? "border-emerald-200 text-emerald-700"
                    : "border-red-200 text-red-600"
                }`}
              >
                {q.ordem} · {q.correta ? "✓ certo" : q.resposta ? "✗ errado" : "○ branco"}
              </span>
              <span className="text-gray-700">{q.enunciado.slice(0, 100)}…</span>
            </summary>
            <div className="mt-3 space-y-1.5 text-xs">
              {q.alternativas.map((alt) => (
                <p
                  key={alt.letra}
                  className={
                    alt.letra === q.gabarito
                      ? "text-emerald-700"
                      : alt.letra === q.resposta
                        ? "text-red-600"
                        : "text-gray-600"
                  }
                >
                  <strong>{alt.letra})</strong> {alt.texto}
                  {alt.letra === q.gabarito && "  ← gabarito"}
                  {alt.letra === q.resposta && !q.correta && "  ← sua resposta"}
                </p>
              ))}
            </div>
          </details>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link href="/app/simulados/novo" className="btn-primary">
          Novo simulado
        </Link>
        <Link href="/app/cerebro" className="btn-ghost">
          Ver Cérebro Graft
        </Link>
        <Link href="/app/simulados" className="btn-ghost">
          Voltar
        </Link>
      </div>
    </div>
  );
}
