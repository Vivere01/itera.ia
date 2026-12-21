"use client";

import { useEffect, useState } from "react";
import Link from "next/link";

type No = {
  materia: string;
  questoes: number;
  acertos: number;
  erros: number;
  revisoes: number;
  status: "ativo" | "dormindo";
};
type Cerebro = {
  notaGeral: number;
  totalQuestoesRespondidas: number;
  nós: No[];
};

/** Layout radial dos nós em volta do centro. */
function posicoes(n: number, raio: number, cx: number, cy: number) {
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < n; i++) {
    const ang = (i / n) * Math.PI * 2 - Math.PI / 2;
    pts.push({ x: cx + Math.cos(ang) * raio, y: cy + Math.sin(ang) * raio });
  }
  return pts;
}

export default function CerebroPage() {
  const [dados, setDados] = useState<Cerebro | null>(null);
  const [erro, setErro] = useState(false);
  const [selecionado, setSelecionado] = useState<No | null>(null);

  useEffect(() => {
    fetch("/api/cerebro")
      .then((r) => {
        if (!r.ok) throw new Error();
        return r.json();
      })
      .then(setDados)
      .catch(() => setErro(true));
  }, []);

  if (erro) {
    return (
      <div className="space-y-4">
        <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-600">
          Erro ao carregar o cérebro.
        </p>
        <Link href="/app" className="btn-ghost">← Voltar</Link>
      </div>
    );
  }

  if (!dados) {
    return (
      <div className="flex min-h-64 items-center justify-center text-sm text-gray-500">
        Sincronizando sinapses…
      </div>
    );
  }

  const nos = dados.nós.slice(0, 14);
  const W = 720;
  const H = 560;
  const cx = W / 2;
  const cy = H / 2;
  const raio = Math.min(220, 130 + nos.length * 6);
  const pts = posicoes(nos.length, raio, cx, cy);

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">Cérebro Graft</h1>
          <p className="mt-1 text-sm text-gray-500">
            Cada nó é uma matéria; as sinapses mostram o que seu cérebro já
            conectou.
          </p>
        </div>
        <div className="flex gap-2">
          <span className="chip border-violet-200 text-violet-700">
            {dados.notaGeral}% de acerto
          </span>
          <span className="chip">
            {dados.totalQuestoesRespondidas} respondidas
          </span>
        </div>
      </div>

      {nos.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-sm text-gray-500">
            Seu cérebro ainda está sem conexões. Resolva um simulado para
            acender os primeiros nós.
          </p>
          <div className="mt-4 flex justify-center gap-3">
            <Link href="/app/simulados/novo" className="btn-primary">
              Fazer simulado
            </Link>
            <Link href="/app/banco" className="btn-ghost">Banco de questões</Link>
          </div>
        </div>
      ) : (
        <div className="card overflow-x-auto p-2 sm:p-4">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="mx-auto h-auto w-full min-w-[520px] max-w-3xl sm:min-w-0"
            role="img"
            aria-label="Mapa de aprendizado"
          >
            <defs>
              <radialGradient id="brilho" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.3" />
                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Sinapses: centro → matéria (espessura = acertos, cor = desempenho) */}
            {nos.map((n, i) => {
              const p = pts[i];
              const total = n.acertos + n.erros;
              const pct = total > 0 ? n.acertos / total : 0;
              const cor =
                n.status === "dormindo"
                  ? "#4b5563"
                  : pct >= 0.7
                    ? "#34d399"
                    : pct >= 0.5
                      ? "#fbbf24"
                      : "#f87171";
              const espessura = n.status === "dormindo" ? 1 : 1.5 + pct * 4;
              return (
                <line
                  key={`s-${n.materia}`}
                  x1={cx}
                  y1={cy}
                  x2={p.x}
                  y2={p.y}
                  stroke={cor}
                  strokeWidth={espessura}
                  strokeOpacity={n.status === "dormindo" ? 0.3 : 0.7}
                  className="synapse"
                >
                  {n.status === "ativo" && (
                    <animate
                      attributeName="stroke-opacity"
                      values="0.35;0.9;0.35"
                      dur={`${2.5 + (i % 4) * 0.6}s`}
                      repeatCount="indefinite"
                    />
                  )}
                </line>
              );
            })}

            {/* Nó central: o aluno */}
            <circle cx={cx} cy={cy} r={64} fill="url(#brilho)" />
            <circle
              cx={cx}
              cy={cy}
              r={44}
              fill="#1e2530"
              stroke="#8b5cf6"
              strokeWidth={2}
            />
            <text
              x={cx}
              y={cy - 4}
              textAnchor="middle"
              className="fill-white text-[15px] font-bold"
            >
              {dados.notaGeral}%
            </text>
            <text
              x={cx}
              y={cy + 14}
              textAnchor="middle"
              className="fill-gray-400 text-[9px] uppercase tracking-wider"
            >
              seu cérebro
            </text>

            {/* Nós: matérias */}
            {nos.map((n, i) => {
              const p = pts[i];
              const total = n.acertos + n.erros;
              const pct = total > 0 ? n.acertos / total : 0;
              const r = 16 + Math.min(20, Math.sqrt(n.questoes) * 4);
              const cor =
                n.status === "dormindo"
                  ? "#374151"
                  : pct >= 0.7
                    ? "#34d399"
                    : pct >= 0.5
                      ? "#fbbf24"
                      : "#f87171";
              const sel = selecionado?.materia === n.materia;
              return (
                <g
                  key={n.materia}
                  className="cursor-pointer"
                  onClick={() => setSelecionado(sel ? null : n)}
                >
                  <circle
                    cx={p.x}
                    cy={p.y}
                    r={r}
                    fill="#ffffff"
                    stroke={cor}
                    strokeWidth={sel ? 3 : 1.8}
                    strokeOpacity={n.status === "dormindo" ? 0.5 : 1}
                  />
                  {n.status === "ativo" && (
                    <circle cx={p.x} cy={p.y} r={r} fill={cor} fillOpacity={0.15} />
                  )}
                  <text
                    x={p.x}
                    y={p.y + 3}
                    textAnchor="middle"
                    className="pointer-events-none fill-gray-900 text-[9px] font-semibold"
                  >
                    {n.status === "ativo" ? `${Math.round(pct * 100)}%` : "—"}
                  </text>
                  {/* rótulo fora do nó */}
                  <text
                    x={p.x}
                    y={p.y + r + 13}
                    textAnchor="middle"
                    className="pointer-events-none fill-gray-500 text-[10px]"
                  >
                    {n.materia.length > 18 ? `${n.materia.slice(0, 17)}…` : n.materia}
                  </text>
                  {n.revisoes > 0 && (
                    <circle
                      cx={p.x + r - 4}
                      cy={p.y - r + 4}
                      r={7}
                      fill="#8b5cf6"
                      className="animate-pulse-synapse"
                    />
                  )}
                </g>
              );
            })}
          </svg>

          {/* Legenda */}
          <div className="mt-3 flex flex-wrap justify-center gap-3 text-[11px] text-gray-500">
            <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-emerald-400" /> ≥70% acerto</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-amber-400" /> 50–69%</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-red-400" /> &lt;50%</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-gray-600" /> ainda não estudada</span>
            <span><i className="mr-1 inline-block h-2 w-2 rounded-full bg-violet-500" /> revisão pendente</span>
          </div>
        </div>
      )}

      {/* Detalhe da matéria selecionada */}
      {selecionado && (
        <div className="card p-5 animate-fade-up">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-semibold">{selecionado.materia}</h2>
              <p className="mt-1 text-xs text-gray-500">
                {selecionado.questoes} questões no circuito ·{" "}
                {selecionado.acertos} acertos · {selecionado.erros} erros
                {selecionado.revisoes > 0 && (
                  <> · <span className="text-violet-600">{selecionado.revisoes} revisões pendentes</span></>
                )}
              </p>
            </div>
            <Link
              href={`/app/banco?materia=${encodeURIComponent(selecionado.materia)}`}
              className="btn-ghost"
            >
              Ver questões
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
