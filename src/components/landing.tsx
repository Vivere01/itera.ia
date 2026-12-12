"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { AUTOPSIA_INFO, CATEGORIAS_AUTOPSIA } from "@/lib/autopsia";

/**
 * Interatividade da landing page: demo de simulado jogável, abas de
 * "como funciona", contadores animados e FAQ. Sem chamadas de IA —
 * tudo acontece no navegador, nada é cobrado ou persistido.
 */

// ── Reveal on scroll ────────────────────────────────────────────────

export function Reveal({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          el.classList.add("is-visible");
          io.disconnect();
        }
      },
      { threshold: 0.12 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return (
    <div ref={ref} className={`reveal ${className}`}>
      {children}
    </div>
  );
}

// ── Demo de simulado (jogável, sem cadastro) ────────────────────────

type DemoQuestao = {
  materia: string;
  enunciado: string;
  alternativas: string[];
  correta: number;
  explicacao: string;
  causaRotulo: string;
  causaTexto: string;
};

const DEMO: DemoQuestao[] = [
  {
    materia: "Interpretação de Textos",
    enunciado:
      "Considere o texto: “Todos os aprovados foram convocados. Nenhum dos convocados foi dispensado.”\nAssinale a alternativa FALSA (incorreta) segundo o texto:",
    alternativas: [
      "Todos os aprovados foram convocados.",
      "Nenhum dos convocados foi dispensado.",
      "Algum aprovado foi dispensado.",
      "Quem foi dispensado não é aprovado.",
      "Os convocados incluem todos os aprovados.",
    ],
    correta: 2,
    explicacao:
      "Se todo aprovado foi convocado e nenhum convocado foi dispensado, é falsa a afirmação de que algum aprovado foi dispensado. A questão pede a alternativa FALSA — não a verdadeira.",
    causaRotulo: "Falta de interpretação do enunciado",
    causaTexto:
      "Você provavelmente marcou uma afirmação verdadeira: o comando pedia a FALSA. Pegadinha clássica de banca para quem lê rápido.",
  },
  {
    materia: "Raciocínio Lógico",
    enunciado:
      "Se um candidato estuda, então ele passa.\nQual alternativa é logicamente equivalente a essa afirmação?",
    alternativas: [
      "Se um candidato passa, então ele estudou.",
      "Se um candidato não passa, então ele não estudou.",
      "Um candidato estuda e passa.",
      "Um candidato não estuda ou não passa.",
      "Se um candidato não estuda, então ele não passa.",
    ],
    correta: 1,
    explicacao:
      "Implicação P→Q equivale à contrapositiva ¬Q→¬P: “se não passa, então não estudou”. As demais trocam ordem ou negam errado.",
    causaRotulo: "Falta de compreensão do conhecimento",
    causaTexto:
      "A alternativa escolhida troca a ordem (recíproca/inversa), sinal de que a equivalência de implicações ainda não foi dominada. É conteúdo — se aprende treinando a regra.",
  },
  {
    materia: "Matemática",
    enunciado:
      "Um carro percorre 120 km em 2 horas na primeira etapa e 240 km em 3 horas na segunda.\nQual é a velocidade média total da viagem?",
    alternativas: ["70 km/h", "72 km/h", "74 km/h", "68 km/h", "76 km/h"],
    correta: 1,
    explicacao:
      "Velocidade média = distância total ÷ tempo total: (120+240) ÷ (2+3) = 360 ÷ 5 = 72 km/h. A média simples das velocidades (70) é a pegadinha.",
    causaRotulo: "Falta de atenção",
    causaTexto:
      "Você tirou a média das médias — o deslize típico de quem resolve rápido demais. Um protocolo de conferência de 3 checagens evita esse erro.",
  },
];

