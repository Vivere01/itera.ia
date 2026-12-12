/**
 * Resolução comentada adaptativa — conteúdo gerado pela IA por questão:
 * explicação passo a passo, mini-conceito, macetes, direção de estudo
 * e exercícios de fixação progressivos, focados na causa do erro
 * (Autópsia do Erro) quando já classificada.
 */
import type { CategoriaAutopsia } from "./autopsia";

export type ExercicioFixacao = {
  nivel: number;
  rotulo: string;
  enunciado: string;
  alternativas: Array<{ letra: string; texto: string }>;
  correta: string;
  explicacao: string;
};

export type ResolucaoConteudo = {
  resumo: string;
  explicacao: string[];
  porQueErrou: string | null;
  conceitoTitulo: string;
  conceito: string;
  conceitoPontos: string[];
  macetes: string[];
  direcaoEstudo: string[];
  exercicios: ExercicioFixacao[];
};

export type ResolucaoSalva = {
  questaoId: string;
  categoria: CategoriaAutopsia | null;
  conteudo: ResolucaoConteudo;
};

function texto(v: unknown, max = 1200): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function lista(v: unknown, maxItens: number, maxLen = 600): string[] {
  // O modelo às vezes devolve um parágrafo único em vez de array.
  if (typeof v === "string") {
    const t = texto(v, maxLen);
    return t ? [t] : [];
  }
  if (!Array.isArray(v)) return [];
  return v
    .map((item) => texto(item, maxLen))
    .filter(Boolean)
    .slice(0, maxItens);
}

function alternativasDe(v: unknown): ExercicioFixacao["alternativas"] {
  const saida: ExercicioFixacao["alternativas"] = [];
  if (Array.isArray(v)) {
    for (const item of v) {
      if (!item || typeof item !== "object") continue;
      const letra = texto((item as { letra?: unknown }).letra, 1).toUpperCase();
      const textoAlt = texto((item as { texto?: unknown }).texto, 600);
      if (/^[A-E]$/.test(letra) && textoAlt) saida.push({ letra, texto: textoAlt });
    }
  } else if (v && typeof v === "object") {
    // Formato mapa { A: "...", B: "..." } também vale.
    for (const [letra, txt] of Object.entries(v as Record<string, unknown>)) {
      const t = texto(txt, 600);
      if (/^[A-E]$/i.test(letra) && t) {
        saida.push({ letra: letra.toUpperCase(), texto: t });
      }
    }
  }
  return saida.sort((a, b) => a.letra.localeCompare(b.letra));
}

/**
 * Normaliza/valida o JSON bruto da IA. Devolve null se faltar o mínimo
 * (resumo + explicação + ao menos 1 exercício válido com gabarito).
 */
export function normalizarResolucao(bruto: unknown): ResolucaoConteudo | null {
  if (!bruto || typeof bruto !== "object") return null;
  const d = bruto as Record<string, unknown>;

  const resumo = texto(d.resumo, 600);
  const explicacao = lista(d.explicacao, 8, 700);
  if (!resumo || explicacao.length === 0) return null;

  const exercicios: ExercicioFixacao[] = [];
  if (Array.isArray(d.exercicios)) {
    d.exercicios.forEach((item, idx) => {
      if (!item || typeof item !== "object") return;
      const e = item as Record<string, unknown>;
      const enunciado = texto(e.enunciado, 1500);
      const alternativas = alternativasDe(e.alternativas);
      const correta = texto(e.correta, 1).toUpperCase();
      if (!enunciado || alternativas.length < 2) return;
      if (!/^[A-E]$/.test(correta)) return;
      if (!alternativas.some((a) => a.letra === correta)) return;
      const nivelBruto = Math.round(Number(e.nivel));
      const nivel =
        Number.isFinite(nivelBruto) && nivelBruto >= 1 && nivelBruto <= 5
          ? nivelBruto
          : idx + 1;
      exercicios.push({
        nivel,
        rotulo: texto(e.rotulo, 80) || `Nível ${nivel}`,
        enunciado,
        alternativas,
        correta,
        explicacao: texto(e.explicacao, 600),
      });
    });
  }
  if (exercicios.length === 0) return null;

  const porQueErrou = texto(d.porQueErrou, 900);

  return {
    resumo,
    explicacao,
    porQueErrou: porQueErrou || null,
    conceitoTitulo: texto(d.conceitoTitulo, 120) || "Conceito-chave",
    conceito: texto(d.conceito, 1600),
    conceitoPontos: lista(d.conceitoPontos, 6, 400),
    macetes: lista(d.macetes, 6, 400),
    direcaoEstudo: lista(d.direcaoEstudo, 8, 500),
    exercicios: exercicios.slice(0, 5),
  };
}
