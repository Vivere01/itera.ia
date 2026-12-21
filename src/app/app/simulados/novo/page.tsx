"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";

type Questao = { id: string; materia: string };
type Concurso = { id: string; nome: string; tempo_prova_min: number | null };

/** Pedido pode passar do banco: a diferença é gerada no estilo das importadas. */
const LIMITE_POR_MATERIA = 60;

export default function NovoSimuladoPage() {
  const router = useRouter();
  const [questoes, setQuestoes] = useState<Questao[]>([]);
  const [concursos, setConcursos] = useState<Concurso[]>([]);

  const [titulo, setTitulo] = useState("");
  const [tempoMin, setTempoMin] = useState(60);
  const [concursoId, setConcursoId] = useState("");
  const [porMateria, setPorMateria] = useState<Record<string, number>>({});
  const [completarComIa, setCompletarComIa] = useState(true);
  const [gerando, setGerando] = useState(false);
  const [msg, setMsg] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);

  useEffect(() => {
    fetch("/api/questoes")
      .then((r) => (r.ok ? r.json() : []))
      .then((qs: Questao[]) => setQuestoes(qs))
      .catch(() => {});
    fetch("/api/concursos")
      .then((r) => (r.ok ? r.json() : []))
      .then((cs: Concurso[]) => {
        setConcursos(cs);
        if (cs[0]) {
          setConcursoId(cs[0].id);
          if (cs[0].tempo_prova_min) setTempoMin(cs[0].tempo_prova_min);
        }
      })
      .catch(() => {});
  }, []);

  // Matérias disponíveis = matérias existentes no banco
  const disponiveis = useMemo(() => {
    const mapa = new Map<string, number>();
    for (const q of questoes) mapa.set(q.materia, (mapa.get(q.materia) ?? 0) + 1);
    return [...mapa.entries()].sort((a, b) => a[0].localeCompare(b[0]));
  }, [questoes]);

  const totalPedido = Object.values(porMateria).reduce((a, b) => a + b, 0);

  // Quantas o banco não tem e precisarão ser geradas no estilo das suas
  const totalFaltam = disponiveis.reduce(
    (acc, [materia, max]) =>
      acc + Math.max(0, (porMateria[materia] ?? 0) - max),
    0
  );

  async function gerar(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const materias = Object.entries(porMateria)
      .filter(([, qtd]) => qtd > 0)
      .map(([nome, qtd]) => ({ nome, qtd }));

    if (materias.length === 0) {
      setMsg({ tipo: "erro", texto: "Escolha a quantidade em ao menos uma matéria." });
      return;
    }

    setGerando(true);
    try {
      const res = await fetch("/api/simulados", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          titulo: titulo || null,
          tempoMin,
          concurso_id: concursoId || null,
          materias,
          completarComIa,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setMsg({ tipo: "erro", texto: json.erro ?? "Erro ao gerar simulado." });
        return;
      }
      router.push(`/app/simulados/${json.id}`);
    } finally {
      setGerando(false);
    }
  }

  return (
    <div className="space-y-8 animate-fade-up">
      <div>
        <h1 className="text-2xl font-bold">Novo simulado</h1>
        <p className="mt-1 text-sm text-gray-500">
          Defina questões por matéria e o cronômetro — no estilo da banca real.
        </p>
      </div>

      <form onSubmit={gerar} className="card space-y-6 p-4 sm:p-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="label" htmlFor="titulo">Título (opcional)</label>
            <input
              id="titulo"
              className="input"
              placeholder='ex.: "Simulado TRT — 1ª fase"'
              value={titulo}
              onChange={(e) => setTitulo(e.target.value)}
            />
          </div>
          <div>
            <label className="label" htmlFor="concurso">Concurso alvo (cabeçalho)</label>
            <select
              id="concurso"
              className="input"
              value={concursoId}
              onChange={(e) => {
                setConcursoId(e.target.value);
                const c = concursos.find((x) => x.id === e.target.value);
                if (c?.tempo_prova_min) setTempoMin(c.tempo_prova_min);
              }}
            >
              <option value="">— sem cabeçalho —</option>
              {concursos.map((c) => (
                <option key={c.id} value={c.id}>{c.nome}</option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="label" htmlFor="tempo">Cronômetro (minutos)</label>
          <input
            id="tempo"
            type="number"
            min={1}
            max={600}
            className="input max-w-40"
            value={tempoMin}
            onChange={(e) => setTempoMin(Number(e.target.value))}
          />
        </div>

        <div>
          <p className="label">Questões por matéria</p>
          {disponiveis.length === 0 ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Seu banco está vazio.{" "}
              <a href="/app/banco" className="underline">
                Suba uma prova antiga primeiro →
              </a>
            </div>
          ) : (
            <div className="space-y-2">
              {disponiveis.map(([materia, max]) => (
                <div
                  key={materia}
                  className="flex flex-col gap-3 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:py-2.5"
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium">{materia}</p>
                    <p className="text-[11px] leading-relaxed text-gray-500">
                      {max} no banco
                      {(porMateria[materia] ?? 0) > 0 &&
                        ` · pedido: ${porMateria[materia]}`}
                      {(porMateria[materia] ?? 0) > max &&
                        completarComIa &&
                        ` · +${porMateria[materia] - max} nova(s) no estilo do banco`}
                      {(porMateria[materia] ?? 0) > max &&
                        !completarComIa &&
                        ` · entram só as ${max} do banco`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
                    <button
                      type="button"
                      aria-label={`Diminuir quantidade de ${materia}`}
                      className="btn-ghost min-h-11 w-11 px-2 py-1 sm:min-h-9 sm:w-9"
                      onClick={() =>
                        setPorMateria((p) => ({
                          ...p,
                          [materia]: Math.max(0, (p[materia] ?? 0) - 1),
                        }))
                      }
                    >
                      −
                    </button>
                    <input
                      type="number"
                      inputMode="numeric"
                      aria-label={`Quantidade de questões de ${materia}`}
                      min={0}
                      max={LIMITE_POR_MATERIA}
                      className="input w-20 px-2 py-1 text-center"
                      value={porMateria[materia] ?? 0}
                      onChange={(e) =>
                        setPorMateria((p) => ({
                          ...p,
                          [materia]: Math.min(
                            LIMITE_POR_MATERIA,
                            Math.max(0, Number(e.target.value) || 0)
                          ),
                        }))
                      }
                    />
                    <button
                      type="button"
                      aria-label={`Aumentar quantidade de ${materia}`}
                      className="btn-ghost min-h-11 w-11 px-2 py-1 sm:min-h-9 sm:w-9"
                      onClick={() =>
                        setPorMateria((p) => ({
                          ...p,
                          [materia]: Math.min(
                            LIMITE_POR_MATERIA,
                            (p[materia] ?? 0) + 1
                          ),
                        }))
                      }
                    >
                      +
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-gray-200 bg-gray-50 px-4 py-3">
          <input
            type="checkbox"
            className="mt-0.5 h-4 w-4 accent-violet-600"
            checked={completarComIa}
            onChange={(e) => setCompletarComIa(e.target.checked)}
          />
          <span className="text-sm">
            <span className="font-medium text-gray-700">
              Completar com questões novas no estilo do meu banco
            </span>
            <span className="block text-xs text-gray-500">
              Se faltar questão, criamos novas seguindo o padrão de enunciado das
              provas que você importou. Você pode pedir mais do que tem no
              banco — ex.: 10 de uma matéria tendo só 3.
            </span>
          </span>
        </label>

        {totalFaltam > 0 && completarComIa && (
          <p className="rounded-lg border border-violet-200 bg-violet-50 px-3 py-2 text-sm text-violet-800">
            Serão geradas {totalFaltam} questão(ões) novas no estilo do seu
            banco para completar o simulado. Pedidos grandes levam alguns
            minutos.
          </p>
        )}

        {totalFaltam > 0 && !completarComIa && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Você pediu mais do que tem no banco em algumas matérias. Sem
            completar, entram só as questões já disponíveis.
          </p>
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

        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-4">
          <button type="submit" className="btn-primary w-full sm:w-auto" disabled={gerando}>
            {gerando ? "Gerando..." : `Gerar simulado (${totalPedido} questões)`}
          </button>
          <Link href="/app/simulados" className="btn-ghost w-full sm:w-auto">Cancelar</Link>
        </div>
      </form>
    </div>
  );
}
