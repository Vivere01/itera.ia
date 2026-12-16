import Link from "next/link";
import { Suspense } from "react";
import { getSessao } from "@/lib/auth";
import {
  DepoimentosMarquee,
  Faq,
  Reveal,
  TituloDigitando,
  VslSlot,
} from "@/components/landing";

const PASSOS = [
  {
    numero: "1",
    titulo: "Importe seu edital e suas provas",
    texto:
      "PDF ou texto: as questões são reconhecidas e classificadas por matéria automaticamente.",
  },
  {
    numero: "2",
    titulo: "Simule no estilo da sua banca",
    texto:
      "Simulados sob demanda com cabeçalho de prova, cronômetro e correção automática.",
  },
  {
    numero: "3",
    titulo: "Domine com a Autópsia do Erro",
    texto:
      "Descubra a causa de cada erro e receba a resolução, os macetes e a fixação sob medida.",
  },
];

const INCLUSO = [
  "Simulados no estilo da sua banca, sob demanda",
  "Correção automática + desempenho por matéria",
  "Autópsia do Erro em todas as questões erradas",
  "Resolução comentada com macetes e mini-conceito",
  "Exercícios de fixação em 3 níveis por erro",
  "Importação de provas em PDF/TXT",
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

      {/* Hero — título digitando + CTAs + slot da VSL */}
      <section className="relative overflow-hidden px-6 pb-20 pt-16 text-center lg:pb-24 lg:pt-24">
        <div
          aria-hidden
          className="pointer-events-none absolute -right-32 top-0 h-80 w-80 rounded-full bg-violet-500/10 blur-3xl"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -left-32 bottom-0 h-80 w-80 rounded-full bg-violet-500/10 blur-3xl"
        />
        <div className="relative mx-auto max-w-4xl animate-fade-up">
          <span className="chip border-violet-200 bg-violet-50 font-medium text-violet-700">
            Motor de Aprovação em Concursos
          </span>
          <h1 className="mx-auto mt-6 min-h-[3.4em] max-w-3xl text-4xl font-bold leading-[1.12] tracking-tight text-gray-900 lg:text-6xl">
            <TituloDigitando />
          </h1>
          <p className="mx-auto mt-4 max-w-2xl text-base leading-relaxed text-gray-600 lg:text-lg">
            Simulado no estilo da sua banca, correção automática — e a{" "}
            <strong className="text-gray-900">
              autópsia de cada erro
            </strong>{" "}
            mostrando a causa e o caminho de estudo para você parar de
            repetir o mesmo erro.
          </p>

          <div className="mt-9 flex flex-wrap items-center justify-center gap-4">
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

          <p className="mt-4 text-xs text-gray-500">
            Pix, cartão ou boleto · R$ 39,90/mês · acesso completo desde o
            primeiro dia
          </p>

          <Reveal>
            <VslSlot />
          </Reveal>
        </div>
      </section>

      {/* Dor — identificação em 5 segundos */}
      <section className="px-6 pb-16 lg:pb-20">
        <Reveal className="mx-auto max-w-3xl">
          <div className="card border-violet-200 p-8 text-left">
            <h2 className="text-xl font-bold leading-snug tracking-tight text-gray-900 lg:text-2xl">
              Estudar mais não resolve se você não sabe{" "}
              <span className="text-violet-600">por que erra.</span>
            </h2>
            <ul className="mt-5 space-y-3 text-sm leading-relaxed text-gray-700 lg:text-base">
              <li className="flex gap-3">
                <span className="mt-0.5 font-bold text-violet-600">✗</span>
                Resolve listas enormes e continua caindo nas mesmas
                pegadinhas.
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 font-bold text-violet-600">✗</span>
                Não sabe se o problema é conteúdo, leitura do enunciado ou
                falta de tempo.
              </li>
              <li className="flex gap-3">
                <span className="mt-0.5 font-bold text-violet-600">✗</span>
                Descobre onde travou só no dia da prova — tarde demais.
              </li>
            </ul>
            <p className="mt-6 border-t border-gray-100 pt-5 text-sm leading-relaxed text-gray-700 lg:text-base">
              <strong className="text-gray-900">O ITERA.IA muda isso:</strong>{" "}
              cada erro é diagnosticado na autópsia e vira um plano de estudo
              sob medida — mini-conceito, macetes e exercícios em 3 níveis,
              focados na sua causa.
            </p>
          </div>
        </Reveal>
      </section>

      {/* Como funciona — 3 passos */}
      <section id="como-funciona" className="scroll-mt-24 px-6 pb-20 lg:pb-24">
        <div className="mx-auto max-w-5xl">
          <Reveal>
            <div className="grid gap-4 text-left sm:grid-cols-3">
              {PASSOS.map((p) => (
                <div key={p.numero} className="card p-6">
                  <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-600 text-sm font-bold text-white">
                    {p.numero}
                  </span>
                  <h3 className="mt-4 text-base font-semibold text-gray-900">
                    {p.titulo}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-gray-600">
                    {p.texto}
                  </p>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>

      {/* Depoimentos — marquee para a direita */}
      <section className="overflow-hidden pb-20 lg:pb-24">
        <Reveal className="mx-auto max-w-2xl px-6 text-center">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-violet-600">
            Depoimentos
          </p>
          <h2 className="mt-2 text-2xl font-bold tracking-tight text-gray-900 lg:text-3xl">
            Quem já está dentro, recomenda
          </h2>
        </Reveal>
        <Reveal className="mt-8">
          <DepoimentosMarquee />
        </Reveal>
      </section>

      {/* Preço */}
      <section id="preco" className="scroll-mt-24 px-6 pb-20 lg:pb-24">
        <div className="mx-auto max-w-xl">
          <Reveal>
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
              <p className="mt-2 text-center text-sm text-gray-600">
                Sem plano grátis pela metade: um único plano, completo.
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
              <p className="mt-2 text-center text-sm font-medium text-violet-700">
                Menos que uma pizza por mês para treinar com diagnóstico de
                cada erro.
              </p>
            </div>
          </Reveal>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-24 px-6 pb-20 lg:pb-24">
        <div className="mx-auto max-w-3xl">
          <Reveal>
            <h2 className="text-center text-3xl font-bold tracking-tight text-gray-900">
              Dúvidas frequentes
            </h2>
          </Reveal>
          <Reveal className="mt-8">
            <Faq />
          </Reveal>
        </div>
      </section>

      {/* CTA final */}
      <section className="px-6 pb-20 lg:pb-24">
        <Reveal className="mx-auto max-w-4xl">
          <div className="rounded-3xl bg-[#1e2530] px-8 py-12 text-center">
            <h2 className="mx-auto max-w-xl text-2xl font-bold leading-tight tracking-tight text-white lg:text-3xl">
              Pare de estudar no escuro.{" "}
              <span className="text-violet-400">
                Saiba por que você erra — e pare de errar.
              </span>
            </h2>
            <Link
              href="/cadastro"
              className="mt-7 inline-flex items-center justify-center rounded-xl bg-white px-7 py-3.5 text-base font-semibold text-gray-900 transition hover:bg-violet-100"
            >
              Começar agora — R$ 39,90/mês
            </Link>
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
