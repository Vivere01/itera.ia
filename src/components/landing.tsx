"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

/**
 * Landing page enxuta: título com efeito de digitação (frase a frase),
 * slot da VSL no topo e FAQ. Sem demo interativa — foco e objetividade;
 * a venda acontece no vídeo.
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

// ── Título digitando, frase por frase ───────────────────────────────

type Segmento = { texto: string; destaque?: boolean };

const FRASES: Segmento[][] = [
  [
    { texto: "Você estuda. Estuda. " },
    { texto: "E reprova por pouco.", destaque: true },
  ],
  [
    { texto: "Não é falta de inteligência. " },
    { texto: "É erro não diagnosticado.", destaque: true },
  ],
  [
    { texto: "Passe no concurso " },
    { texto: "que você escolheu.", destaque: true },
  ],
];

export function TituloDigitando() {
  const [indice, setIndice] = useState(0);
  const [contagem, setContagem] = useState(0);
  const [fase, setFase] = useState<"digitando" | "pausa" | "apagando">(
    "digitando"
  );
  const [reduzido, setReduzido] = useState(false);

  const frase = FRASES[indice];
  const total = frase.reduce((acc, s) => acc + s.texto.length, 0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setReduzido(true);
      setContagem(FRASES[0].reduce((a, s) => a + s.texto.length, 0));
    }
  }, []);

  useEffect(() => {
    if (reduzido) return;
    let t: number | undefined;
    if (fase === "digitando") {
      if (contagem < total) {
        t = window.setTimeout(() => setContagem((c) => c + 1), 55);
      } else {
        t = window.setTimeout(() => setFase("pausa"), 100);
      }
    } else if (fase === "pausa") {
      t = window.setTimeout(() => setFase("apagando"), 2400);
    } else if (contagem > 0) {
      t = window.setTimeout(() => setContagem((c) => c - 1), 22);
    } else {
      t = window.setTimeout(() => {
        setIndice((i) => (i + 1) % FRASES.length);
        setFase("digitando");
      }, 350);
    }
    return () => window.clearTimeout(t);
  }, [contagem, fase, indice, reduzido, total]);

  // Fatia os segmentos conforme quantos caracteres já foram digitados.
  let resto = reduzido ? total : contagem;
  const visiveis = frase
    .map((seg) => {
      const vis = seg.texto.slice(0, Math.max(0, resto));
      resto -= seg.texto.length;
      return { ...seg, vis };
    })
    .filter((s) => s.vis.length > 0);

  return (
    <>
      <span className="sr-only">
        Você estuda, estuda e reprova por pouco. Não é falta de
        inteligência: é erro não diagnosticado. Passe no concurso que você
        escolheu.
      </span>
      <span aria-hidden>
        {visiveis.map((seg, i) => (
          <span
            key={i}
            className={seg.destaque ? "text-violet-600" : undefined}
          >
            {seg.vis}
          </span>
        ))}
        {!reduzido && (
          <span className="ml-1 inline-block h-[0.9em] w-[3px] translate-y-[0.12em] animate-pulse bg-violet-600" />
        )}
      </span>
    </>
  );
}

// ── Slot da VSL (vídeo de apresentação, no topo) ────────────────────

export function VslSlot() {
  return (
    <div className="relative mx-auto mt-12 w-full max-w-3xl lg:mt-16">
      <div className="relative aspect-video overflow-hidden rounded-3xl bg-[#1e2530] shadow-[0_24px_60px_rgba(30,37,48,0.25)]">
        <div
          aria-hidden
          className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-violet-500/25 blur-3xl"
        />
        <div
          aria-hidden
          className="absolute -bottom-20 -left-10 h-56 w-56 rounded-full bg-violet-500/15 blur-3xl"
        />
        <div className="relative flex h-full flex-col items-center justify-center px-6 text-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full border border-white/25 bg-white/10 lg:h-20 lg:w-20">
            <svg
              width="26"
              height="26"
              viewBox="0 0 24 24"
              fill="white"
              aria-hidden
            >
              <path d="M8 5.5v13l11-6.5z" />
            </svg>
          </span>
          <p className="mt-5 text-lg font-bold text-white lg:text-xl">
            Veja o ITERA.IA funcionando
          </p>
          <p className="mt-1 text-sm text-gray-300">
            Do simulado à autópsia do erro — em poucos minutos.
          </p>
        </div>
      </div>
    </div>
  );
}

// ── FAQ (objetivo) ──────────────────────────────────────────────────

const PERGUNTAS = [
  {
    p: "Preciso pagar para usar?",
    r: "Sim. O ITERA.IA não tem plano grátis: a assinatura PRO (R$ 39,90/mês, via Pix, cartão ou boleto) libera tudo desde o primeiro dia. O acesso é liberado automaticamente assim que o pagamento é confirmado.",
  },
  {
    p: "Como o simulado fica com a cara da minha banca?",
    r: "Você importa provas antigas em PDF ou texto e cadastra seu concurso alvo. As questões novas são geradas no estilo das que você importou — mesmo formato de enunciado e mesmo nível de pegadinha — com cabeçalho de prova e cronômetro.",
  },
  {
    p: "O que é a Autópsia do Erro?",
    r: "Quando você erra (ou deixa em branco), a IA diagnostica a causa natural mais provável — falta de atenção, de compreensão do conhecimento, de interpretação do enunciado ou de tempo para raciocinar — e você confirma. Depois, cada erro vira uma resolução comentada com macetes e exercícios de fixação em 3 níveis, focados nessa causa.",
  },
  {
    p: "Posso importar prova em PDF?",
    r: "Pode. Envie o PDF (ou .txt) da prova antiga: o texto é extraído na hora para você revisar, e a importação reconhece as questões e classifica cada uma por matéria automaticamente.",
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
