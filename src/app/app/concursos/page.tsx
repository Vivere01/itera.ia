"use client";

import { useEffect, useState } from "react";

type EditalInfo = {
  banca: string | null;
  bancaConfianca: number;
  tempoProvaMin: number | null;
  materias: string[];
  orgao: string | null;
  cargo: string | null;
  fonte: "ia" | "heuristica";
};

type Concurso = {
  id: string;
  nome: string;
  banca: string | null;
  orgao: string | null;
  cargo: string | null;
  tempo_prova_min: number | null;
  qtd_materias: number;
  qtd_questoes: number;
};

export default function ConcursosPage() {
  const [concursos, setConcursos] = useState<Concurso[]>([]);
  const [nome, setNome] = useState("");
  const [edital, setEdital] = useState("");
  const [info, setInfo] = useState<EditalInfo | null>(null);
  const [analisando, setAnalisando] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [iaAtiva, setIaAtiva] = useState<boolean | null>(null);
  const [confirmandoId, setConfirmandoId] = useState<string | null>(null);
  const [excluindoId, setExcluindoId] = useState<string | null>(null);

  async function carregar() {
    const res = await fetch("/api/concursos");
    if (res.ok) setConcursos(await res.json());
  }

  useEffect(() => {
    fetch("/api/concursos")
      .then((r) => (r.ok ? r.json() : []))
      .then((cs: Concurso[]) => setConcursos(cs))
      .catch(() => {});
    fetch("/api/ia/edital")
      .then((r) => r.json())
      .then((j) => setIaAtiva(!!j.iaAtiva))
      .catch(() => setIaAtiva(false));
  }, []);

  async function analisar() {
    if (edital.trim().length < 30) {
      setMsg({ tipo: "erro", texto: "Cole pelo menos um trecho do edital (30+ caracteres)." });
      return;
    }
    setAnalisando(true);
    setMsg(null);
    try {
      const res = await fetch("/api/ia/edital", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto: edital }),
      });
      if (!res.ok) throw new Error();
      const dados: EditalInfo = await res.json();
      setInfo(dados);
      if (!nome) {
        const orgao = dados.orgao?.slice(0, 60) ?? "";
        setNome(orgao || "Meu concurso");
      }
    } catch {
      setMsg({ tipo: "erro", texto: "Falha ao analisar o edital. Tente novamente." });
    } finally {
      setAnalisando(false);
    }
  }

  async function excluir(concurso: Concurso) {
    setExcluindoId(concurso.id);
    setMsg(null);
    try {
      const res = await fetch(`/api/concursos?id=${encodeURIComponent(concurso.id)}`, {
        method: "DELETE",
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(json?.erro ?? "Não foi possível excluir o concurso.");
      }
      setConcursos((lista) => lista.filter((c) => c.id !== concurso.id));
      setConfirmandoId(null);
      setMsg({
        tipo: "ok",
        texto: `Concurso "${concurso.nome}" excluído. As questões e simulados foram preservados, apenas desvinculados.`,
      });
    } catch (e) {
      setMsg({
        tipo: "erro",
        texto: e instanceof Error ? e.message : "Não foi possível excluir o concurso.",
      });
      setConfirmandoId(null);
    } finally {
      setExcluindoId(null);
    }
  }

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    if (!nome.trim()) {
      setMsg({ tipo: "erro", texto: "Informe o nome do concurso." });
      return;
    }
    setSalvando(true);
    setMsg(null);
    try {
      const res = await fetch("/api/concursos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nome,
          banca: info?.banca ?? null,
          orgao: info?.orgao ?? null,
          cargo: info?.cargo ?? null,
          tempoProvaMin: info?.tempoProvaMin ?? null,
          edital: edital || null,
          materias: info?.materias ?? [],
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ tipo: "erro", texto: json.erro ?? "Erro ao salvar." });
        return;
      }
      setMsg({ tipo: "ok", texto: `Concurso salvo com ${info?.materias.length ?? 0} matérias!` });
      setNome("");
      setEdital("");
      setInfo(null);
      carregar();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div>
        <h1 className="text-2xl font-bold">Concursos alvo</h1>
        <p className="mt-1 text-sm text-gray-500">
          Cadastre o concurso e cole o edital — a ITERA.IA detecta banca, tempo e matérias.
        </p>
      </div>

      {/* Formulário */}
      <form onSubmit={salvar} className="card space-y-5 p-4 sm:p-6">
        <div>
          <label className="label" htmlFor="nome">Nome do concurso</label>
          <input
            id="nome"
            className="input"
            placeholder='ex.: "Tribunal de Contas — Analista 2026"'
            value={nome}
            onChange={(e) => setNome(e.target.value)}
          />
        </div>

        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <label className="label mb-0" htmlFor="edital">Colar edital</label>
            <span className="text-[11px] text-gray-500">
              {iaAtiva === null
                ? "verificando IA…"
                : iaAtiva
                  ? "✦ IA ativa"
                  : "⚙ modo heurístico (sem chave de IA)"}
            </span>
          </div>
          <textarea
            id="edital"
            className="input min-h-40 font-mono text-xs"
            placeholder={"Cole aqui o edital completo (ou um trecho com banca, tempo de prova e matérias)..."}
            value={edital}
            onChange={(e) => setEdital(e.target.value)}
          />
          <button
            type="button"
            onClick={analisar}
            disabled={analisando}
            className="btn-ghost mt-3"
          >
            {analisando ? "Analisando com IA…" : "✦ Analisar edital"}
          </button>
        </div>

        {/* Resultado da análise */}
        {info && (
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 animate-fade-up">
            <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
              Análise {info.fonte === "ia" ? "por IA" : "heurística"}
            </p>
            <div className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <Campo label="Banca" valor={info.banca ?? "não detectada"} />
              <Campo label="Tempo de prova" valor={info.tempoProvaMin ? `${info.tempoProvaMin} minutos` : "não detectado"} />
              <Campo label="Órgão" valor={info.orgao ?? "—"} />
              <Campo label="Cargo" valor={info.cargo ?? "—"} />
            </div>
            {info.materias.length > 0 && (
              <div className="mt-3">
                <p className="text-xs text-gray-600">Matérias detectadas ({info.materias.length}):</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {info.materias.map((m) => (
                    <span key={m} className="chip border-violet-200">{m}</span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {msg && (
          <p
            className={`rounded-lg px-3 py-2 text-sm ${
              msg.tipo === "ok"
                ? "border border-emerald-200 bg-emerald-50 text-emerald-700"
                : "border border-red-200 bg-red-50 text-red-600"
            }`}
          >
            {msg.texto}
          </p>
        )}

        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={salvando}>
          {salvando ? "Salvando..." : "Salvar concurso"}
        </button>
      </form>

      {/* Lista */}
      <div>
        <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
          Seus concursos
        </h2>
        {concursos.length === 0 ? (
          <div className="card p-6 text-sm text-gray-500">
            Nenhum concurso ainda — cole um edital acima para começar.
          </div>
        ) : (
          <div className="space-y-3">
            {concursos.map((c) => (
              <div key={c.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                <div className="min-w-0 flex-1">
                  <p className="font-medium">{c.nome}</p>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {c.banca && <span className="chip">{c.banca}</span>}
                    {c.cargo && <span className="chip">{c.cargo}</span>}
                    {c.tempo_prova_min && <span className="chip">⏱ {c.tempo_prova_min} min</span>}
                    <span className="chip">{c.qtd_materias} matérias</span>
                    <span className="chip">{c.qtd_questoes} questões</span>
                  </div>
                  {confirmandoId === c.id && (
                    <div className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2">
                      <p className="text-xs leading-relaxed text-red-800">
                        Excluir este concurso? As questões e simulados vinculados serão
                        preservados e apenas desvinculados.
                      </p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="inline-flex min-h-11 items-center justify-center rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white transition hover:bg-red-700 disabled:opacity-50"
                          onClick={() => excluir(c)}
                          disabled={excluindoId === c.id}
                        >
                          {excluindoId === c.id ? "Excluindo…" : "Sim, excluir"}
                        </button>
                        <button
                          type="button"
                          className="btn-ghost"
                          onClick={() => setConfirmandoId(null)}
                          disabled={excluindoId === c.id}
                        >
                          Voltar
                        </button>
                      </div>
                    </div>
                  )}
                </div>
                {confirmandoId !== c.id && (
                  <button
                    type="button"
                    className="inline-flex min-h-11 items-center justify-center rounded-xl border border-red-200 bg-white px-4 py-2 text-sm font-semibold text-red-600 transition hover:bg-red-50"
                    onClick={() => {
                      setMsg(null);
                      setConfirmandoId(c.id);
                    }}
                    aria-label={`Excluir concurso ${c.nome}`}
                  >
                    Excluir
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function Campo({ label, valor }: { label: string; valor: string }) {
  return (
    <div>
      <p className="text-[11px] uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-0.5 font-medium text-gray-900">{valor}</p>
    </div>
  );
}
