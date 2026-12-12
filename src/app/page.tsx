import Link from "next/link";
import { Suspense, type ReactNode } from "react";
import { getSessao } from "@/lib/auth";
import {
  ComoFuncionaAbas,
  DemoSimulado,
  Estatisticas,
  Faq,
  Reveal,
} from "@/components/landing";

const BANCAS = [
  "CEBRASPE",
  "FGV",
  "FCC",
  "CESGRANRIO",
  "IBFC",
  "VUNESP",
  "CONSULPLAN",
  "IDECAN",
];

const RECURSOS: Array<{ titulo: string; texto: string; icone: ReactNode }> = [
  {
    titulo: "Simulado no estilo da sua banca",
    texto:
      "Importe provas antigas e gere questões novas no mesmo formato de enunciado e pegadinha — com cabeçalho de prova e cronômetro.",
    icone: (
      <>
        <circle cx="12" cy="12" r="9" />
        <circle cx="12" cy="12" r="5" />
        <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      </>
    ),
  },
  {
    titulo: "Correção automática imediata",
    texto:
      "Entregou, corrigiu. Nota, acertos por matéria e revisão questão a questão saem na hora — sem você conferir gabarito na mão.",
    icone: <path d="M4 12.5l5 5L20 6.5" strokeLinecap="round" strokeLinejoin="round" />,
  },
  {
    titulo: "Autópsia do Erro",
    texto:
      "A IA diagnostica a causa natural do erro — atenção, conhecimento, interpretação ou tempo — e você confirma. O estudo ataca a razão, não o genérico.",
    icone: (
      <>
        <circle cx="11" cy="11" r="7" />
        <path d="M21 21l-4.3-4.3" strokeLinecap="round" />
      </>
    ),
  },
  {
    titulo: "Resolução que ensina",
    texto:
      "Passo a passo da questão, mini-conceito, macetes da banca e direção de estudo ordenada — até você dominar o tema, não só decorar a resposta.",
    icone: (
      <>
        <path d="M4 5v14c2-1.4 4-2 6-2s4 .6 6 2V7c-2-1.4-4-2-6-2S6 5.6 4 5z" strokeLinejoin="round" />
        <path d="M12 5v14" strokeLinecap="round" />
      </>
    ),
  },
  {
    titulo: "Importe provas antigas",
    texto:
      "Suba PDF ou TXT: as questões são reconhecidas e classificadas por matéria automaticamente, prontas para virar simulados.",
    icone: (
      <>
        <path d="M12 16V4m0 0L8 8m4-4l4 4" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" strokeLinecap="round" />
      </>
    ),
  },
  {
    titulo: "Fixação subindo de nível",
    texto:
      "Três exercícios progressivos por questão errada — do direto ao estilo banca — para o conteúdo grudar de verdade.",
    icone: (
      <>
        <path d="M4 20v-6m5.3 6V10m5.4 10V6M20 20V3" strokeLinecap="round" />
      </>
    ),
  },
];

const INCLUSO = [
  "Simulados no estilo da sua banca, sob demanda",
  "Correção automática + desempenho por matéria",
  "Autópsia do Erro em todas as questões erradas",
  "Resolução comentada com macetes e mini-conceito",
  "Exercícios de fixação em 3 níveis por erro",
  "Importação de provas em PDF/TXT ilimitada",
];

