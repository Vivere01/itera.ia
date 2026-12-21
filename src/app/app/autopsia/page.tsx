import Link from "next/link";
import { exigirSessao } from "@/lib/auth";
import { query } from "@/lib/db";
import {
  AUTOPSIA_INFO,
  CATEGORIAS_AUTOPSIA,
  type CategoriaAutopsia,
} from "@/lib/autopsia";

/**
 * Aba Autópsia de Erros — progressão dos erros do usuário ao longo do
 * tempo, por causa (atenção/conhecimento/interpretação/tempo), com
 * atalhos para diagnosticar pendentes e rever cada questão no simulado.
 */

type LinhaErro = {
  simulado_id: string;
  tentativa_id: string;
  titulo: string;
  materia: string;
  enunciado: string;
  questao_id: string;
  entregue_em: string;
  categoria: string | null;
  sugestao_ia: string | null;
  justificativa: string | null;
};

const COR_CATEGORIA: Record<CategoriaAutopsia, string> = {
  atencao: "#f59e0b",
  conhecimento: "#7c3aed",
  interpretacao: "#0284c7",
  tempo: "#e11d48",
};

const CHIP_CATEGORIA: Record<CategoriaAutopsia, string> = {
  atencao: "border-amber-200 bg-amber-50 text-amber-800",
  conhecimento: "border-violet-200 bg-violet-50 text-violet-700",
  interpretacao: "border-sky-200 bg-sky-50 text-sky-800",
  tempo: "border-rose-200 bg-rose-50 text-rose-700",
};

function causaDe(l: LinhaErro): CategoriaAutopsia | null {
  const c = l.categoria ?? l.sugestao_ia;
  return (CATEGORIAS_AUTOPSIA as readonly string[]).includes(c ?? "")
    ? (c as CategoriaAutopsia)
    : null;
}

function chaveDia(d: Date): string {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function segunda(d: Date): Date {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

const fmtData = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "short",
  });

