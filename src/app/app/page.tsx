import Link from "next/link";
import { Suspense } from "react";
import { exigirSessao } from "@/lib/auth";
import { query, rawQuery } from "@/lib/db";

export default function AppHome() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-40 items-center justify-center text-sm text-gray-500">
          Carregando painel…
        </div>
      }
    >
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const sessao = await exigirSessao();

  const [concursos, qtdQuestoes, simulados, revisoes] = await Promise.all([
    query<{ id: string; nome: string; banca: string | null; tempo_prova_min: number | null }>`
      SELECT id, nome, banca, tempo_prova_min FROM concursos
      WHERE user_id = ${sessao.userId} ORDER BY criado_em DESC LIMIT 3`,
    contar(sessao.userId, "questoes"),
    contar(sessao.userId, "simulados"),
    contar(sessao.userId, "revisoes"),
  ]);

  const ultimoResultado = await query<{ nota: number; titulo: string; entregue_em: string }>`
    SELECT t.nota, s.titulo, t.entregue_em::text
    FROM tentativas t JOIN simulados s ON s.id = t.simulado_id
    WHERE t.user_id = ${sessao.userId} AND t.entregue_em IS NOT NULL
    ORDER BY t.entregue_em DESC LIMIT 1`;

  const primeiroAcesso = concursos.length === 0 && qtdQuestoes === 0;

  return (
    <div className="space-y-8 animate-fade-up">
      {/* Saudação */}
      <div>
        <h1 className="text-2xl font-bold lg:text-3xl">
          Olá, <span className="text-violet-600">futuro aprovado</span> 👋
        </h1>
        <p className="mt-1 text-sm text-gray-500">
          {primeiroAcesso
            ? "Vamos começar: cadastre seu concurso alvo e cole o edital."
            : "Continue de onde parou. Seu cérebro está esperando."}
        </p>
      </div>

      {/* Ação principal */}
      {primeiroAcesso ? (
        <div className="card border-violet-200 bg-gradient-to-br from-violet-50 to-gray-50 p-6 lg:p-8">
          <h2 className="text-lg font-semibold">Primeiro passo: seu concurso alvo</h2>
          <p className="mt-2 max-w-xl text-sm text-gray-600">
            Cole o edital completo — a ITERA.IA detecta a <strong className="text-gray-900">banca</strong>,
            o <strong className="text-gray-900">tempo de prova</strong> e as <strong className="text-gray-900">matérias</strong> automaticamente.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
            <Link href="/app/concursos" className="btn-primary w-full sm:w-auto">Cadastrar concurso</Link>
            <Link href="/app/banco" className="btn-ghost w-full sm:w-auto">Subir prova antiga</Link>
          </div>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          <StatCard titulo="Questões no banco" valor={qtdQuestoes} href="/app/banco" />
          <StatCard titulo="Simulados feitos" valor={simulados} href="/app/simulados" />
          <StatCard titulo="Revisões pendentes" valor={revisoes} href="/app/cerebro" destaque />
        </div>
      )}

      {/* Último resultado */}
      {ultimoResultado.length > 0 && (
        <div className="card flex flex-wrap items-center justify-between gap-4 p-4 sm:p-5">
          <div>
            <p className="text-xs uppercase tracking-wide text-gray-500">Último simulado</p>
            <p className="mt-1 font-medium">{ultimoResultado[0].titulo}</p>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-3xl font-bold text-violet-600">
              {Number(ultimoResultado[0].nota).toFixed(1)}
              <span className="text-sm text-gray-500">/100</span>
            </span>
            <Link href="/app/cerebro" className="btn-ghost">Ver meu cérebro</Link>
          </div>
        </div>
      )}

      {/* Concursos alvo */}
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold uppercase tracking-wide text-gray-500">
            Concursos alvo
          </h2>
          <Link href="/app/concursos" className="text-xs text-violet-600 hover:text-violet-700">
            gerenciar →
          </Link>
        </div>

        {concursos.length === 0 ? (
          <div className="card p-6 text-sm text-gray-500">
            Nenhum concurso cadastrado ainda.{" "}
            <Link href="/app/concursos" className="text-violet-600 hover:underline">
              Cadastre o seu →
            </Link>
          </div>
        ) : (
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {concursos.map((c) => (
              <div key={c.id} className="card p-4">
                <p className="font-medium">{c.nome}</p>
                <div className="mt-2 flex flex-wrap gap-1.5">
                  {c.banca && <span className="chip">{c.banca}</span>}
                  {c.tempo_prova_min && (
                    <span className="chip">⏱ {c.tempo_prova_min} min</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Ações rápidas */}
      <div className="grid gap-3 sm:grid-cols-3">
        <QuickAction href="/app/simulados/novo" titulo="Novo simulado" subtitulo="Gere em segundos" />
        <QuickAction href="/app/banco" titulo="Banco de questões" subtitulo="Suba provas antigas" />
        <QuickAction href="/app/cerebro" titulo="Seu Cérebro" subtitulo="Veja seu aprendizado" />
      </div>
    </div>
  );
}

/** Contagem com nome de tabela dinâmico (whitelist — nunca string do usuário). */
async function contar(userId: string, tabela: "questoes" | "simulados" | "revisoes") {
  const filtro =
    tabela === "revisoes"
      ? `WHERE user_id = $1 AND proxima_em <= now() + interval '3 days'`
      : `WHERE user_id = $1`;
  const rows = await rawQuery<{ n: number }>(
    `SELECT count(*)::int AS n FROM ${tabela} ${filtro}`,
    [userId]
  );
  return rows[0]?.n ?? 0;
}

function StatCard({
  titulo,
  valor,
  href,
  destaque,
}: {
  titulo: string;
  valor: number;
  href: string;
  destaque?: boolean;
}) {
  return (
    <Link
      href={href}
      className={`card p-5 transition hover:border-gray-300 ${
        destaque ? "border-violet-300" : ""
      }`}
    >
      <p className="text-xs uppercase tracking-wide text-gray-500">{titulo}</p>
      <p className={`mt-2 text-3xl font-bold ${destaque ? "text-violet-600" : "text-gray-900"}`}>
        {valor}
      </p>
    </Link>
  );
}

function QuickAction({ href, titulo, subtitulo }: { href: string; titulo: string; subtitulo: string }) {
  return (
    <Link href={href} className="card p-4 transition hover:border-violet-300">
      <p className="text-sm font-semibold">{titulo}</p>
      <p className="mt-0.5 text-xs text-gray-500">{subtitulo}</p>
    </Link>
  );
}
