"use client";

import { useEffect, useMemo, useState } from "react";

type Questao = {
  id: string;
  materia: string;
  enunciado: string;
  gabarito: string;
  formato?: "multipla" | "certo_errado";
  fonte: string | null;
  criado_em?: string;
};

/**
 * Nome do banco (prova importada) a partir da `fonte` gravada na questão:
 * "TRT-SP 2022 — Q12" → "TRT-SP 2022". Sem identificação ("Q12", null) e
 * questões geradas por IA caem em bancos próprios.
 */
function nomeBanco(fonte: string | null): string {
  const f = (fonte ?? "").trim();
  if (!f) return "Sem identificação";
  if (/^IA\s*—/.test(f)) return "Geradas por IA";
  const semQ = f.replace(/\s*—\s*Q\d+\s*$/i, "").trim();
  if (!semQ || /^Q\d+$/i.test(semQ)) return "Sem identificação";
  return semQ;
}

/** Arquivos acima do limite de corpo da plataforma (~4,5 MB) vão fatiados. */
const LIMITE_ENVIO_DIRETO = 3_500_000;

async function blobParaB64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let bin = "";
  const CH = 0x8000;
  for (let i = 0; i < buf.length; i += CH) {
    bin += String.fromCharCode(...buf.subarray(i, i + CH));
  }
  return btoa(bin);
}

async function lerArquivoFatiado(arquivo: File) {
  const uploadId = crypto.randomUUID();
  const TAM = 1_000_000;
  const total = Math.ceil(arquivo.size / TAM);
  if (total > 60) {
    throw new Error("Arquivo muito grande (máx. aprox. 60 MB). Divida a prova em partes menores.");
  }
  for (let parte = 0; parte < total; parte++) {
    const dadosB64 = await blobParaB64(arquivo.slice(parte * TAM, (parte + 1) * TAM));
    const r = await fetch("/api/provas/upload-chunk", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ uploadId, parte, total, dadosB64 }),
    });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(j?.erro ?? "Falha no envio de arquivo grande.");
  }
  const r = await fetch("/api/provas/upload-finalizar", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ uploadId, nome: arquivo.name }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(j?.erro ?? "Falha ao ler o arquivo.");
  return j;
}