export default async function AutopsiaPage({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string }>;
}) {
  const sessao = await exigirSessao();
  const sp = await searchParams;
  const periodo =
    sp.periodo === "7d" || sp.periodo === "tudo" ? sp.periodo : "30d";
  const dias = periodo === "7d" ? 7 : periodo === "30d" ? 30 : null;

  const linhas = await query<LinhaErro>`
    SELECT s.id AS simulado_id, t.id AS tentativa_id, s.titulo, q.materia, q.enunciado,
           tr.questao_id, t.entregue_em::text AS entregue_em,
           ae.categoria, ae.sugestao_ia, ae.justificativa
    FROM tentativa_respostas tr
    JOIN tentativas t
      ON t.id = tr.tentativa_id AND t.user_id = ${sessao.userId}
     AND t.entregue_em IS NOT NULL
    JOIN simulados s ON s.id = t.simulado_id
    JOIN questoes q ON q.id = tr.questao_id
    LEFT JOIN autopsias_erro ae
      ON ae.tentativa_id = tr.tentativa_id AND ae.questao_id = tr.questao_id
    WHERE tr.correta = false
    ORDER BY t.entregue_em DESC
    LIMIT 5000`;

  const agora = Date.now();
  const noPeriodo = (l: LinhaErro, diasJanela: number, antes = false) => {
    const t = new Date(l.entregue_em).getTime();
    if (!antes) return diasJanela === 0 || t >= agora - diasJanela * 86_400_000;
    return (
      t < agora - diasJanela * 86_400_000 &&
      t >= agora - 2 * diasJanela * 86_400_000
    );
  };

  const doPeriodo = dias ? linhas.filter((l) => noPeriodo(l, dias)) : linhas;
  const classificados = doPeriodo.filter((l) => l.categoria);
  const pendentes = linhas.filter((l) => !l.categoria);
  const recentes = linhas.filter((l) => l.categoria).slice(0, 8);

  const porCategoria = CATEGORIAS_AUTOPSIA.map((cat) => ({
    cat,
    rotulo: AUTOPSIA_INFO[cat].rotulo,
    qtd: doPeriodo.filter((l) => causaDe(l) === cat && l.categoria).length,
    anterior: dias
      ? linhas.filter(
          (l) => noPeriodo(l, dias, true) && causaDe(l) === cat && l.categoria
        ).length
      : 0,
  }));
  const dominante = [...porCategoria].sort((a, b) => b.qtd - a.qtd)[0];
  const simuladosComErro = new Set(doPeriodo.map((l) => l.simulado_id)).size;

  // Progressão semanal (12 semanas) dos erros já classificados
  const inicioSerie = segunda(new Date(agora - 11 * 7 * 86_400_000));
  const semanas = Array.from({ length: 12 }, (_, i) => {
    const ini = new Date(inicioSerie);
    ini.setDate(inicioSerie.getDate() + i * 7);
    const porCat = Object.fromEntries(
      CATEGORIAS_AUTOPSIA.map((c) => [c, 0])
    ) as Record<CategoriaAutopsia, number>;
    return { ini, porCat, total: 0 };
  });
  for (const l of linhas) {
    if (!l.categoria) continue;
    const cat = causaDe(l);
    if (!cat) continue;
    const seg = segunda(new Date(l.entregue_em));
    const idx = Math.round((seg.getTime() - inicioSerie.getTime()) / (7 * 86_400_000));
    if (idx >= 0 && idx < semanas.length) {
      semanas[idx].porCat[cat]++;
      semanas[idx].total++;
    }
  }
  const maxSemana = Math.max(1, ...semanas.map((s) => s.total));

  const linkQuestao = (l: LinhaErro) =>
    `/app/simulados/${l.simulado_id}#q-${l.questao_id}`;

  const filtros = [
    { valor: "7d", rotulo: "7 dias" },
    { valor: "30d", rotulo: "30 dias" },
    { valor: "tudo", rotulo: "Tudo" },
  ] as const;

  return (
    <div className="space-y-6 sm:space-y-8 animate-fade-up">
      <div className="flex flex-col-reverse gap-4 sm:flex-row sm:flex-wrap sm:items-start sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">Autópsia de Erros</h1>
          <p className="mt-1 text-sm text-gray-500">
            A evolução dos seus erros — e a causa por trás de cada um.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {filtros.map((f) => (
            <Link
              key={f.valor}
              href={`/app/autopsia?periodo=${f.valor}`}
              className={
                periodo === f.valor
                  ? "inline-flex min-h-11 items-center rounded-full bg-[#1e2530] px-4 py-2 text-xs font-semibold text-white sm:min-h-0 sm:py-1.5"
                  : "inline-flex min-h-11 items-center rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-600 hover:border-violet-400 sm:min-h-0 sm:py-1.5"
              }
            >
              {f.rotulo}
            </Link>
          ))}
        </div>
      </div>

      {linhas.length === 0 ? (
        <div className="card p-8 text-center">
          <p className="text-base font-semibold text-gray-900">
            Nenhum erro registrado ainda
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-gray-600">
            Faça um simulado: cada questão errada ou em branco vira uma
            autópsia aqui — e sua progressão aparece neste painel.
          </p>
          <Link href="/app/simulados/novo" className="btn-primary mt-5">
            Criar meu primeiro simulado
          </Link>
        </div>
      ) : (
        <>
          {/* Resumo do período */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="card p-5">
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Erros classificados
              </p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {classificados.length}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                causa confirmada por você
              </p>
            </div>
            <a href="#pendentes" className="card block p-5 transition hover:border-violet-300">
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Aguardando autópsia
              </p>
              <p className="mt-1 text-3xl font-bold text-violet-700">
                {pendentes.length}
              </p>
              <p className="mt-1 text-xs font-medium text-violet-600">
                diagnosticar agora →
              </p>
            </a>
            <div className="card p-5">
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Principal causa
              </p>
              <p className="mt-1 text-lg font-bold leading-tight text-gray-900">
                {dominante && dominante.qtd > 0
                  ? dominante.rotulo
                  : "—"}
              </p>
              <p className="mt-1 text-xs text-gray-500">
                {dominante && dominante.qtd > 0
                  ? `${dominante.qtd} erro(s) no período`
                  : "nenhuma causa classificada no período"}
              </p>
            </div>
            <div className="card p-5">
              <p className="text-xs uppercase tracking-wide text-gray-500">
                Simulados com erros
              </p>
              <p className="mt-1 text-3xl font-bold text-gray-900">
                {simuladosComErro}
              </p>
              <p className="mt-1 text-xs text-gray-500">no período</p>
            </div>
          </div>

          {/* Progressão semanal */}
          <div className="card overflow-x-auto p-4 sm:p-6">
            <div className="flex min-w-[560px] items-center justify-between gap-3">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Progressão dos erros classificados
              </h2>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIAS_AUTOPSIA.map((cat) => (
                  <span key={cat} className={`chip ${CHIP_CATEGORIA[cat]}`}>
                    <span
                      className="inline-block h-2 w-2 rounded-full"
                      style={{ background: COR_CATEGORIA[cat] }}
                    />
                    {AUTOPSIA_INFO[cat].rotulo}
                  </span>
                ))}
              </div>
            </div>

            {semanas.every((s) => s.total === 0) ? (
              <p className="mt-6 min-w-[560px] text-sm text-gray-600">
                Nenhum erro classificado nas últimas 12 semanas. Na autópsia
                de um simulado, confirme a causa de cada erro e sua
                progressão aparecerá aqui.
              </p>
            ) : (
              <svg
                viewBox="0 0 720 210"
                className="mt-5 w-full min-w-[560px]"
                role="img"
                aria-label="Gráfico de barras empilhadas dos erros classificados por semana e por causa"
              >
                <line
                  x1="0"
                  y1="165"
                  x2="720"
                  y2="165"
                  stroke="#e5e7eb"
                  strokeWidth="1"
                />
                {semanas.map((s, i) => {
                  const x = i * 60 + 8;
                  const largura = 44;
                  let y = 165;
                  return (
                    <g key={chaveDia(s.ini)}>
                      {CATEGORIAS_AUTOPSIA.map((cat) => {
                        const qtd = s.porCat[cat];
                        if (!qtd) return null;
                        const h = (qtd / maxSemana) * 140;
                        y -= h;
                        return (
                          <rect
                            key={cat}
                            x={x}
                            y={y}
                            width={largura}
                            height={h}
                            rx="3"
                            fill={COR_CATEGORIA[cat]}
                          >
                            <title>
                              {`${s.ini.toLocaleDateString("pt-BR")} — ${AUTOPSIA_INFO[cat].rotulo}: ${qtd}`}
                            </title>
                          </rect>
                        );
                      })}
                      {s.total > 0 && (
                        <text
                          x={x + largura / 2}
                          y={Math.max(12, y - 6)}
                          textAnchor="middle"
                          fontSize="11"
                          fontWeight="700"
                          fill="#1e2530"
                        >
                          {s.total}
                        </text>
                      )}
                      <text
                        x={x + largura / 2}
                        y="182"
                        textAnchor="middle"
                        fontSize="10"
                        fill="#6b7280"
                      >
                        {s.ini.toLocaleDateString("pt-BR", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </text>
                    </g>
                  );
                })}
              </svg>
            )}

            {dias && (
              <div className="mt-5 min-w-[560px] space-y-1.5 border-t border-gray-100 pt-4">
                {porCategoria.map((c) => {
                  const delta = c.qtd - c.anterior;
                  return (
                    <p key={c.cat} className="flex flex-wrap items-center gap-2 text-sm">
                      <span
                        className="inline-block h-2.5 w-2.5 rounded-sm"
                        style={{ background: COR_CATEGORIA[c.cat] }}
                      />
                      <span className="text-gray-800">{c.rotulo}:</span>
                      <strong className="text-gray-900">{c.qtd}</strong>
                      <span className="text-xs text-gray-500">
                        {delta > 0
                          ? `▲ +${delta} vs período anterior`
                          : delta < 0
                            ? `▼ ${delta} vs período anterior`
                            : "estável vs período anterior"}
                      </span>
                    </p>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recentes + pendentes */}
          <div className="grid gap-4 sm:gap-6 lg:grid-cols-2">
            <div className="card p-4 sm:p-6 min-w-0">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Classificados recentes
              </h2>
              {recentes.length === 0 ? (
                <p className="mt-4 text-sm text-gray-600">
                  Nada por aqui ainda — confirme a causa dos seus erros no
                  resultado de um simulado.
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {recentes.map((l) => {
                    const cat = causaDe(l)!;
                    return (
                      <li key={`${l.tentativa_id}-${l.questao_id}`} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className={`chip ${CHIP_CATEGORIA[cat]}`}>
                            {AUTOPSIA_INFO[cat].rotulo}
                          </span>
                          <span className="chip">{l.materia}</span>
                          <span className="ml-auto text-[11px] text-gray-400">
                            {fmtData(l.entregue_em)}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm text-gray-800">
                          {l.enunciado}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">{l.titulo}</p>
                        <Link
                          href={linkQuestao(l)}
                          className="mt-1.5 inline-block text-xs font-medium text-violet-700 underline underline-offset-2 hover:text-violet-900"
                        >
                          Ver questão no simulado →
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <div className="card scroll-mt-28 p-4 sm:p-6 min-w-0" id="pendentes">
              <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Aguardando autópsia ({pendentes.length})
              </h2>
              {pendentes.length === 0 ? (
                <p className="mt-4 text-sm text-emerald-700">
                  ✓ Tudo diagnosticado. Nenhum erro pendente por aqui.
                </p>
              ) : (
                <ul className="mt-4 space-y-4">
                  {pendentes.slice(0, 8).map((l) => {
                    const sugestao = causaDe(l);
                    return (
                      <li key={`${l.tentativa_id}-${l.questao_id}`} className="border-b border-gray-100 pb-4 last:border-0 last:pb-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="chip">{l.materia}</span>
                          {sugestao && (
                            <span className={`chip ${CHIP_CATEGORIA[sugestao]}`}>
                              IA sugeriu: {AUTOPSIA_INFO[sugestao].rotulo}
                            </span>
                          )}
                          <span className="ml-auto text-[11px] text-gray-400">
                            {fmtData(l.entregue_em)}
                          </span>
                        </div>
                        <p className="mt-2 line-clamp-2 text-sm text-gray-800">
                          {l.enunciado}
                        </p>
                        <p className="mt-1 text-xs text-gray-500">{l.titulo}</p>
                        <Link
                          href={linkQuestao(l)}
                          className="mt-1.5 inline-block text-xs font-medium text-violet-700 underline underline-offset-2 hover:text-violet-900"
                        >
                          {sugestao
                            ? "Confirmar causa na autópsia →"
                            : "Diagnosticar na autópsia →"}
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
              {pendentes.length > 0 && (
                <p className="mt-4 text-xs text-gray-500">
                  Na questão, toque em “Diagnosticar com IA” (ou escolha a
                  causa) — a classificação entra na sua progressão na hora.
                </p>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