export function DemoSimulado() {
  const [indice, setIndice] = useState(0);
  const [escolhida, setEscolhida] = useState<number | null>(null);
  const [resultados, setResultados] = useState<boolean[]>([]);
  const [terminou, setTerminou] = useState(false);
  const [segundos, setSegundos] = useState(300);

  useEffect(() => {
    if (terminou) return;
    const t = setInterval(
      () => setSegundos((s) => (s > 0 ? s - 1 : 0)),
      1000
    );
    return () => clearInterval(t);
  }, [terminou]);

  const q = DEMO[indice];
  const mm = String(Math.floor(segundos / 60)).padStart(2, "0");
  const ss = String(segundos % 60).padStart(2, "0");
  const acertos = resultados.filter(Boolean).length;

  function responder(i: number) {
    if (escolhida !== null) return;
    setEscolhida(i);
    setResultados((r) => {
      const copia = [...r];
      copia[indice] = i === q.correta;
      return copia;
    });
  }

  function proxima() {
    if (indice < DEMO.length - 1) {
      setIndice(indice + 1);
      setEscolhida(null);
    } else {
      setTerminou(true);
    }
  }

  function reiniciar() {
    setIndice(0);
    setEscolhida(null);
    setResultados([]);
    setTerminou(false);
    setSegundos(300);
  }

  const progresso = Math.round(
    (((indice + (escolhida !== null ? 1 : 0)) / DEMO.length) * 100)
  );

  return (
    <div className="card p-5 text-left shadow-[0_12px_40px_rgba(30,37,48,0.10)] lg:p-6">
      {/* Cabeçalho da demo */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="chip border-violet-200 bg-violet-50 font-medium text-violet-700">
          Simulado demo — sem cadastro
        </span>
        <span
          className={`rounded-md border px-2 py-1 font-mono text-xs font-bold ${
            segundos <= 60
              ? "border-red-300 bg-red-50 text-red-600"
              : "border-violet-200 bg-violet-50 text-violet-700"
          }`}
          aria-label="Tempo restante da demo"
        >
          {mm}:{ss}
        </span>
      </div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-gray-100">
        <div
          className="h-full rounded-full bg-violet-500 transition-all duration-500"
          style={{ width: `${progresso}%` }}
        />
      </div>

      {terminou ? (
        <div className="mt-6 text-center animate-fade-up">
          <p className="text-5xl font-bold text-gray-900">
            {acertos}
            <span className="text-gray-400">/{DEMO.length}</span>
          </p>
          <p className="mt-1 text-sm font-medium text-gray-700">
            {acertos === DEMO.length
              ? "Perfeito! Imagine isso com o seu edital inteiro."
              : acertos === 0
                ? "Viu? É exatamente para isso que existe a Autópsia do Erro."
                : "Bom começo — imagina diagnosticando cada erro assim."}
          </p>
          {resultados.some((r) => !r) && (
            <div className="mt-4 space-y-1.5">
              {DEMO.filter((_, i) => !resultados[i]).map((dq) => (
                <p key={dq.causaRotulo} className="text-xs text-gray-600">
                  <span className="chip border-violet-200 bg-violet-50 font-medium text-violet-700">
                    Autópsia: {dq.causaRotulo}
                  </span>
                </p>
              ))}
            </div>
          )}
          <p className="mt-4 text-sm leading-relaxed text-gray-600">
            No app, cada erro vira uma resolução comentada com macetes e
            exercícios de fixação subindo de nível — focados na causa.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-3">
            <Link href="/cadastro" className="btn-primary px-5 py-3">
              Quero treinar com meu edital
            </Link>
            <button onClick={reiniciar} className="btn-ghost px-5 py-3">
              Refazer demo
            </button>
          </div>
        </div>
      ) : (
        <div key={indice} className="animate-fade-up">
          <div className="mt-4 flex items-center justify-between">
            <span className="chip">{q.materia}</span>
            <span className="text-xs text-gray-500">
              Questão {indice + 1} de {DEMO.length}
            </span>
          </div>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-900">
            {q.enunciado}
          </p>

          <div className="mt-4 space-y-2">
            {q.alternativas.map((texto, i) => {
              const letra = "ABCDE"[i];
              const ehCorreta = i === q.correta;
              const ehEscolhida = i === escolhida;
              let cls =
                "border-gray-200 bg-white text-gray-800 hover:border-violet-400 hover:bg-violet-50";
              let bolha = "bg-gray-100 text-gray-600";
              if (escolhida !== null) {
                if (ehCorreta) {
                  cls = "border-emerald-400 bg-emerald-50 text-gray-900";
                  bolha = "bg-emerald-500 text-white";
                } else if (ehEscolhida) {
                  cls = "border-red-300 bg-red-50 text-gray-900";
                  bolha = "bg-red-500 text-white";
                } else {
                  cls = "border-gray-200 bg-white text-gray-500 opacity-70";
                }
              }
              return (
                <button
                  key={letra}
                  onClick={() => responder(i)}
                  disabled={escolhida !== null}
                  className={`flex w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left text-sm transition ${cls}`}
                >
                  <span
                    className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold ${bolha}`}
                  >
                    {letra}
                  </span>
                  <span className="flex-1">{texto}</span>
                  {escolhida !== null && ehCorreta && (
                    <span className="font-bold text-emerald-600">✓</span>
                  )}
                  {escolhida !== null && ehEscolhida && !ehCorreta && (
                    <span className="font-bold text-red-500">✗</span>
                  )}
                </button>
              );
            })}
          </div>

          {escolhida !== null &&
            (escolhida === q.correta ? (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-4 animate-fade-up">
                <p className="text-sm font-bold text-emerald-700">
                  ✓ Você acertou!
                </p>
                <p className="mt-1 text-sm leading-relaxed text-gray-700">
                  {q.explicacao}
                </p>
              </div>
            ) : (
              <div className="mt-4 rounded-xl border border-violet-200 bg-violet-50 p-4 animate-fade-up">
                <p className="text-sm font-bold text-violet-800">
                  Não foi dessa vez — olha a autópsia:
                </p>
                <p className="mt-1.5">
                  <span className="chip border-violet-300 bg-white font-medium text-violet-700">
                    {q.causaRotulo}
                  </span>
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-700">
                  {q.causaTexto}
                </p>
                <p className="mt-2 text-sm leading-relaxed text-gray-700">
                  <strong className="text-gray-900">Resolução:</strong>{" "}
                  {q.explicacao}
                </p>
              </div>
            ))}

          {escolhida !== null && (
            <button
              onClick={proxima}
              className="btn-primary mt-4 w-full py-3 animate-fade-up"
            >
              {indice < DEMO.length - 1 ? "Próxima questão →" : "Ver resultado"}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ── Abas "como funciona" (com avanço automático) ────────────────────

const ABAS = [
  {
    rotulo: "1 · Importe",
    titulo: "Suba seu edital e provas antigas",
    texto:
      "Envie o PDF ou TXT da prova: o ITERA.IA extrai as questões, separa as alternativas e classifica tudo por matéria automaticamente.",
  },
  {
    rotulo: "2 · Simule",
    titulo: "Treine no estilo da sua banca",
    texto:
      "Simulados com cabeçalho de prova e cronômetro, montados do seu banco e complementados com questões novas no mesmo estilo.",
  },
  {
    rotulo: "3 · Domine",
    titulo: "Descubra por que você errou",
    texto:
      "A correção é automática — e cada erro ganha uma autópsia com a causa provável, resolução comentada e exercícios para fixar de verdade.",
  },
] as const;

function PainelImporte() {
  return (
    <div className="space-y-4">
      <div className="rounded-xl border-2 border-dashed border-violet-300 bg-violet-50 px-4 py-6 text-center">
        <p className="text-sm font-medium text-gray-700">
          Arraste o PDF da prova aqui
        </p>
        <p className="mt-1 text-xs text-gray-500">.pdf ou .txt — até 8 MB</p>
      </div>
      <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white px-4 py-3">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-[10px] font-bold text-violet-700">
          PDF
        </span>
        <span className="text-sm font-medium text-gray-800">
          prova-2026.pdf
        </span>
        <span className="chip ml-auto border-emerald-200 bg-emerald-50 font-medium text-emerald-700">
          ✓ dezenas de questões reconhecidas
        </span>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {["Língua Portuguesa", "Matemática", "Raciocínio Lógico"].map((m) => (
          <span key={m} className="chip">
            {m}
          </span>
        ))}
        <span className="chip border-violet-200 bg-violet-50 text-violet-700">
          + classificação automática por matéria
        </span>
      </div>
    </div>
  );
}

function PainelSimule() {
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <span className="chip">Raciocínio Lógico</span>
        <span className="rounded-md border border-violet-200 bg-violet-50 px-2 py-1 font-mono text-xs font-bold text-violet-700">
          04:32
        </span>
      </div>
      <p className="text-sm leading-relaxed text-gray-900">
        Se um candidato estuda, então ele passa. Qual alternativa é
        logicamente equivalente?
      </p>
      {[
        { letra: "A", texto: "Se passa, então estudou.", marcada: false },
        { letra: "B", texto: "Se não passa, então não estudou.", marcada: true },
        { letra: "C", texto: "Estuda e passa.", marcada: false },
      ].map((a) => (
        <div
          key={a.letra}
          className={`flex items-center gap-3 rounded-xl border px-3.5 py-2.5 text-sm ${
            a.marcada
              ? "border-violet-400 bg-violet-50 text-gray-900"
              : "border-gray-200 bg-white text-gray-700"
          }`}
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold ${
              a.marcada ? "bg-[#1e2530] text-white" : "bg-gray-100 text-gray-600"
            }`}
          >
            {a.letra}
          </span>
          {a.texto}
        </div>
      ))}
      <p className="text-xs text-gray-500">
        Questões geradas no estilo das provas que você importou — sem você
        digitar questão por questão.
      </p>
    </div>
  );
}

function PainelDomine() {
  const contagens: Record<string, number> = {
    atencao: 2,
    conhecimento: 1,
    interpretacao: 1,
    tempo: 0,
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="rounded-xl border border-violet-200 bg-violet-50 p-4">
        <p className="text-xs font-semibold uppercase tracking-wide text-violet-700">
          Autópsia do erro — exemplo
        </p>
        <div className="mt-3 space-y-2">
          {CATEGORIAS_AUTOPSIA.map((cat) => (
            <div key={cat} className="flex items-center justify-between text-sm">
              <span className="text-gray-800">{AUTOPSIA_INFO[cat].rotulo}</span>
              <span className="chip bg-white font-bold text-gray-900">
                {contagens[cat]}
              </span>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-gray-600">
          A IA sugere a causa; você confirma. O estudo passa a atacar a
          razão do erro — não o genérico.
        </p>
      </div>
      <div className="space-y-2.5 text-sm text-gray-700">
        {[
          "Resolução passo a passo de cada questão",
          "Mini-conceito + macetes da banca",
          "Fixação em 3 níveis: direto → aplicação → banca",
          "Direção de estudo ordenada até dominar o tema",
        ].map((t) => (
          <p key={t} className="flex gap-2">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-[11px] font-bold text-emerald-700">
              ✓
            </span>
            {t}
          </p>
        ))}
      </div>
    </div>
  );
}

export function ComoFuncionaAbas() {
  const [ativo, setAtivo] = useState(0);
  const [pausado, setPausado] = useState(false);

  useEffect(() => {
    if (pausado) return;
    const t = setTimeout(
      () => setAtivo((a) => (a + 1) % ABAS.length),
      6000
    );
    return () => clearTimeout(t);
  }, [ativo, pausado]);

  return (
    <div
      onMouseEnter={() => setPausado(true)}
      onMouseLeave={() => setPausado(false)}
    >
      <div className="flex flex-wrap justify-center gap-2">
        {ABAS.map((aba, i) => (
          <button
            key={aba.rotulo}
            onClick={() => setAtivo(i)}
            className={`rounded-full px-4 py-2 text-sm font-semibold transition ${
              ativo === i
                ? "bg-[#1e2530] text-white"
                : "border border-gray-300 bg-white text-gray-700 hover:border-violet-400"
            }`}
          >
            {aba.rotulo}
          </button>
        ))}
      </div>

      <div key={ativo} className="card mt-6 p-6 text-left animate-fade-up">
        <h3 className="text-lg font-semibold text-gray-900">
          {ABAS[ativo].titulo}
        </h3>
        <p className="mt-1 max-w-2xl text-sm leading-relaxed text-gray-600">
          {ABAS[ativo].texto}
        </p>
        <div className="mt-5">
          {ativo === 0 && <PainelImporte />}
          {ativo === 1 && <PainelSimule />}
          {ativo === 2 && <PainelDomine />}
        </div>
      </div>

      <div className="mt-4 flex justify-center gap-2">
        {ABAS.map((_, i) => (
          <button
            key={i}
            aria-label={`Ir para a etapa ${i + 1}`}
            onClick={() => setAtivo(i)}
            className={`h-2 rounded-full transition-all ${
              ativo === i ? "w-8 bg-violet-500" : "w-2 bg-gray-300 hover:bg-gray-400"
            }`}
          />
        ))}
      </div>
    </div>
  );
}

// ── Contadores animados ─────────────────────────────────────────────

const STATS = [
  { valor: 4, sufixo: "", rotulo: "causas de erro diagnosticadas na Autópsia" },
  { valor: 3, sufixo: "", rotulo: "níveis de fixação em cada resolução" },
  { valor: 100, sufixo: "%", rotulo: "de correção automática das respostas" },
] as const;

function Contador({ valor, ativo }: { valor: number; ativo: boolean }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!ativo) return;
    let raf = 0;
    const inicio = performance.now();
    const tick = (t: number) => {
      const p = Math.min(1, (t - inicio) / 1200);
      setN(Math.round(valor * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [ativo, valor]);
  return <>{n}</>;
}

export function Estatisticas() {
  const ref = useRef<HTMLDivElement>(null);
  const [ativo, setAtivo] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          setAtivo(true);
          io.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  return (
    <div ref={ref} className="grid gap-6 sm:grid-cols-3">
      {STATS.map((s) => (
        <div key={s.rotulo} className="text-center">
          <p className="text-4xl font-bold text-gray-900 lg:text-5xl">
            <Contador valor={s.valor} ativo={ativo} />
            <span className="text-violet-600">{s.sufixo}</span>
          </p>
          <p className="mx-auto mt-1 max-w-[220px] text-sm text-gray-600">
            {s.rotulo}
          </p>
        </div>
      ))}
    </div>
  );
}

// ── FAQ ─────────────────────────────────────────────────────────────

const PERGUNTAS = [
  {
    p: "Preciso pagar para usar?",
    r: "Sim. O ITERA.IA não tem plano grátis: a assinatura PRO (R$ 39,90/mês, via Pix, cartão ou boleto) libera tudo desde o primeiro dia — simulados, autópsia do erro, resoluções completas e importação de provas. Sem limite de recursos escondido atrás de planos maiores.",
  },
  {
    p: "Como o simulado fica com a cara da minha banca?",
    r: "Você importa provas antigas em PDF ou texto e cadastra seu concurso alvo. As questões novas são geradas no estilo das que você importou — mesmo formato de enunciado, mesmo nível de pegadinha — e o cabeçalho segue o padrão da banca, com cronômetro configurável.",
  },
  {
    p: "O que é a Autópsia do Erro?",
    r: "Quando você erra (ou deixa em branco), a IA diagnostica a causa natural mais provável — falta de atenção, de compreensão do conhecimento, de interpretação do enunciado ou de tempo para raciocinar — e você confirma ou ajusta. Assim seu estudo ataca a razão do erro, não o tópico genérico.",
  },
  {
    p: "E depois de errar, como eu estudo?",
    r: "Cada questão ganha uma resolução comentada completa: explicação passo a passo, onde sua resposta desviou, mini-conceito, macetes da banca, direção de estudo ordenada e 3 exercícios de fixação subindo de nível — tudo focado na causa classificada na autópsia.",
  },
  {
    p: "Posso importar prova em PDF?",
    r: "Pode. Envie o PDF (ou .txt) da prova antiga: o texto é extraído na hora para você revisar, e a importação reconhece as questões e classifica cada uma por matéria automaticamente.",
  },
  {
    p: "Em quanto tempo o acesso é liberado após o Pix?",
    r: "Assim que o pagamento é confirmado, a plataforma libera o plano PRO automaticamente — no Pix, isso acontece assim que a compensação é registrada. Você recebe a confirmação por e-mail.",
  },
] as const;

export function Faq() {
  const [aberto, setAberto] = useState<number | null>(0);
  return (
    <div className="card divide-y divide-gray-100 px-6 text-left">
      {PERGUNTAS.map((item, i) => {
        const abertoAgora = aberto === i;
        return (
          <div key={item.p}>
            <button
              onClick={() => setAberto(abertoAgora ? null : i)}
              className="flex w-full items-center justify-between gap-4 py-4 text-left"
              aria-expanded={abertoAgora}
            >
              <span className="text-sm font-semibold text-gray-900 lg:text-base">
                {item.p}
              </span>
              <span
                className={`inline-block shrink-0 text-violet-600 transition-transform duration-300 ${
                  abertoAgora ? "rotate-180" : ""
                }`}
              >
                ▾
              </span>
            </button>
            {abertoAgora && (
              <p className="pb-5 text-sm leading-relaxed text-gray-600 animate-fade-up">
                {item.r}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
}