export default function BancoPage() {
  const [questoes, setQuestoes] = useState<Questao[]>([]);
  const [filtro, setFiltro] = useState("Todas");
  const [bancoAberto, setBancoAberto] = useState<string | null>(null);

  // Upload
  const [texto, setTexto] = useState("");
  const [fonte, setFonte] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [extraindo, setExtraindo] = useState(false);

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
    formato: "multipla",
    fonte: "",
  });

  // Geração no estilo das importadas
  const [gerarAberto, setGerarAberto] = useState(false);
  const [gerarMateria, setGerarMateria] = useState("");
  const [gerarQtd, setGerarQtd] = useState(5);
  const [gerando, setGerando] = useState(false);

  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  async function carregar() {
    const res = await fetch("/api/questoes");
    if (res.ok) setQuestoes(await res.json());
  }

  useEffect(() => {
    fetch("/api/questoes")
      .then((r) => (r.ok ? r.json() : []))
      .then((qs: Questao[]) => setQuestoes(qs))
      .catch(() => {});
  }, []);

  /** Bancos = uma prova importada cada (agrupado pela fonte), mais recentes primeiro. */
  const bancos = useMemo(() => {
    const mapa = new Map<
      string,
      {
        nome: string;
        questoes: Questao[];
        materias: Map<string, number>;
        semGabarito: number;
        ultima: string | null;
      }
    >();
    for (const q of questoes) {
      const nome = nomeBanco(q.fonte);
      let b = mapa.get(nome);
      if (!b) {
        b = { nome, questoes: [], materias: new Map(), semGabarito: 0, ultima: null };
        mapa.set(nome, b);
      }
      b.questoes.push(q);
      b.materias.set(q.materia, (b.materias.get(q.materia) ?? 0) + 1);
      if (q.gabarito === "X") b.semGabarito++;
      if (q.criado_em && (!b.ultima || q.criado_em > b.ultima)) b.ultima = q.criado_em;
    }
    return [...mapa.values()].sort(
      (a, b2) => (b2.ultima ?? "").localeCompare(a.ultima ?? "") || a.nome.localeCompare(b2.nome)
    );
  }, [questoes]);

  const banco = bancoAberto ? (bancos.find((b) => b.nome === bancoAberto) ?? null) : null;

  const abrirBanco = (nome: string) => {
    setBancoAberto(nome);
    setFiltro("Todas");
  };

  const materias = useMemo(() => {
    if (!banco) return ["Todas"];
    return ["Todas", ...[...banco.materias.keys()].sort()];
  }, [banco]);

  const filtradas = !banco
    ? []
    : filtro === "Todas"
      ? banco.questoes
      : banco.questoes.filter((q) => q.materia === filtro);

  const porMateria = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const q of questoes) mapa.set(q.materia, (mapa.get(q.materia) ?? 0) + 1);
    return [...mapa.entries()].sort((a, b) => b[1] - a[1]);
  }, [questoes]);

  /** Lê um arquivo (.txt/.pdf) e joga o texto na caixa para revisão. */
  async function lerArquivo(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const arquivo = input.files?.[0];
    if (!arquivo) return;

    setMsg(null);
    setExtraindo(true);
    try {
      let json: any;
      if (arquivo.size > LIMITE_ENVIO_DIRETO) {
        json = await lerArquivoFatiado(arquivo);
      } else {
        const fd = new FormData();
        fd.append("arquivo", arquivo);
        const res = await fetch("/api/provas/extract", { method: "POST", body: fd });
        json = await res.json().catch(() => ({}));
        if (!res.ok) {
          setMsg({ tipo: "erro", texto: json.erro ?? "Falha ao ler o arquivo." });
          return;
        }
      }
      const conteudo = String(json.texto ?? "");
      if (!conteudo.trim()) {
        setMsg({ tipo: "erro", texto: "O arquivo não contém texto legível." });
        return;
      }
      setTexto((atual) => (atual.trim() ? `${atual}\n\n${conteudo}` : conteudo));
      // Sugere o nome do banco a partir do arquivo (usuário pode ajustar).
      if (!fonte.trim() && json.nome) {
        const nomeSugerido = String(json.nome)
          .replace(/\.[^.]+$/, "")
          .replace(/[-_]+/g, " ")
          .trim();
        if (nomeSugerido) setFonte(nomeSugerido);
      }
      setMsg({
        tipo: json.aviso ? "erro" : "ok",
        texto: `Arquivo "${json.nome}" lido${
          json.paginas ? ` (${json.paginas} páginas)` : ""
        }. Revise o texto abaixo e clique em "Importar questões".${
          json.aviso ? ` Atenção: ${json.aviso}` : ""
        }`,
      });
    } catch (e) {
      setMsg({
        tipo: "erro",
        texto:
          e instanceof Error && e.message
            ? e.message
            : "Erro ao enviar o arquivo. Tente novamente.",
      });
    } finally {
      setExtraindo(false);
      input.value = "";
    }
  }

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
      const detalhe = (json.porMateria ?? [])
        .map((m: { nome: string; qtd: number }) => `${m.qtd}× ${m.nome}`)
        .join(", ");
      const extras = [
        json.metodo === "ia"
          ? "formato novo reconhecido automaticamente"
          : "",
        json.duplicadas ? `${json.duplicadas} já estavam no banco (ignoradas)` : "",
        json.ignoradas ? `${json.ignoradas} inválidas (ignoradas)` : "",
        json.aviso ?? "",
      ]
        .filter(Boolean)
        .join(" · ");
      setMsg({
        tipo: "ok",
        texto: `${json.inseridas} questões importadas! Classificação: ${detalhe}${
          extras ? ` · ${extras}` : ""
        }`,
      });
      const bancoImportado = nomeBanco(fonte.trim() || null);
      setTexto("");
      setFonte("");
      carregar();
      abrirBanco(bancoImportado);
      requestAnimationFrame(() =>
        document.getElementById("bancos")?.scrollIntoView({ behavior: "smooth", block: "start" })
      );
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
    setForm({
      ...form,
      enunciado: "",
      alt_a: "",
      alt_b: "",
      alt_c: "",
      alt_d: "",
      alt_e: "",
      gabarito: "A",
      formato: "multipla",
    });
    carregar();
  }

  /** Cria questões novas usando as já importadas como modelo de estilo. */
  async function enviarGeracao(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    setGerando(true);
    try {
      const res = await fetch("/api/questoes/gerar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ materia: gerarMateria, qtd: gerarQtd }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ tipo: "erro", texto: json.erro ?? "Erro ao gerar questões." });
        return;
      }
      setMsg({
        tipo: "ok",
        texto: `${json.inseridas} questões novas criadas no estilo de "${gerarMateria}"!`,
      });
      carregar();
    } catch {
      setMsg({ tipo: "erro", texto: "Erro ao gerar questões. Tente novamente." });
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Banco de questões</h1>
          <p className="mt-1 text-sm text-gray-500">
            Suba provas antigas (colando o texto ou enviando um arquivo .txt/.pdf)
            ou cadastre questões uma a uma.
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
      <form onSubmit={enviarProva} className="card space-y-4 p-4 sm:p-6">
        <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
          📄 Subir prova antiga
        </h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_200px]">
          <div>
            <label className="label" htmlFor="fonte">Nome deste banco de questões</label>
            <input
              id="fonte"
              className="input"
              placeholder='ex.: "TRT-SP 2022"'
              value={fonte}
              onChange={(e) => setFonte(e.target.value)}
            />
            <p className="mt-1 text-[11px] text-gray-500">
              Cada importação vira uma seção com este nome no seu banco — clique para ver só as questões dela.
            </p>
          </div>
        </div>

        {/* Importar arquivo (.txt / .pdf) */}
        <div className="rounded-xl border border-dashed border-gray-300 bg-gray-50/70 px-4 py-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs leading-relaxed text-gray-600">
              <strong className="font-semibold text-gray-700">Tem o arquivo?</strong>{" "}
              Envie um <code className="rounded bg-white px-1 py-0.5 text-[11px]">.txt</code> ou{" "}
              <code className="rounded bg-white px-1 py-0.5 text-[11px]">.pdf</code> — o texto
              aparece na caixa abaixo para você revisar antes de importar.
            </p>
            <label
              htmlFor="arquivo-prova"
              className={`btn-ghost shrink-0 ${extraindo ? "pointer-events-none opacity-60" : ""}`}
            >
              {extraindo ? "⏳ Lendo arquivo..." : "📎 Escolher arquivo"}
            </label>
            <input
              id="arquivo-prova"
              type="file"
              accept=".txt,.text,.md,.csv,.pdf,text/plain,application/pdf"
              className="sr-only"
              onChange={lerArquivo}
              disabled={extraindo}
            />
          </div>
        </div>

        <div>
          <label className="label" htmlFor="texto">Texto da prova</label>
          <textarea
            id="texto"
            className="input min-h-44 font-mono text-xs"
            placeholder={"Cole aqui a prova objetiva (múltipla escolha A–E/A–D ou Certo/Errado C/E ou V/F), no formato:\n\nQUESTÃO 1\nEnunciado da questão...\nA) alternativa A\nB) alternativa B\nC) alternativa C\nD) alternativa D\nE) alternativa E\nGabarito: C\n\nOu itens Certo/Errado numerados, sem alternativas."}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            required
          />
          <p className="mt-1.5 text-[11px] text-gray-500">
            A classificação por matéria é automática — você pode ajustar depois.
          </p>
        </div>
        <button type="submit" className="btn-primary w-full sm:w-auto" disabled={enviando}>
          {enviando ? "Importando..." : "Importar questões"}
        </button>
      </form>

      {/* Cadastro manual */}
      <div className="card p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            ✏️ Cadastrar questão manualmente
          </h2>
          <button type="button" className="btn-ghost" onClick={() => setManual((v) => !v)}>
            {manual ? "Fechar" : "Abrir"}
          </button>
        </div>

        {manual && (
          <form onSubmit={salvarManual} className="mt-4 space-y-3 animate-fade-up">
            <div className="grid gap-3 sm:grid-cols-[1fr_180px_180px]">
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
                <label className="label">Formato</label>
                <select
                  className="input"
                  value={form.formato}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      formato: e.target.value,
                      gabarito: e.target.value === "certo_errado" ? "A" : "A",
                    })
                  }
                >
                  <option value="multipla">Múltipla escolha A–E</option>
                  <option value="certo_errado">Certo/Errado</option>
                </select>
              </div>
              <div>
                <label className="label">Gabarito</label>
                <select
                  className="input"
                  value={form.gabarito}
                  onChange={(e) => setForm({ ...form, gabarito: e.target.value })}
                >
                  {(form.formato === "certo_errado" ? ["A", "B"] : ["A", "B", "C", "D", "E"]).map((l) => (
                    <option key={l} value={l}>
                      {form.formato === "certo_errado"
                        ? l === "A"
                          ? "A — Certo"
                          : "B — Errado"
                        : l}
                    </option>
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
            {form.formato === "certo_errado" ? (
              <p className="rounded-lg bg-violet-50 px-3 py-2 text-xs leading-relaxed text-violet-700">
                No formato Certo/Errado, A = Certo e B = Errado. Não é preciso
                preencher alternativas.
              </p>
            ) : (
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
            )}
            <button type="submit" className="btn-primary">Salvar questão</button>
          </form>
        )}
      </div>

      {/* Geração no estilo das importadas */}
      <div className="card p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            ✨ Gerar questões no estilo das importadas
          </h2>
          <button
            type="button"
            className="btn-ghost"
            onClick={() => setGerarAberto((v) => !v)}
          >
            {gerarAberto ? "Fechar" : "Abrir"}
          </button>
        </div>
        <p className="mt-2 text-xs leading-relaxed text-gray-500">
          Usa as questões que você importou da prova como modelo e cria novas
          no mesmo padrão de enunciado — para os simulados ficarem no estilo
          da banca real.
        </p>

        {gerarAberto && (
          <form onSubmit={enviarGeracao} className="mt-4 flex flex-col gap-3 animate-fade-up sm:flex-row sm:flex-wrap sm:items-end">
            <div>
              <label className="label" htmlFor="gerar-materia">Matéria</label>
              <select
                id="gerar-materia"
                className="input"
                value={gerarMateria}
                onChange={(e) => setGerarMateria(e.target.value)}
                required
              >
                <option value="">— escolha —</option>
                {porMateria.map(([nome, qtd]) => (
                  <option key={nome} value={nome}>
                    {nome} ({qtd})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="gerar-qtd">Quantidade</label>
              <input
                id="gerar-qtd"
                type="number"
                min={1}
                max={20}
                className="input w-24"
                value={gerarQtd}
                onChange={(e) => setGerarQtd(Math.max(1, Math.min(20, Number(e.target.value) || 1)))}
              />
            </div>
            <button
              type="submit"
              className="btn-primary w-full sm:w-auto"
              disabled={gerando || !gerarMateria || questoes.length === 0}
            >
              {gerando ? "⏳ Gerando..." : "Gerar questões"}
            </button>
            {questoes.length === 0 && (
              <p className="w-full text-xs text-amber-700">
                Importe uma prova antiga primeiro — ela vira o modelo das questões geradas.
              </p>
            )}
          </form>
        )}
      </div>

      {/* Bancos por prova importada */}
      <div id="bancos" className="scroll-mt-6">
        {!banco ? (
          <>
            <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-500">
              📚 Meus bancos de questões
            </h2>
            {bancos.length === 0 ? (
              <div className="card p-6 text-sm text-gray-500">
                Nenhuma questão ainda. Suba uma prova antiga acima para começar — cada
                importação aparece aqui como um banco separado.
              </div>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {bancos.map((b) => {
                  const topMaterias = [...b.materias.entries()]
                    .sort((x, y) => y[1] - x[1])
                    .slice(0, 3);
                  return (
                    <button
                      key={b.nome}
                      type="button"
                      onClick={() => abrirBanco(b.nome)}
                      className="card p-4 text-left transition hover:border-violet-300 hover:shadow-sm"
                    >
                      <p className="truncate text-sm font-semibold text-gray-900" title={b.nome}>
                        📁 {b.nome}
                      </p>
                      <p className="mt-1 text-xs text-gray-500">
                        {b.questoes.length} questões
                        {b.materias.size > 1 ? ` · ${b.materias.size} matérias` : ""}
                        {b.ultima
                          ? ` · última em ${new Date(b.ultima).toLocaleDateString("pt-BR")}`
                          : ""}
                      </p>
                      <div className="mt-3 flex flex-wrap gap-1.5">
                        {topMaterias.map(([nome, qtd]) => (
                          <span key={nome} className="chip">
                            {nome} <strong className="text-violet-600">{qtd}</strong>
                          </span>
                        ))}
                        {b.materias.size > 3 && (
                          <span className="chip">+{b.materias.size - 3}</span>
                        )}
                        {b.semGabarito > 0 && (
                          <span className="chip border-amber-200 bg-amber-50 text-amber-700">
                            {b.semGabarito} sem gabarito
                          </span>
                        )}
                      </div>
                      <p className="mt-3 text-xs font-medium text-violet-700">Ver questões →</p>
                    </button>
                  );
                })}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="mb-3 flex flex-wrap items-center gap-3">
              <button
                type="button"
                className="btn-ghost"
                onClick={() => setBancoAberto(null)}
              >
                ← Meus bancos
              </button>
              <div className="min-w-0">
                <h2 className="truncate text-lg font-bold text-gray-900" title={banco.nome}>
                  📁 {banco.nome}
                </h2>
                <p className="text-xs text-gray-500">
                  {banco.questoes.length} questões · {banco.materias.size}{" "}
                  {banco.materias.size === 1 ? "matéria" : "matérias"}
                  {banco.semGabarito > 0
                    ? ` · ${banco.semGabarito} sem gabarito`
                    : ""}
                </p>
              </div>
            </div>

            <div className="mb-3 flex flex-wrap items-center gap-2">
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
                Nenhuma questão desta matéria neste banco.
              </div>
            ) : (
              <div className="space-y-2">
                {filtradas.slice(0, 50).map((q) => (
                  <details key={q.id} className="card p-3 sm:p-4">
                    <summary className="cursor-pointer text-sm">
                      <span className="mr-2 chip">{q.materia}</span>
                      {q.enunciado.slice(0, 110)}
                      {q.enunciado.length > 110 && "…"}
                    </summary>
                    <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-gray-600">
                      <span className="chip border-emerald-200 text-emerald-700">
                        Gabarito:{" "}
                        {q.gabarito === "X"
                          ? "não informado"
                          : q.formato === "certo_errado"
                            ? q.gabarito === "A"
                              ? "A — Certo"
                              : "B — Errado"
                            : q.gabarito}
                      </span>
                      {q.formato === "certo_errado" && (
                        <span className="chip border-violet-200 bg-violet-50 text-violet-700">
                          Certo/Errado
                        </span>
                      )}
                      {q.fonte && <span>{q.fonte}</span>}
                    </div>
                  </details>
                ))}
                {filtradas.length > 50 && (
                  <p className="text-center text-xs text-gray-500">
                    Mostrando 50 de {filtradas.length} neste banco — use os filtros de matéria.
                  </p>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
