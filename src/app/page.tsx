import Link from "next/link";
import { Suspense } from "react";
import { getSessao } from "@/lib/auth";

const ETAPAS = [
  {
    titulo: "1. Cadastre seu concurso alvo",
    texto: "Cole o edital — a IA detecta banca, tempo de prova e matérias automaticamente.",
  },
  {
    titulo: "2. Monte seu banco de questões",
    texto: "Suba provas antigas ou cadastre questões. Classificação automática por matéria.",
  },
  {
    titulo: "3. Gere simulados sob medida",
    texto: "Escolha as matérias e a quantidade. Cabeçalho de prova e cronômetro configurável.",
  },
  {
    titulo: "4. Veja seu cérebro aprender",
    texto: "Correção automática, resultado final e o Cérebro Graft visualizando suas sinapses.",
  },
];

export default async function Home() {
  return (
    <main className="flex flex-1 flex-col">
      {/* Header */}
      <header className="flex items-center justify-between px-6 py-5 lg:px-12">
        <span className="text-lg font-bold">
          <span className="text-gray-900">
            ITERA.IA
          </span>
        </span>
        <nav className="flex items-center gap-3">
          <Suspense fallback={<span className="h-9 w-32" />}>
            <NavSessao />
          </Suspense>
        </nav>
      </header>

      {/* Hero */}
      <section className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center lg:py-24">
        <span className="chip mb-6 border-violet-200 bg-violet-50 text-violet-700">
          Motor de Aprovação em Concursos
        </span>
        <h1 className="max-w-3xl text-4xl font-bold leading-tight tracking-tight lg:text-6xl">
          Inteligência adaptativa para{" "}
          <span className="bg-gradient-to-r from-violet-600 via-violet-500 to-fuchsia-500 bg-clip-text text-transparent">
            passar no concurso
          </span>{" "}
          que você escolheu.
        </h1>
        <p className="mt-6 max-w-2xl text-base text-gray-600 lg:text-lg">
          O ITERA.IA gera simulados com o enunciado da sua banca, corrige
          automaticamente, audita seus erros e mostra — visualmente — o seu
          aprendizado se conectando.
        </p>

        <div className="mt-10 flex flex-wrap items-center justify-center gap-4">
          <Link href="/cadastro" className="btn-primary px-6 py-3 text-base">
            Começar grátis
          </Link>
          <Suspense fallback={<span className="btn-ghost px-6 py-3 text-base">Já tenho conta</span>}>
            <AcaoHero />
          </Suspense>
        </div>

        {/* Etapas */}
        <div className="mt-16 grid w-full max-w-5xl gap-4 text-left sm:grid-cols-2 lg:grid-cols-4">
          {ETAPAS.map((e) => (
            <div key={e.titulo} className="card p-5">
              <h3 className="text-sm font-semibold text-gray-900">{e.titulo}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{e.texto}</p>
            </div>
          ))}
        </div>

        {/* Planos */}
        <div className="mt-16 w-full max-w-4xl">
          <h2 className="text-center text-sm font-semibold uppercase tracking-wide text-gray-500">
            Planos
          </h2>
          <div className="mt-6 grid gap-4 text-left sm:grid-cols-2">
            <div className="card p-6">
              <p className="text-sm font-semibold uppercase tracking-wide text-gray-500">
                Grátis
              </p>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                Cadastre seu concurso alvo, monte o banco de questões e gere
                simulados com correção automática.
              </p>
              <Link href="/cadastro" className="btn-ghost mt-5">
                Começar grátis
              </Link>
            </div>
            <div className="card border-violet-300 p-6">
              <p className="text-sm font-semibold uppercase tracking-wide text-violet-700">
                ITERA.IA PRO
              </p>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">
                Análise de edital por IA (Gemini), simulados ilimitados com
                cabeçalho de banca real e o Cérebro Graft completo.
              </p>
              <Link href="/cadastro" className="btn-primary mt-5">
                Assinar PRO
              </Link>
            </div>
          </div>
        </div>
      </section>

      <footer className="px-6 py-8 text-center text-xs text-gray-500">
        ITERA.IA — Inteligência Adaptativa para Concursos
      </footer>
    </main>
  );
}

/** Botões do header — lê a sessão em streaming (Cache Components). */
async function NavSessao() {
  const sessao = await getSessao();
  if (sessao) {
    return <Link href="/app" className="btn-primary">Ir para o app</Link>;
  }
  return (
    <>
      <Link href="/login" className="btn-ghost">Entrar</Link>
      <Link href="/cadastro" className="btn-primary">Criar conta</Link>
    </>
  );
}

/** Ação secundária do hero — muda conforme o login. */
async function AcaoHero() {
  const sessao = await getSessao();
  return (
    <Link href={sessao ? "/app" : "/login"} className="btn-ghost px-6 py-3 text-base">
      {sessao ? "Abrir meu painel" : "Já tenho conta"}
    </Link>
  );
}