export default async function Home() {
  return (
    <main className="flex flex-1 flex-col">
      {/* Header fixo */}
      <header className="sticky top-0 z-40 border-b border-gray-200/70 bg-white/80 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4 lg:px-12">
          <span className="text-lg font-bold tracking-tight text-gray-900">
            ITERA.IA
          </span>
          <nav className="hidden items-center gap-7 text-sm font-medium text-gray-600 lg:flex">
            <a href="#como-funciona" className="hover:text-gray-900">
              Como funciona
            </a>
            <a href="#recursos" className="hover:text-gray-900">
              Recursos
            </a>
            <a href="#preco" className="hover:text-gray-900">
              Preço
            </a>
            <a href="#faq" className="hover:text-gray-900">
              Dúvidas
            </a>
          </nav>
          <nav className="flex items-center gap-3">
            <Suspense fallback={<span className="h-9 w-32" />}>
              <NavSessao />
            </Suspense>
          </nav>
        </div>
      </header>

      {/* Hero + demo interativa */}
      <section className="relative overflow-hidden">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 top-10 h-96 w-96 rounded-full bg-violet-500/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -left-40 bottom-0 h-80 w-80 rounded-full bg-violet-500/10 blur-3xl"
        />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-6 py-14 lg:grid-cols-2 lg:gap-16 lg:px-12 lg:py-24">
          <div className="text-center lg:text-left animate-fade-up">
            <span className="chip border-violet-200 bg-violet-50 font-medium text-violet-700">
              Motor de Aprovação em Concursos
            </span>
            <h1 className="mt-6 text-4xl font-bold leading-[1.1] tracking-tight text-gray-900 lg:text-6xl">
              Inteligência adaptativa para{" "}
              <span className="text-violet-600">passar no concurso</span> que
              você escolheu.
            </h1>
            <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-gray-600 lg:mx-0 lg:text-lg">
              Importe seu edital e provas antigas, receba simulados no estilo
              da sua banca, corrija na hora — e descubra{" "}
              <strong className="text-gray-900">
                exatamente por que você errou
              </strong>
              , com o caminho de estudo para não errar de novo.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-4 lg:justify-start">
              <Link href="/cadastro" className="btn-primary px-6 py-3 text-base">
                Começar agora
              </Link>
              <Suspense
                fallback={
                  <span className="btn-ghost px-6 py-3 text-base">
                    Já tenho conta
                  </span>
                }
              >
                <AcaoHero />
              </Suspense>
            </div>

            <ul className="mt-6 flex flex-wrap justify-center gap-x-5 gap-y-1.5 text-xs text-gray-600 lg:justify-start">
              {[
                "Pix, cartão ou boleto",
                "Confirmação por e-mail",
                "Acesso completo desde o primeiro dia",
              ].map((t) => (
                <li key={t} className="flex items-center gap-1.5">
                  <span className="font-bold text-violet-600">✓</span> {t}
                </li>
              ))}
            </ul>
          </div>

          <Reveal>
            <DemoSimulado />
          </Reveal>
        </div>
      </section>

      {/* Bancas (marquee) */}
      <section className="border-y border-gray-200/80 bg-white py-5">
        <p className="px-6 text-center text-[11px] font-semibold uppercase tracking-[0.2em] text-gray-400">
          Questões no estilo das principais bancas
        </p>
        <div className="relative mt-3 overflow-hidden">
          <div className="flex w-max animate-marquee gap-14 pr-14">
            {[...BANCAS, ...BANCAS].map((b, i) => (
              <span
                key={`${b}-${i}`}
                className="text-sm font-bold tracking-widest text-gray-400"
              >
                {b}
              </span>
            ))}
          </div>
        </div>
      </section>

      {/* Números */}
      <section className="mx-auto w-full max-w-5xl px-6 py-14 lg:py-20">
        <Reveal>
          <Estatisticas />
        </Reveal>
      </section>

      {/* Como funciona */}
      <section id="como-funciona" className="scroll-mt-24 px-6 pb-20 lg:pb-28">
        <div className="mx-auto max-w-4xl">
          <Reveal>
            <h2 className="text-center text-3xl font-bold tracking-tight text-gray-900 lg:text-4xl">
              Do edital à aprovação,{" "}
              <span className="text-violet-600">em 3 movimentos</span>
            </h2>
            <p className="mx-auto mt-3 max-w-2xl text-center text-gray-600">
              Nada de montar questão por questão. Você alimenta a plataforma
              uma vez — ela treina você todo dia.
            </p>
          </Reveal>
          <Reveal className="mt-10">
            <ComoFuncionaAbas />
          </Reveal>
        </div>
      </section>

      {/* Recursos */}
      <section id="recursos" className="scroll-mt-24 bg-white px-6 py-20 lg:py-28">
        <div className="mx-auto max-w-6xl">
          <Reveal>
            <h2 className="text-center text-3xl font-bold tracking-tight text-gray-900 lg:text-4xl">
              Tudo para você{" "}
              <span className="text-violet-600">dominar</span>, não só treinar
            </h2>
          </Reveal>
          <div className="mt-12 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {RECURSOS.map((r, i) => (
              <Reveal key={r.titulo} className={i % 3 === 1 ? "lg:translate-y-4" : ""}>
                <div className="card group h-full p-6 transition duration-300 hover:-translate-y-1 hover:border-violet-300 hover:shadow-lg">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-50 text-violet-600 transition group-hover:bg-violet-100">
                    <svg
                      width="22"
                      height="22"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      aria-hidden
                    >
                      {r.icone}
                    </svg>
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-gray-900">
                    {r.titulo}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">
                    {r.texto}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      {/* Preço */}
      <section id="preco" className="scroll-mt-24 px-6 py-20 lg:py-28">
        <div className="mx-auto max-w-xl">
          <Reveal>
            <h2 className="text-center text-3xl font-bold tracking-tight text-gray-900 lg:text-4xl">
              Um plano. <span className="text-violet-600">Tudo liberado.</span>
            </h2>
            <p className="mt-3 text-center text-gray-600">
              Sem plano grátis pela metade: você assina uma vez e usa o
              ITERA.IA completo desde o primeiro dia.
            </p>
          </Reveal>
          <Reveal className="mt-10">
            <div className="card relative border-violet-300 p-8 shadow-[0_16px_50px_rgba(124,58,237,0.12)]">
              <span className="chip absolute -top-3 left-1/2 -translate-x-1/2 border-violet-200 bg-violet-600 font-bold text-white">
                ITERA.IA PRO
              </span>
              <p className="mt-2 text-center">
                <span className="text-5xl font-bold tracking-tight text-gray-900">
                  R$ 39,90
                </span>
                <span className="text-gray-500">/mês</span>
              </p>
              <ul className="mx-auto mt-7 max-w-sm space-y-2.5 text-sm text-gray-700">
                {INCLUSO.map((item) => (
                  <li key={item} className="flex gap-2.5">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-violet-100 text-[11px] font-bold text-violet-700">
                      ✓
                    </span>
                    {item}
                  </li>
                ))}
              </ul>
              <Link
                href="/cadastro"
                className="btn-primary mt-8 w-full py-3 text-base"
              >
                Criar conta e assinar
              </Link>
              <p className="mt-3 text-center text-xs text-gray-500">
                Pix, cartão ou boleto · acesso liberado após a confirmação do
                pagamento
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 px-6 pb-20 lg:pb-28">
        <div className="mx-auto max-w-3xl">
          <Reveal>
            <h2 className="text-center text-3xl font-bold tracking-tight text-gray-900">
              Perguntas frequentes
            </h2>
          </Reveal>
          <Reveal className="mt-8">
            <Faq />
          </Reveal>
        </div>
      </section>

      {/* CTA final */}
      <section className="px-6 pb-20 lg:pb-28">
        <Reveal className="mx-auto max-w-5xl">
          <div className="rounded-3xl bg-[#1e2530] px-8 py-14 text-center lg:py-16">
            <h2 className="mx-auto max-w-2xl text-3xl font-bold leading-tight tracking-tight text-white lg:text-4xl">
              Seu próximo simulado já sabe{" "}
              <span className="text-violet-400">onde você erra.</span>
            </h2>
            <p className="mx-auto mt-4 max-w-xl text-gray-300">
              Pare de estudar no escuro: descubra a causa de cada erro e
              receba o caminho exato para dominar o conteúdo.
            </p>
            <Link
              href="/cadastro"
              className="mt-8 inline-flex items-center justify-center rounded-xl bg-white px-7 py-3.5 text-base font-semibold text-gray-900 transition hover:bg-violet-100"
            >
              Começar agora — R$ 39,90/mês
            </Link>
            <p className="mt-3 text-xs text-gray-400">
              Pix, cartão ou boleto
            </p>
          </div>
        </Reveal>
      </section>

      <footer className="px-6 pb-28 pt-2 text-center text-xs text-gray-500 sm:pb-10">
        ITERA.IA — Inteligência Adaptativa para Concursos
      </footer>

      {/* CTA fixo no mobile */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-gray-200 bg-white/95 p-3 backdrop-blur sm:hidden">
        <div className="flex items-center justify-between gap-3">
          <p className="leading-tight">
            <span className="block text-sm font-bold text-gray-900">
              R$ 39,90/mês
            </span>
            <span className="block text-[11px] text-gray-500">
              Pix · cartão · boleto
            </span>
          </p>
          <Link href="/cadastro" className="btn-primary px-5 py-2.5">
            Começar agora
          </Link>
        </div>
      </div>
    </main>
  );
}

/** Botões do header — lê a sessão em streaming (Cache Components). */
async function NavSessao() {
  const sessao = await getSessao();
  if (sessao) {
    return (
      <Link href="/app" className="btn-primary">
        Ir para o app
      </Link>
    );
  }
  return (
    <>
      <Link href="/login" className="btn-ghost">
        Entrar
      </Link>
      <Link href="/cadastro" className="btn-primary">
        Criar conta
      </Link>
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
