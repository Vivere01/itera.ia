"use client";

import { useEffect, useMemo, useState } from "react";

type Questao = {
  id: string;
  materia: string;
  enunciado: string;
  gabarito: string;
  fonte: string | null;
};

export default function BancoPage() {
  const [questoes, setQuestoes] = useState<Questao[]>([]);
  const [filtro, setFiltro] = useState("Todas");

  // Upload
  const [texto, setTexto] = useState("");
  const [fonte, setFonte] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Cadastro manual
  const [manual, setManual] = useState(false);
  const [form, setForm] = useState({
    materia: "",
    enunciado: "",
    alt_a: "",
    alt_b: "",
    alt_c: "",
    alt_d: "",
    alt_e: "",
    gabarito: "A",
    fonte: "",
  });

  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  async function carregar() {
    const res = await fetch("/api/questoes");
    if (res.ok) setQuestoes(await res.json());
  }

  useEffect(() => {
    carregar();
  }, []);

  const materias = useMemo(() => {
    const set = new Set(questoes.map((q) => q.materia));
    return ["Todas", ...[...set].sort()];
  }, [questoes]);

  const filtradas = filtro === "Todas" ? questoes : questoes.filter((q) => q.materia === filtro);

  const porMateria = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const q of questoes) mapa.set(q.materia, (mapa.get(q.materia) ?? 0) + 1);
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]);
  }, [questoes]);

  async function enviarProva(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setMsg(null);
    try {
      const res = await fetch("/api/provas/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ texto, fonte: fonte || null }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ tipo: "erro", texto: json.erro ?? "Falha ao importar." });
        return;
      }
      const detalhe = json.porMateria
        .map((m: { nome: string; qtd: number }) => `${m.qtd}× ${m.nome}`)
        .join(", ");
      setMsg({
        tipo: "ok",
        texto: `${json.inseridas} questões importadas! Classificação: ${detalhe}`,
      });
      setTexto("");
      setFonte("");
      carregar();
    } finally {
      setEnviando(false);
    }
  }

  async function salvarManual(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    const res = await fetch("/api/questoes", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(form),
    });
    const json = await res.json();
    if (!res.ok) {
      setMsg({ tipo: "erro", texto: json.erro ?? "Erro ao salvar." });
      return;
    }
    setMsg({ tipo: "ok", texto: "Questão cadastrada!" });
    setForm({ ...form, enunciado: "", alt_a: "", alt_b: "", alt_c: "", alt_d: "", alt_e: "" });
    carregar();
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Banco de questões</h1>
          <p className="mt-1 text-sm text-gray-500">
            Suba provas antigas (colando o texto) ou cadastre questões uma a uma.
          </p>
        </div>
        <span className="text-sm text-gray-500">{questoes.length} questões</span>
      </div>

      {/* Resumo por matéria */}
      {porMateria.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {porMateria.map(([nome, qtd]) => (
            <span key={nome} className="chip">
              {nome} <strong className="text-violet-600">{qtd}</strong>
            </span>
          ))}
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

      {/* Upload de prova antiga */}
      <form onSubmit={enviarProva} className="card space-y-4 p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          📄 Subir prova antiga
        </h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div>
            <label className="label" htmlFor="fonte">Identificação (opcional)</label>
            <input
              id="fonte"
              className="input"
              placeholder='ex.: "TRT-SP 2022"'
              value={fonte}
              onChange={(e) => setFonte(e.target.value)}
            />
          </div>
        </div>
        <div>
          <label className="label" htmlFor="texto">Texto da prova</label>
          <textarea
            id="texto"
            className="input min-h-44 font-mono text-xs"
            placeholder={"Cole aqui a prova, no formato:\n\nQUESTÃO 1\nEnunciado da questão...\nA) alternativa A\nB) alternativa B\nC) alternativa C\nD) alternativa D\nE) alternativa E\nGabarito: C"}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            required
          />
          <p className="mt-1.5 text-[11px] text-gray-500">
            A classificação por matéria é automática — você pode ajustar depois.
          </p>
        </div>
        <button type="submit" className="btn-primary" disabled={enviando}>
          {enviando ? "Importando..." : "Importar questões"}
        </button>
      </form>

      {/* Cadastro manual */}
      <div className="card p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            ✏️ Cadastrar questão manualmente
          </h2>
          <button type="button" className="btn-ghost" onClick={() => setManual((v) => !v)}>
            {manual ? "Fechar" : "Abrir"}
          </button>
        </div>

        {manual && (
          <form onSubmit={salvarManual} className="mt-4 space-y-3 animate-fade-up">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px]">
              <div>
                <label className="label">Matéria</label>
                <input
                  className="input"
                  placeholder='ex.: "Direito Administrativo"'
                  value={form.materia}
                  onChange={(e) => setForm({ ...form, materia: e.target.value })}
                />
              </div>
              <div>
                <label className="label">Gabarito</label>
                <select
                  className="input"
                  value={form.gabarito}
                  onChange={(e) => setForm({ ...form, gabarito: e.target.value })}
                >
                  {["A", "B", "C", "D", "E"].map((l) => (
                    <option key={l} value={l}>{l}</option>
                  ))}
                </select>
              </div>
            </div>
            <div>
              <label className="label">Enunciado</label>
              <textarea
                className="input min-h-24"
                value={form.enunciado}
                onChange={(e) => setForm({ ...form, enunciado: e.target.value })}
                required
              />
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {(["alt_a", "alt_b", "alt_c", "alt_d", "alt_e"] as const).map((campo, i) => (
                <div key={campo}>
                  <label className="label">Alternativa {String.fromCharCode(65 + i)}{i < 2 ? " *" : ""}</label>
                  <input
                    className="input"
                    value={form[campo]}
                    onChange={(e) => setForm({ ...form, [campo]: e.target.value })}
                    required={i < 2}
                  />
                </div>
              ))}
            </div>
            <button type="submit" className="btn-primary">Salvar questão</button>
          </form>
        )}
      </div>

      {/* Lista */}
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <h2 className="mr-2 text-sm font-semibold uppercase tracking-wide text-gray-500">
            Questões
          </h2>
          {materias.map((m) => (
            <button
              key={m}
              onClick={() => setFiltro(m)}
              className={`chip transition ${
                filtro === m
                  ? "border-violet-300 bg-violet-50 text-violet-700"
                  : "hover:bg-gray-100"
              }`}
            >
              {m}
            </button>
          ))}
        </div>

        {filtradas.length === 0 ? (
          <div className="card p-6 text-sm text-gray-500">
            Nenhuma questão ainda. Suba uma prova antiga acima para começar.
          </div>
        ) : (
          <div className="space-y-2">
            {filtradas.slice(0, 50).map((q) => (
              <details key={q.id} className="card p-4">
                <summary className="cursor-pointer text-sm">
                  <span className="mr-2 chip">{q.materia}</span>
                  {q.enunciado.slice(0, 110)}
                  {q.enunciado.length > 110 && "…"}
                </summary>
                <div className="mt-3 flex items-center gap-3 text-xs text-gray-600">
                  <span className="chip border-emerald-200 text-emerald-700">
                    Gabarito: {q.gabarito}
                  </span>
                  {q.fonte && <span>{q.fonte}</span>}
                </div>
              </details>
            ))}
            {filtradas.length > 50 && (
              <p className="text-center text-xs text-gray-500">
                Mostrando 50 de {filtradas.length} — use os filtros de matéria.
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
