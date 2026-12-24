import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { rawQuery } from "@/lib/db";
import { ehAdmin } from "@/lib/admin";

export const metadata: Metadata = {
  title: "Admin — ITERA.IA",
  robots: { index: false, follow: false },
};

type Periodo = "7d" | "30d" | "90d" | "tudo";

const numero = (v: unknown) => {
  const n = Number(v ?? 0);
  return Number.isFinite(n) ? n : 0;
};
const inteiro = (v: unknown) => Math.round(numero(v));
const moeda = (usd: number) => {
  const brl = usd * 5.2;
  return new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL",
    maximumFractionDigits: 2,
  }).format(brl);
};
const moedaUsd = (usd: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 4,
  }).format(usd);

const fmtData = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleDateString("pt-BR", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      })
    : "—";

const fmtNum = (v: unknown) =>
  new Intl.NumberFormat("pt-BR").format(inteiro(v));

export default function AdminPage(props: {
  searchParams: Promise<{ periodo?: string; q?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <main className="mx-auto flex min-h-64 w-full max-w-6xl items-center justify-center px-4 text-sm text-gray-500">
          Carregando painel administrativo…
        </main>
      }
    >
      <AdminConteudo {...props} />
    </Suspense>
  );
}

async function AdminConteudo({
  searchParams,
}: {
  searchParams: Promise<{ periodo?: string; q?: string }>;
}) {
  const sessao = await exigirSessao();
  if (!(await ehAdmin(sessao.userId, sessao.email))) redirect("/app");

  const sp = await searchParams;
  const periodoBruto = sp.periodo;
  const periodo: Periodo =
    periodoBruto === "7d" || periodoBruto === "90d" || periodoBruto === "tudo"
      ? periodoBruto
      : "30d";
  const dias = periodo === "7d" ? 7 : periodo === "90d" ? 90 : periodo === "30d" ? 30 : null;
  const busca = (sp.q ?? "").trim().slice(0, 120).toLowerCase();

  const diasParam = dias ?? 0;
  const buscaParam = busca ? `%${busca}%` : "";

  const [resumoRows, porEndpoint, porUsuario, ultimosUsos, simuladosRecentes] =
    await Promise.all([
      rawQuery<any>(
        `SELECT
           (SELECT count(*)::int FROM users) AS total_usuarios,
           (SELECT count(*)::int FROM users WHERE plano = 'pro') AS usuarios_pro,
           (SELECT count(*)::int FROM simulados s
             WHERE ($1::int = 0 OR s.criado_em >= now() - ($1::int * interval '1 day'))) AS simulados_periodo`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT endpoint,
                count(*)::int AS chamadas,
                coalesce(sum(tokens_entrada),0)::bigint AS tokens_entrada,
                coalesce(sum(tokens_saida),0)::bigint AS tokens_saida,
                coalesce(sum(tokens_total),0)::bigint AS tokens_total,
                coalesce(sum(custo_usd),0)::float AS custo_usd,
                sum(CASE WHEN sucesso THEN 1 ELSE 0 END)::int AS sucessos
         FROM ia_uso
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
         GROUP BY endpoint
         ORDER BY custo_usd DESC`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT u.id, u.email, u.nome, u.plano, u.assinatura_status,
                u.criado_em::text AS criado_em,
                (SELECT count(*)::int FROM questoes q WHERE q.user_id = u.id) AS questoes,
                (SELECT count(*)::int FROM simulados s WHERE s.user_id = u.id) AS simulados,
                (SELECT count(*)::int FROM tentativas t WHERE t.user_id = u.id) AS tentativas,
                (SELECT count(*)::int FROM ia_uso iu WHERE iu.user_id = u.id AND ($1::int = 0 OR iu.criado_em >= now() - ($1::int * interval '1 day'))) AS chamadas_ia,
                (SELECT coalesce(sum(iu.tokens_total),0)::bigint FROM ia_uso iu WHERE iu.user_id = u.id AND ($1::int = 0 OR iu.criado_em >= now() - ($1::int * interval '1 day'))) AS tokens_total,
                (SELECT coalesce(sum(iu.custo_usd),0)::float FROM ia_uso iu WHERE iu.user_id = u.id AND ($1::int = 0 OR iu.criado_em >= now() - ($1::int * interval '1 day'))) AS custo_usd
         FROM users u
         WHERE ($2 = '' OR lower(u.email) LIKE $2 OR lower(coalesce(u.nome,'')) LIKE $2)
         ORDER BY custo_usd DESC, u.criado_em DESC
         LIMIT 200`,
        [diasParam, buscaParam]
      ),
      rawQuery<any>(
        `SELECT iu.criado_em::text AS criado_em, iu.endpoint, iu.modelo, iu.materia,
                iu.tokens_entrada, iu.tokens_saida, iu.tokens_total, iu.custo_usd::float AS custo_usd,
                iu.sucesso, iu.cache_hit, u.email AS usuario_email
         FROM ia_uso iu
         LEFT JOIN users u ON u.id = iu.user_id
         WHERE ($1::int = 0 OR iu.criado_em >= now() - ($1::int * interval '1 day'))
         ORDER BY iu.criado_em DESC
         LIMIT 30`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT s.id, s.titulo, s.tempo_min, s.status, s.criado_em::text AS criado_em,
                u.email AS usuario_email,
                count(sq.questao_id)::int AS qtd_questoes
         FROM simulados s
         JOIN users u ON u.id = s.user_id
         LEFT JOIN simulado_questoes sq ON sq.simulado_id = s.id
         WHERE ($1::int = 0 OR s.criado_em >= now() - ($1::int * interval '1 day'))
         GROUP BY s.id, u.email
         ORDER BY s.criado_em DESC
         LIMIT 30`,
        [diasParam]
      ),
    ]);
  const resumo = resumoRows[0];

  const totalUsuarios = inteiro(resumo?.total_usuarios);
  const usuariosPro = inteiro(resumo?.usuarios_pro);
  const simuladosPeriodo = inteiro(
    (resumo as any)?.simulados_periodo
  );
  const chamadasTotal = porEndpoint.reduce((acc: number, r: any) => acc + inteiro(r.chamadas), 0);
  const tokensTotal = porEndpoint.reduce((acc: number, r: any) => acc + inteiro(r.tokens_total), 0);
  const tokensEntrada = porEndpoint.reduce((acc: number, r: any) => acc + inteiro(r.tokens_entrada), 0);
  const tokensSaida = porEndpoint.reduce((acc: number, r: any) => acc + inteiro(r.tokens_saida), 0);
  const custoTotalUsd = porEndpoint.reduce((acc: number, r: any) => acc + numero(r.custo_usd), 0);
  const custoPorSimulado = simuladosPeriodo > 0 ? custoTotalUsd / simuladosPeriodo : 0;

  const filtros: Array<{ valor: Periodo; rotulo: string }> = [
    { valor: "7d", rotulo: "7 dias" },
    { valor: "30d", rotulo: "30 dias" },
    { valor: "90d", rotulo: "90 dias" },
    { valor: "tudo", rotulo: "Tudo" },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-5 lg:px-8 lg:py-8">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600">
            Painel administrativo
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">
            Admin ITERA.IA
          </h1>
          <p className="mt-1 text-sm text-gray-500">
            Usuários, simulados e consumo de IA de toda a plataforma.
          </p>
        </div>
        <Link href="/app" className="btn-ghost w-full sm:w-auto">
          Voltar ao app
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-2">
        {filtros.map((f) => (
          <Link
            key={f.valor}
            href={`/admin?periodo=${f.valor}${busca ? `&q=${encodeURIComponent(busca)}` : ""}`}
            className={
              periodo === f.valor
                ? "inline-flex min-h-11 items-center rounded-full bg-[#1e2530] px-4 py-2 text-xs font-semibold text-white sm:min-h-0 sm:py-1.5"
                : "inline-flex min-h-11 items-center rounded-full border border-gray-300 bg-white px-4 py-2 text-xs font-medium text-gray-600 hover:border-violet-400 sm:min-h-0 sm:py-1.5"
            }
          >
            {f.rotulo}
          </Link>
        ))}
        <form method="get" className="flex w-full gap-2 sm:w-auto sm:flex-1 sm:justify-end">
          <input type="hidden" name="periodo" value={periodo} />
          <input
            name="q"
            defaultValue={busca}
            placeholder="Buscar usuário por e-mail ou nome"
            className="input min-w-0 flex-1 sm:max-w-xs"
            aria-label="Buscar usuário"
          />
          <button type="submit" className="btn-primary shrink-0">
            Buscar
          </button>
        </form>
      </div>

      <section className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-4 sm:p-5">
          <p className="text-xs uppercase tracking-wide text-gray-500">Usuários</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{fmtNum(totalUsuarios)}</p>
          <p className="mt-1 text-xs text-gray-500">{fmtNum(usuariosPro)} ativos PRO</p>
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-xs uppercase tracking-wide text-gray-500">Simulados no período</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{fmtNum(simuladosPeriodo)}</p>
          <p className="mt-1 text-xs text-gray-500">criados em {periodo === "tudo" ? "todo o histórico" : `nos últimos ${dias} dias`}</p>
        </div>
        <div className="card p-4 sm:p-5">
          <p className="text-xs uppercase tracking-wide text-gray-500">Tokens de IA</p>
          <p className="mt-1 text-3xl font-bold text-violet-700">{fmtNum(tokensTotal)}</p>
          <p className="mt-1 text-xs text-gray-500">
            {fmtNum(tokensEntrada)} entrada · {fmtNum(tokensSaida)} saída
          </p>
        </div>
        <div className="card border-violet-200 p-4 sm:p-5">
          <p className="text-xs uppercase tracking-wide text-gray-500">Custo estimado de IA</p>
          <p className="mt-1 text-3xl font-bold text-gray-900">{moeda(custoTotalUsd)}</p>
          <p className="mt-1 text-xs text-gray-500">
            {moedaUsd(custoTotalUsd)} · {fmtNum(chamadasTotal)} chamadas
            {simuladosPeriodo > 0 && ` · ${moeda(custoPorSimulado)} / simulado`}
          </p>
        </div>
      </section>

      <section className="card mt-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-gray-900">Gasto por tipo de operação</h2>
            <p className="mt-1 text-xs text-gray-500">
              Chamadas registradas desde a implantação da medição. Cache não gera custo de provedor.
            </p>
          </div>
          <span className="chip border-violet-200 bg-violet-50 text-violet-700">
            Modelo atual: Gemini 3.5 Flash / Lite
          </span>
        </div>
        {porEndpoint.length === 0 ? (
          <p className="mt-5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
            Nenhum uso de IA registrado no período. As próximas gerações, autópsias, resoluções e análises de edital serão medidas automaticamente.
          </p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-3 pr-4 font-medium">Operação</th>
                  <th className="pb-3 pr-4 font-medium">Chamadas</th>
                  <th className="pb-3 pr-4 font-medium">Entrada</th>
                  <th className="pb-3 pr-4 font-medium">Saída</th>
                  <th className="pb-3 pr-4 font-medium">Total</th>
                  <th className="pb-3 font-medium">Custo estimado</th>
                </tr>
              </thead>
              <tbody>
                {porEndpoint.map((r: any) => (
                  <tr key={r.endpoint} className="border-b border-gray-50 last:border-0">
                    <td className="py-3 pr-4 font-medium text-gray-900">{rotuloEndpoint(r.endpoint)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(r.chamadas)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(r.tokens_entrada)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(r.tokens_saida)}</td>
                    <td className="py-3 pr-4 font-semibold text-gray-900">{fmtNum(r.tokens_total)}</td>
                    <td className="py-3 text-gray-700">
                      {moeda(numero(r.custo_usd))}
                      <span className="block text-[11px] text-gray-400">{moedaUsd(numero(r.custo_usd))}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <section className="card mt-6 p-4 sm:p-6">
        <h2 className="text-base font-semibold text-gray-900">Usuários e consumo</h2>
        <p className="mt-1 text-xs text-gray-500">
          Ordenado pelo maior custo de IA no período selecionado.
        </p>
        {porUsuario.length === 0 ? (
          <p className="mt-5 text-sm text-gray-600">Nenhum usuário encontrado para a busca.</p>
        ) : (
          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-sm">
              <thead>
                <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-3 pr-4 font-medium">Usuário</th>
                  <th className="pb-3 pr-4 font-medium">Plano</th>
                  <th className="pb-3 pr-4 font-medium">Cadastro</th>
                  <th className="pb-3 pr-4 font-medium">Banco</th>
                  <th className="pb-3 pr-4 font-medium">Simulados</th>
                  <th className="pb-3 pr-4 font-medium">Tentativas</th>
                  <th className="pb-3 pr-4 font-medium">Chamadas IA</th>
                  <th className="pb-3 pr-4 font-medium">Tokens</th>
                  <th className="pb-3 font-medium">Custo IA</th>
                </tr>
              </thead>
              <tbody>
                {porUsuario.map((u: any) => (
                  <tr key={u.id} className="border-b border-gray-50 align-top last:border-0">
                    <td className="py-3 pr-4">
                      <span className="block font-medium text-gray-900">{u.nome || "—"}</span>
                      <span className="block max-w-[240px] truncate text-xs text-gray-500">{u.email}</span>
                    </td>
                    <td className="py-3 pr-4">
                      <span className={u.plano === "pro" ? "chip border-emerald-200 bg-emerald-50 text-emerald-700" : "chip"}>
                        {u.plano === "pro" ? "PRO" : "Free"}
                      </span>
                      {u.assinatura_status && (
                        <span className="mt-1 block text-[11px] text-gray-400">{u.assinatura_status}</span>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-gray-700">{fmtData(u.criado_em)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(u.questoes)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(u.simulados)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(u.tentativas)}</td>
                    <td className="py-3 pr-4 text-gray-700">{fmtNum(u.chamadas_ia)}</td>
                    <td className="py-3 pr-4 font-medium text-gray-900">{fmtNum(u.tokens_total)}</td>
                    <td className="py-3 text-gray-700">
                      {moeda(numero(u.custo_usd))}
                      <span className="block text-[11px] text-gray-400">{moedaUsd(numero(u.custo_usd))}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="card p-4 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900">Simulados recentes</h2>
          {simuladosRecentes.length === 0 ? (
            <p className="mt-4 text-sm text-gray-600">Nenhum simulado criado no período.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {simuladosRecentes.map((s: any) => (
                <li key={s.id} className="flex items-center justify-between gap-3 border-b border-gray-50 pb-3 last:border-0 last:pb-0">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-900">{s.titulo}</p>
                    <p className="truncate text-xs text-gray-500">
                      {s.usuario_email} · {fmtData(s.criado_em)} · {fmtNum(s.qtd_questoes)} questões
                    </p>
                  </div>
                  <span className={s.status === "concluido" ? "chip shrink-0 border-emerald-200 bg-emerald-50 text-emerald-700" : "chip shrink-0 border-amber-200 bg-amber-50 text-amber-700"}>
                    {s.status === "concluido" ? "concluído" : "pendente"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card p-4 sm:p-6">
          <h2 className="text-base font-semibold text-gray-900">Últimas chamadas de IA</h2>
          {ultimosUsos.length === 0 ? (
            <p className="mt-4 text-sm text-gray-600">Nenhuma chamada registrada no período.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {ultimosUsos.map((u: any, i: number) => (
                <li key={`${u.criado_em}-${i}`} className="border-b border-gray-50 pb-3 last:border-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-medium text-gray-900">{rotuloEndpoint(u.endpoint)}</span>
                    <span className="text-[11px] text-gray-400">{fmtData(u.criado_em)}</span>
                  </div>
                  <p className="mt-1 text-xs text-gray-500">
                    {u.usuario_email || "sem usuário"} · {u.modelo || "modelo não informado"}
                    {u.materia ? ` · ${u.materia}` : ""}
                  </p>
                  <p className="mt-1 text-xs text-gray-600">
                    {fmtNum(u.tokens_total)} tokens · {moeda(numero(u.custo_usd))}
                    {u.cache_hit ? " · cache" : ""}
                    {u.sucesso ? "" : " · falha"}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <p className="mt-6 text-xs leading-relaxed text-gray-400">
        Custos convertidos a R$ 5,20/US$ apenas para leitura gerencial. Os valores são estimativas calculadas dos tokens retornados pelo provedor e dos preços configurados no painel.
      </p>
    </main>
  );
}

function rotuloEndpoint(endpoint: string): string {
  switch (endpoint) {
    case "geracao_questoes":
      return "Geração de questões";
    case "autopsia":
      return "Autópsia do Erro";
    case "resolucao":
      return "Resolução comentada";
    case "edital":
      return "Análise de edital";
    default:
      return endpoint;
  }
}
