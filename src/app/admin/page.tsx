import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { redirect } from "next/navigation";
import { exigirSessao } from "@/lib/auth";
import { rawQuery } from "@/lib/db";
import { ehAdmin } from "@/lib/admin";
import {
  AUTOPSIA_INFO,
  CATEGORIAS_AUTOPSIA,
  type CategoriaAutopsia,
} from "@/lib/autopsia";
import {
  DIFICULDADES_QUIZ,
  SITUACOES_QUIZ,
  TENTATIVAS_QUIZ,
  type DificuldadeQuiz,
  type TentativasQuiz,
} from "@/lib/quiz";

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
  searchParams: Promise<{
    periodo?: string;
    q?: string;
    leadQ?: string;
    causa?: string;
    dificuldade?: string;
    tentativas?: string;
    leadId?: string;
  }>;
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
  searchParams: Promise<{
    periodo?: string;
    q?: string;
    leadQ?: string;
    causa?: string;
    dificuldade?: string;
    tentativas?: string;
    leadId?: string;
  }>;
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

  const leadBuscaRaw = (sp.leadQ ?? "").trim().slice(0, 120);
  const leadBusca = leadBuscaRaw.toLowerCase();
  const causaFiltro = (CATEGORIAS_AUTOPSIA as readonly string[]).includes(sp.causa ?? "")
    ? (sp.causa as CategoriaAutopsia)
    : null;
  const dificuldadeFiltro = (DIFICULDADES_QUIZ as readonly { id: string }[]).some(
    (d) => d.id === sp.dificuldade
  )
    ? (sp.dificuldade as DificuldadeQuiz)
    : null;
  const tentativasFiltro = (TENTATIVAS_QUIZ as readonly { id: string }[]).some(
    (t) => t.id === sp.tentativas
  )
    ? (sp.tentativas as TentativasQuiz)
    : null;
  const leadId =
    sp.leadId && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(sp.leadId)
      ? sp.leadId
      : null;

  const diasParam = dias ?? 0;
  const buscaParam = busca ? `%${busca}%` : "";
  const leadBuscaParam = leadBusca ? `%${leadBusca}%` : "";

  const [resumoRows, porEndpoint, porUsuario, ultimosUsos, simuladosRecentes, leadsResumoRows, leadsPorCausa, leadsPorDificuldade, leadsPorTentativas, leadsPorConcurso, leadsPorOrigem, leadsRecentes, leadSelecionado] =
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
      rawQuery<any>(
        `SELECT
           count(*)::int AS total_leads,
           count(*) FILTER (WHERE criado_em >= now() - interval '7 days')::int AS leads_7d,
           count(*) FILTER (WHERE whatsapp IS NOT NULL AND whatsapp <> '')::int AS com_whatsapp,
           count(*) FILTER (WHERE consentimento = true)::int AS com_consentimento,
           count(DISTINCT nullif(lower(concurso_alvo), ''))::int AS concursos_distintos,
           count(*) FILTER (WHERE fbclid <> '')::int AS com_fbclid
         FROM leads_quiz
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT causa_dominante AS chave, count(*)::int AS total
         FROM leads_quiz
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
           AND causa_dominante <> ''
         GROUP BY causa_dominante
         ORDER BY total DESC`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT dificuldade AS chave, count(*)::int AS total
         FROM leads_quiz
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
           AND dificuldade <> ''
         GROUP BY dificuldade
         ORDER BY total DESC`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT tentativas AS chave, count(*)::int AS total
         FROM leads_quiz
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
           AND tentativas <> ''
         GROUP BY tentativas
         ORDER BY total DESC`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT concurso_alvo AS chave, count(*)::int AS total
         FROM leads_quiz
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
           AND concurso_alvo <> ''
         GROUP BY concurso_alvo
         ORDER BY total DESC, concurso_alvo ASC
         LIMIT 8`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT coalesce(nullif(utm_source, ''), 'direto/sem utm') AS chave,
                coalesce(nullif(utm_campaign, ''), 'sem campanha') AS campanha,
                count(*)::int AS total
         FROM leads_quiz
         WHERE ($1::int = 0 OR criado_em >= now() - ($1::int * interval '1 day'))
         GROUP BY 1, 2
         ORDER BY total DESC, chave ASC
         LIMIT 8`,
        [diasParam]
      ),
      rawQuery<any>(
        `SELECT id, nome, email, whatsapp, celular_normalizado,
                concurso_alvo, dificuldade, tentativas,
                causa_dominante, causa_secundaria, placar, respostas,
                utm_source, utm_medium, utm_campaign, utm_content, utm_term,
                fbclid, consentimento, criado_em::text AS criado_em,
                atualizado_em::text AS atualizado_em,
                EXISTS (
                  SELECT 1 FROM users u
                  WHERE l.email IS NOT NULL AND lower(u.email) = lower(l.email)
                ) AS virou_usuario_por_email
         FROM leads_quiz l
         WHERE ($1::int = 0 OR l.criado_em >= now() - ($1::int * interval '1 day'))
           AND ($2 = '' OR lower(l.nome) LIKE $2 OR lower(coalesce(l.whatsapp,'')) LIKE $2 OR lower(coalesce(l.celular_normalizado,'')) LIKE $2 OR lower(coalesce(l.concurso_alvo,'')) LIKE $2)
           AND ($3::text IS NULL OR l.causa_dominante = $3)
           AND ($4::text IS NULL OR l.dificuldade = $4)
           AND ($5::text IS NULL OR l.tentativas = $5)
         ORDER BY l.criado_em DESC
         LIMIT 50`,
        [diasParam, leadBuscaParam, causaFiltro, dificuldadeFiltro, tentativasFiltro]
      ),
      leadId
        ? rawQuery<any>(
            `SELECT id, nome, email, whatsapp, celular_normalizado,
                    concurso_alvo, dificuldade, tentativas,
                    causa_dominante, causa_secundaria, placar, respostas,
                    utm_source, utm_medium, utm_campaign, utm_content, utm_term,
                    fbclid, consentimento, criado_em::text AS criado_em,
                    atualizado_em::text AS atualizado_em
             FROM leads_quiz WHERE id = $1::uuid LIMIT 1`,
            [leadId]
          )
        : Promise.resolve([] as any[]),
    ]);
  const resumo = resumoRows[0];
  const leadsResumo = leadsResumoRows[0] ?? {};
  const totalLeads = inteiro(leadsResumo.total_leads);
  const leads7d = inteiro(leadsResumo.leads_7d);
  const leadsComWhatsapp = inteiro(leadsResumo.com_whatsapp);
  const leadsConcursosDistintos = inteiro(leadsResumo.concursos_distintos);
  const leadDetalhado = leadSelecionado?.[0] ?? null;
  const queryLeadsPreservada = new URLSearchParams({
    periodo,
    ...(leadBuscaRaw ? { leadQ: leadBuscaRaw } : {}),
    ...(causaFiltro ? { causa: causaFiltro } : {}),
    ...(dificuldadeFiltro ? { dificuldade: dificuldadeFiltro } : {}),
    ...(tentativasFiltro ? { tentativas: tentativasFiltro } : {}),
  }).toString();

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
            Usuários, simulados, consumo de IA e leads do quiz de toda a plataforma.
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
            href={`/admin?periodo=${f.valor}${busca ? `&q=${encodeURIComponent(busca)}` : ""}${leadBuscaRaw ? `&leadQ=${encodeURIComponent(leadBuscaRaw)}` : ""}${causaFiltro ? `&causa=${causaFiltro}` : ""}${dificuldadeFiltro ? `&dificuldade=${dificuldadeFiltro}` : ""}${tentativasFiltro ? `&tentativas=${tentativasFiltro}` : ""}`}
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

      <section id="leads" className="card mt-6 scroll-mt-6 p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600">
              Aquisição · Quiz
            </p>
            <h2 className="mt-1 text-base font-semibold text-gray-900 sm:text-lg">
              Leads do Quiz e perfil do funil
            </h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-gray-500">
              Visão dos leads que concluíram o diagnóstico em{" "}
              <code className="rounded bg-gray-100 px-1 py-0.5 text-[11px]">/quiz</code>,
              com concurso alvo, dificuldade, tentativas, causa dominante,
              respostas por etapa e origem da campanha.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <a
              href="#leads-recentes"
              className="btn-ghost min-h-11 sm:min-h-9"
            >
              Ver leads recentes
            </a>
            <a
              href={`/admin/leads.csv?periodo=${periodo}${leadBuscaRaw ? `&leadQ=${encodeURIComponent(leadBuscaRaw)}` : ""}${causaFiltro ? `&causa=${causaFiltro}` : ""}${dificuldadeFiltro ? `&dificuldade=${dificuldadeFiltro}` : ""}${tentativasFiltro ? `&tentativas=${tentativasFiltro}` : ""}`}
              className="btn-primary min-h-11 sm:min-h-9"
            >
              Exportar CSV
            </a>
          </div>
        </div>

        <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Leads no período</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">{fmtNum(totalLeads)}</p>
            <p className="mt-1 text-xs text-gray-500">
              {fmtNum(leads7d)} chegaram nos últimos 7 dias
            </p>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Com WhatsApp</p>
            <p className="mt-1 text-3xl font-bold text-gray-900">{fmtNum(leadsComWhatsapp)}</p>
            <p className="mt-1 text-xs text-gray-500">
              {totalLeads > 0
                ? `${Math.round((leadsComWhatsapp / totalLeads) * 100)}% dos leads do período`
                : "sem leads no período"}
            </p>
          </div>
          <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Concursos alvo</p>
            <p className="mt-1 text-3xl font-bold text-violet-700">{fmtNum(leadsConcursosDistintos)}</p>
            <p className="mt-1 text-xs text-gray-500">valores distintos informados pelos leads</p>
          </div>
          <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
            <p className="text-xs uppercase tracking-wide text-gray-500">Causa dominante</p>
            <p className="mt-1 text-lg font-bold leading-tight text-gray-900">
              {leadsPorCausa[0]
                ? AUTOPSIA_INFO[leadsPorCausa[0].chave as CategoriaAutopsia]?.rotulo ?? leadsPorCausa[0].chave
                : "— sem dados —"}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {leadsPorCausa[0]
                ? `${fmtNum(leadsPorCausa[0].total)} lead(s) no topo do ranking`
                : "nenhum diagnóstico no período"}
            </p>
          </div>
        </div>

        <form method="get" className="mt-5 grid gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_auto]">
          <input type="hidden" name="periodo" value={periodo} />
          {busca && <input type="hidden" name="q" value={busca} />}
          <div>
            <label htmlFor="lead-busca" className="label">Buscar lead</label>
            <input
              id="lead-busca"
              name="leadQ"
              defaultValue={leadBuscaRaw}
              placeholder="Nome, WhatsApp ou concurso"
              className="input"
            />
          </div>
          <div>
            <label htmlFor="lead-causa" className="label">Causa dominante</label>
            <select id="lead-causa" name="causa" defaultValue={causaFiltro ?? ""} className="input">
              <option value="">Todas</option>
              {CATEGORIAS_AUTOPSIA.map((cat) => (
                <option key={cat} value={cat}>{AUTOPSIA_INFO[cat].rotulo}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="lead-dificuldade" className="label">Dificuldade</label>
            <select id="lead-dificuldade" name="dificuldade" defaultValue={dificuldadeFiltro ?? ""} className="input">
              <option value="">Todas</option>
              {DIFICULDADES_QUIZ.map((d) => (
                <option key={d.id} value={d.id}>{d.rotulo}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="lead-tentativas" className="label">Tentativas</label>
            <select id="lead-tentativas" name="tentativas" defaultValue={tentativasFiltro ?? ""} className="input">
              <option value="">Todas</option>
              {TENTATIVAS_QUIZ.map((t) => (
                <option key={t.id} value={t.id}>{t.rotulo}</option>
              ))}
            </select>
          </div>
          <button type="submit" className="btn-primary self-end">
            Filtrar leads
          </button>
        </form>

        {leadDetalhado && (
          <DetalheLead
            lead={leadDetalhado}
            hrefVoltar={`/admin?${queryLeadsPreservada}#leads-recentes`}
          />
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-3">
          <ResumoLeads
            titulo="Causa dominante"
            descricao="O que mais derruba nota no público que chega."
            linhas={leadsPorCausa.map((r: any) => ({
              chave: r.chave,
              rotulo:
                AUTOPSIA_INFO[r.chave as CategoriaAutopsia]?.rotulo ?? r.chave,
              total: inteiro(r.total),
            }))}
            total={totalLeads}
          />
          <ResumoLeads
            titulo="Dificuldade auto-relatada"
            descricao="Maturidade declarada na etapa 2 do quiz."
            linhas={leadsPorDificuldade.map((r: any) => ({
              chave: r.chave,
              rotulo: DIFICULDADES_QUIZ.find((d) => d.id === r.chave)?.rotulo ?? r.chave,
              total: inteiro(r.total),
            }))}
            total={totalLeads}
          />
          <ResumoLeads
            titulo="Tentativas no concurso"
            descricao="Quantas vezes o lead já tentou a mesma prova."
            linhas={leadsPorTentativas.map((r: any) => ({
              chave: r.chave,
              rotulo: TENTATIVAS_QUIZ.find((t) => t.id === r.chave)?.rotulo ?? r.chave,
              total: inteiro(r.total),
            }))}
            total={totalLeads}
          />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <ResumoLeads
            titulo="Concurso/prova alvo mais citados"
            descricao="Texto livre informado pelo lead na primeira etapa."
            linhas={leadsPorConcurso.map((r: any) => ({
              chave: r.chave,
              rotulo: r.chave,
              total: inteiro(r.total),
            }))}
            total={totalLeads}
          />
          <section className="rounded-xl border border-gray-200 p-4">
            <h3 className="text-sm font-semibold text-gray-900">Origem e campanha</h3>
            <p className="mt-1 text-xs text-gray-500">UTMs capturadas na entrada do quiz pelos criativos.</p>
            {leadsPorOrigem.length === 0 ? (
              <p className="mt-4 text-sm text-gray-600">Nenhuma origem registrada no período.</p>
            ) : (
              <ul className="mt-4 space-y-3">
                {leadsPorOrigem.map((r: any) => (
                  <li key={`${r.chave}-${r.campanha}`} className="flex items-center justify-between gap-3 border-b border-gray-50 pb-3 last:border-0 last:pb-0">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-gray-900">{r.chave}</p>
                      <p className="truncate text-xs text-gray-500">{r.campanha}</p>
                    </div>
                    <span className="chip shrink-0">{fmtNum(r.total)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div id="leads-recentes" className="mt-6 scroll-mt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-base font-semibold text-gray-900">Leads recentes</h3>
              <p className="mt-1 text-xs text-gray-500">
                Abra um lead para ver todas as respostas das etapas, placar e UTMs.
              </p>
            </div>
            <span className="chip">
              {fmtNum(leadsRecentes.length)} exibido(s)
            </span>
          </div>

          {leadsRecentes.length === 0 ? (
            <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Nenhum lead encontrado para os filtros atuais. Ajuste o período ou limpe os filtros de leads.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full min-w-[920px] text-left text-sm">
                <thead>
                  <tr className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500">
                    <th className="pb-3 pr-4 font-medium">Lead</th>
                    <th className="pb-3 pr-4 font-medium">WhatsApp</th>
                    <th className="pb-3 pr-4 font-medium">Concurso alvo</th>
                    <th className="pb-3 pr-4 font-medium">Dificuldade</th>
                    <th className="pb-3 pr-4 font-medium">Tentativas</th>
                    <th className="pb-3 pr-4 font-medium">Diagnóstico</th>
                    <th className="pb-3 pr-4 font-medium">Origem</th>
                    <th className="pb-3 font-medium">Chegou em</th>
                  </tr>
                </thead>
                <tbody>
                  {leadsRecentes.map((l: any) => {
                    const causa = (CATEGORIAS_AUTOPSIA as readonly string[]).includes(l.causa_dominante)
                      ? (l.causa_dominante as CategoriaAutopsia)
                      : null;
                    const hrefDetalhe = `/admin?periodo=${periodo}${leadBuscaRaw ? `&leadQ=${encodeURIComponent(leadBuscaRaw)}` : ""}${causaFiltro ? `&causa=${causaFiltro}` : ""}${dificuldadeFiltro ? `&dificuldade=${dificuldadeFiltro}` : ""}${tentativasFiltro ? `&tentativas=${tentativasFiltro}` : ""}&leadId=${l.id}#lead-detalhe`;
                    return (
                      <tr key={l.id} className="border-b border-gray-50 align-top last:border-0">
                        <td className="py-3 pr-4">
                          <Link href={hrefDetalhe} className="font-medium text-violet-700 underline-offset-2 hover:underline">
                            {l.nome || "—"}
                          </Link>
                          {l.email ? (
                            <span className="mt-0.5 block max-w-[220px] truncate text-xs text-gray-500">{l.email}</span>
                          ) : (
                            <span className="mt-0.5 block text-xs text-gray-400">sem e-mail (fluxo atual)</span>
                          )}
                          {l.virou_usuario_por_email && (
                            <span className="chip mt-1 border-emerald-200 bg-emerald-50 text-emerald-700">
                              já criou conta
                            </span>
                          )}
                        </td>
                        <td className="py-3 pr-4 whitespace-nowrap text-gray-700">
                          {l.whatsapp || l.celular_normalizado || "—"}
                        </td>
                        <td className="max-w-[220px] py-3 pr-4 text-gray-700">
                          <span className="line-clamp-2">{l.concurso_alvo || "—"}</span>
                        </td>
                        <td className="py-3 pr-4 text-gray-700">
                          {DIFICULDADES_QUIZ.find((d) => d.id === l.dificuldade)?.rotulo ?? l.dificuldade ?? "—"}
                        </td>
                        <td className="py-3 pr-4 text-gray-700">
                          {TENTATIVAS_QUIZ.find((t) => t.id === l.tentativas)?.rotulo ?? l.tentativas ?? "—"}
                        </td>
                        <td className="py-3 pr-4">
                          {causa ? (
                            <span className="chip border-violet-200 bg-violet-50 text-violet-700">
                              {AUTOPSIA_INFO[causa].rotulo}
                            </span>
                          ) : (
                            <span className="text-gray-500">—</span>
                          )}
                        </td>
                        <td className="max-w-[180px] py-3 pr-4 text-xs text-gray-600">
                          <span className="block truncate">{l.utm_source || "direto/sem utm"}</span>
                          <span className="block truncate text-gray-400">{l.utm_campaign || "sem campanha"}</span>
                        </td>
                        <td className="py-3 whitespace-nowrap text-gray-500">{fmtData(l.criado_em)}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </section>

      <p className="mt-6 text-xs leading-relaxed text-gray-400">
        Custos convertidos a R$ 5,20/US$ apenas para leitura gerencial. Os valores são estimativas calculadas dos tokens retornados pelo provedor e dos preços configurados no painel.
      </p>
    </main>
  );
}

function ResumoLeads({
  titulo,
  descricao,
  linhas,
  total,
}: {
  titulo: string;
  descricao: string;
  linhas: Array<{ chave: string; rotulo: string; total: number }>;
  total: number;
}) {
  const max = Math.max(1, ...linhas.map((l) => l.total));
  return (
    <section className="rounded-xl border border-gray-200 p-4">
      <h3 className="text-sm font-semibold text-gray-900">{titulo}</h3>
      <p className="mt-1 text-xs text-gray-500">{descricao}</p>
      {linhas.length === 0 ? (
        <p className="mt-4 text-sm text-gray-600">Sem dados no período.</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {linhas.map((l) => {
            const pctTotal = total > 0 ? Math.round((l.total / total) * 100) : 0;
            return (
              <li key={l.chave}>
                <div className="flex items-center justify-between gap-3 text-sm">
                  <span className="min-w-0 truncate font-medium text-gray-800" title={l.rotulo}>
                    {l.rotulo}
                  </span>
                  <span className="shrink-0 text-xs text-gray-500">
                    {fmtNum(l.total)} · {pctTotal}%
                  </span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
                  <div
                    className="h-full rounded-full bg-violet-500"
                    style={{ width: `${Math.max(3, Math.round((l.total / max) * 100))}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

function rotuloRespostaLead(situacaoId: string, opcaoId: string): string {
  const situacao = SITUACOES_QUIZ.find((s) => s.id === situacaoId);
  return situacao?.opcoes.find((o) => o.id === opcaoId)?.rotulo ?? opcaoId;
}

function DetalheLead({
  lead,
  hrefVoltar,
}: {
  lead: any;
  hrefVoltar: string;
}) {
  const respostas: Record<string, string> =
    lead.respostas && typeof lead.respostas === "object" ? lead.respostas : {};
  const placar: Record<string, number> =
    lead.placar && typeof lead.placar === "object" ? lead.placar : {};
  const causa = (CATEGORIAS_AUTOPSIA as readonly string[]).includes(lead.causa_dominante)
    ? (lead.causa_dominante as CategoriaAutopsia)
    : null;
  const secundaria = (CATEGORIAS_AUTOPSIA as readonly string[]).includes(lead.causa_secundaria ?? "")
    ? (lead.causa_secundaria as CategoriaAutopsia)
    : null;
  const whatsappLimpo = String(lead.whatsapp ?? lead.celular_normalizado ?? "").replace(/\D/g, "");
  const linkWhats =
    whatsappLimpo.length >= 10
      ? `https://wa.me/55${whatsappLimpo.startsWith("55") ? whatsappLimpo.slice(2) : whatsappLimpo}`
      : null;

  return (
    <section id="lead-detalhe" className="mt-6 scroll-mt-6 rounded-xl border border-violet-200 bg-violet-50/60 p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-violet-600">
            Lead selecionado
          </p>
          <h3 className="mt-1 truncate text-lg font-bold text-gray-900">{lead.nome || "—"}</h3>
          <p className="mt-1 text-xs text-gray-600">
            Chegou em {fmtData(lead.criado_em)}
            {lead.concurso_alvo ? ` · ${lead.concurso_alvo}` : ""}
          </p>
        </div>
        <Link href={hrefVoltar} className="btn-ghost min-h-11 sm:min-h-9">
          Fechar detalhe
        </Link>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-lg bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-gray-500">WhatsApp</p>
          {linkWhats ? (
            <a href={linkWhats} target="_blank" rel="noopener noreferrer" className="mt-1 block break-all text-sm font-medium text-violet-700 underline underline-offset-2">
              {lead.whatsapp || lead.celular_normalizado}
            </a>
          ) : (
            <p className="mt-1 text-sm text-gray-700">{lead.whatsapp || lead.celular_normalizado || "—"}</p>
          )}
        </div>
        <div className="rounded-lg bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-gray-500">Dificuldade</p>
          <p className="mt-1 text-sm font-medium text-gray-900">
            {DIFICULDADES_QUIZ.find((d) => d.id === lead.dificuldade)?.rotulo ?? lead.dificuldade ?? "—"}
          </p>
        </div>
        <div className="rounded-lg bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-gray-500">Tentativas</p>
          <p className="mt-1 text-sm font-medium text-gray-900">
            {TENTATIVAS_QUIZ.find((t) => t.id === lead.tentativas)?.rotulo ?? lead.tentativas ?? "—"}
          </p>
        </div>
        <div className="rounded-lg bg-white p-3">
          <p className="text-[11px] uppercase tracking-wide text-gray-500">Diagnóstico</p>
          <p className="mt-1 text-sm font-medium text-gray-900">
            {causa ? AUTOPSIA_INFO[causa].rotulo : "—"}
            {secundaria ? (
              <span className="block text-xs font-normal text-gray-500">
                Secundária: {AUTOPSIA_INFO[secundaria].rotulo}
              </span>
            ) : null}
          </p>
        </div>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-lg bg-white p-4">
          <h4 className="text-sm font-semibold text-gray-900">Respostas por etapa</h4>
          <ol className="mt-3 space-y-4">
            <li>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Etapa 1 · Concurso/prova alvo</p>
              <p className="mt-1 text-sm text-gray-800">{lead.concurso_alvo || "—"}</p>
            </li>
            <li>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Etapa 2 · Dificuldade atual</p>
              <p className="mt-1 text-sm text-gray-800">
                {DIFICULDADES_QUIZ.find((d) => d.id === lead.dificuldade)?.rotulo ?? lead.dificuldade ?? "—"}
              </p>
            </li>
            <li>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">Etapa 3 · Tentativas neste concurso</p>
              <p className="mt-1 text-sm text-gray-800">
                {TENTATIVAS_QUIZ.find((t) => t.id === lead.tentativas)?.rotulo ?? lead.tentativas ?? "—"}
              </p>
            </li>
            {SITUACOES_QUIZ.map((s, idx) => (
              <li key={s.id}>
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  Etapa {idx + 4} · {s.titulo}
                </p>
                <p className="mt-1 text-sm leading-relaxed text-gray-800">
                  {respostas[s.id] ? rotuloRespostaLead(s.id, respostas[s.id]) : "— sem resposta —"}
                </p>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-4">
          <div className="rounded-lg bg-white p-4">
            <h4 className="text-sm font-semibold text-gray-900">Placar do diagnóstico</h4>
            <ul className="mt-3 space-y-2">
              {CATEGORIAS_AUTOPSIA.map((cat) => (
                <li key={cat} className="flex items-center justify-between gap-3 text-sm">
                  <span className="text-gray-700">{AUTOPSIA_INFO[cat].rotulo}</span>
                  <strong className="text-gray-900">{fmtNum(placar[cat] ?? 0)} pts</strong>
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg bg-white p-4">
            <h4 className="text-sm font-semibold text-gray-900">Origem da campanha</h4>
            <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
              <dt className="text-gray-500">utm_source</dt><dd className="break-all text-gray-800">{lead.utm_source || "—"}</dd>
              <dt className="text-gray-500">utm_medium</dt><dd className="break-all text-gray-800">{lead.utm_medium || "—"}</dd>
              <dt className="text-gray-500">utm_campaign</dt><dd className="break-all text-gray-800">{lead.utm_campaign || "—"}</dd>
              <dt className="text-gray-500">utm_content</dt><dd className="break-all text-gray-800">{lead.utm_content || "—"}</dd>
              <dt className="text-gray-500">utm_term</dt><dd className="break-all text-gray-800">{lead.utm_term || "—"}</dd>
              <dt className="text-gray-500">fbclid</dt><dd className="break-all text-gray-800">{lead.fbclid || "—"}</dd>
              <dt className="text-gray-500">Consentimento</dt><dd className="text-gray-800">{lead.consentimento ? "sim" : "não"}</dd>
              <dt className="text-gray-500">Atualizado</dt><dd className="text-gray-800">{fmtData(lead.atualizado_em)}</dd>
            </dl>
          </div>
        </div>
      </div>
    </section>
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
    case "importacao":
      return "Importação de prova (IA)";
    default:
      return endpoint;
  }
}
