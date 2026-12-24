import { NextRequest, NextResponse } from "next/server";
import { exigirSessao } from "@/lib/auth";
import { gerarJson, iaDisponivel } from "@/lib/ia";
import { analisarEditalHeuristico, type EditalInfo } from "@/lib/edital";

// Análise do edital espera a resposta do modelo (dezenas de segundos).
export const maxDuration = 60;

/**
 * POST /api/ia/edital
 * Body: { texto: string }  →  EditalInfo
 *
 * Tenta a IA; se não houver chave, a chave for inválida, ou o modelo
 * falhar, cai automaticamente para as heurísticas locais (fonte: "heuristica").
 * O app nunca é bloqueado por falta de IA.
 */

type RespostaIA = {
  banca?: string | null;
  tempoProvaMin?: number | null;
  materias?: string[];
  orgao?: string | null;
  cargo?: string | null;
};

const PROMPT = (texto: string) => `Você é um analista de editais de concursos públicos brasileiros.
Leia o edital abaixo e extraia os dados em JSON com exatamente esta forma:
{
  "banca": string | null,        // sigla ou nome da banca examinadora (ex.: "FGV", "FCC")
  "tempoProvaMin": number | null, // duração TOTAL da prova em minutos
  "materias": string[],          // áreas/conhecimentos avaliados (nomes curtos, em CAIXA ALTA)
  "orgao": string | null,        // órgão/entidade promotor
  "cargo": string | null         // cargo(s) principal(is) do concurso
}
Se algum dado não estiver no texto, use null (ou [] para materias).

EDITAL:
"""
${texto.slice(0, 12000)}
"""`;

export async function POST(req: NextRequest) {
  const sessao = await exigirSessao();
  let texto = "";
  try {
    const body = await req.json();
    texto = typeof body?.texto === "string" ? body.texto : "";
  } catch {
    return NextResponse.json({ erro: "JSON inválido" }, { status: 400 });
  }

  if (texto.trim().length < 30) {
    return NextResponse.json(
      { erro: "Cole pelo menos um trecho maior do edital (mín. 30 caracteres)." },
      { status: 400 }
    );
  }

  const heuristica = analisarEditalHeuristico(texto);

  // ── Tenta a IA ────────────────────────────────────────────────
  if (iaDisponivel()) {
    const resultado = await gerarJson<RespostaIA>(PROMPT(texto), {
      system:
        "Você responde somente com JSON válido, sem comentários, sem markdown.",
      timeoutMs: 25_000,
      uso: { endpoint: "edital", userId: sessao.userId },
    });

    if (resultado.ok) {
      const d = resultado.data;
      const info: EditalInfo = {
        banca: d.banca?.trim() || heuristica.banca,
        bancaConfianca: d.banca ? 0.95 : heuristica.bancaConfianca,
        tempoProvaMin:
          typeof d.tempoProvaMin === "number" && d.tempoProvaMin > 0
            ? Math.round(d.tempoProvaMin)
            : heuristica.tempoProvaMin,
        materias:
          Array.isArray(d.materias) && d.materias.length > 0
            ? d.materias.map((m) => String(m).trim()).filter(Boolean)
            : heuristica.materias,
        orgao: d.orgao?.trim() || heuristica.orgao,
        cargo: d.cargo?.trim() || heuristica.cargo,
        fonte: "ia",
      };
      return NextResponse.json(info);
    }
    // IA falhou → loga o motivo e segue para a heurística.
    console.warn("[ia/edital] IA indisponível, usando heurística:", resultado.motivo);
  }

  // ── Fallback heurístico ───────────────────────────────────────
  return NextResponse.json(heuristica);
}

/** GET → status da IA (usado pela UI para mostrar "IA ativa" ou "modo heurístico"). */
export async function GET() {
  return NextResponse.json({ iaAtiva: iaDisponivel() });
}
