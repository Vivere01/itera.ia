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
        <iframe
          className="absolute inset-0 h-full w-full"
          src="https://www.youtube.com/embed/du73imhRt7s"
          title="Apresentação do Itera.IA"
          loading="lazy"
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          referrerPolicy="strict-origin-when-cross-origin"
          allowFullScreen
        />
      </div>
    </div>
  );
}

// ── Depoimentos (marquee para a direita) ────────────────────────────
// ATENÇÃO: textos EXEMPLO (placeholder). Substituir por depoimentos
// reais (nome, cargo/concurso e citação autorizados) antes de divulgar.

const DEPOIMENTOS = [
  {
    nome: "Mariana S.",
    cargo: "Aprovada — TRT 2ª Região",
    texto:
      "Eu relia o mesmo resumo há meses. A autópsia mostrou que meu problema era interpretação, não conteúdo — e o plano de fixação mudou meu jogo.",
  },
  {
    nome: "Rafael T.",
    cargo: "Aprovado — INSS",
    texto:
      "O simulado tem a cara da banca, mas o diferencial é o depois: cada erro explicado com macete e exercício em nível crescente.",
  },
  {
    nome: "Camila R.",
    cargo: "Aprovada — Banco do Brasil",
    texto:
      "Saí do “estudar mais” para o “estudar certo”. Saber que eu errava por falta de tempo, não por conteúdo, destravou tudo.",
  },
  {
    nome: "Diego M.",
    cargo: "Aprovado — Polícia Federal",
    texto:
      "Importei provas antigas e, em minutos, tinha um banco inteiro classificado por matéria. A revisão dos erros virou meu material principal.",
  },
  {
    nome: "Juliana P.",
    cargo: "Aprovada — TRT 15ª Região",
    texto:
      "A resolução comentada é outro patamar: conceito, pegadinha da banca e fixação. Parei de trocar de cursinho em cursinho.",
  },
  {
    nome: "Fernando A.",
    cargo: "Aprovado — Petrobras",
    texto:
      "Em poucos minutos por dia, com simulado + autópsia, fechei lacunas que eu arrastava havia dois anos.",
  },
] as const;

function iniciais(nome: string): string {
  return nome
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

export function DepoimentosMarquee() {
  const itens = [...DEPOIMENTOS, ...DEPOIMENTOS];
  return (
    <div className="group relative overflow-hidden">
      {/* Bordas suaves */}
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 left-0 z-10 w-14 bg-gradient-to-r from-[#f4f5f7] to-transparent"
      />
      <div
        aria-hidden
        className="pointer-events-none absolute inset-y-0 right-0 z-10 w-14 bg-gradient-to-l from-[#f4f5f7] to-transparent"
      />
      <div className="flex w-max animate-marquee-direita gap-4 pr-4 group-hover:[animation-play-state:paused]">
        {itens.map((d, i) => (
          <figure
            key={`${d.nome}-${i}`}
            className="flex w-[300px] shrink-0 flex-col rounded-2xl border border-gray-200 bg-white p-5 shadow-sm lg:w-[340px]"
          >
            <span className="text-sm tracking-widest text-violet-600" aria-label="5 estrelas">
              ★★★★★
            </span>
            <blockquote className="mt-3 flex-1 text-sm leading-relaxed text-gray-700">
              “{d.texto}”
            </blockquote>
            <figcaption className="mt-4 flex items-center gap-3 border-t border-gray-100 pt-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-violet-100 text-xs font-bold text-violet-700">
                {iniciais(d.nome)}
              </span>
              <span>
                <span className="block text-sm font-semibold text-gray-900">
                  {d.nome}
                </span>
                <span className="block text-xs text-gray-500">{d.cargo}</span>
              </span>
            </figcaption>
          </figure>
        ))}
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
