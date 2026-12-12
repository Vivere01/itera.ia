/**
 * Autópsia do Erro — categorias da causa natural do erro.
 *
 * Quando o usuário erra (ou deixa em branco), o sistema diagnostica a
 * origem provável e classifica COM ele: a IA sugere, o usuário
 * confirma ou escolhe outra. As 4 categorias são fechadas.
 */

export const CATEGORIAS_AUTOPSIA = [
  "atencao",
  "conhecimento",
  "interpretacao",
  "tempo",
] as const;

export type CategoriaAutopsia = (typeof CATEGORIAS_AUTOPSIA)[number];

export const AUTOPSIA_INFO: Record<
  CategoriaAutopsia,
  { rotulo: string; descricao: string }
> = {
  atencao: {
    rotulo: "Falta de atenção",
    descricao: "Você sabia o conteúdo, mas marcou outra — deslize, troca ou leitura rápida demais.",
  },
  conhecimento: {
    rotulo: "Falta de compreensão do conhecimento",
    descricao: "Faltou o conteúdo: o conceito ou a regra necessário ainda não foi dominado.",
  },
  interpretacao: {
    rotulo: "Falta de interpretação do enunciado",
    descricao: "Você sabia o conteúdo, mas respondeu a outra pergunta — comando, 'exceto', condições ignoradas.",
  },
  tempo: {
    rotulo: "Falta de tempo para raciocinar",
    descricao: "Questão longa ou demorada: não houve tempo de concluir o raciocínio com calma.",
  },
};

export function ehCategoriaAutopsia(
  valor: unknown
): valor is CategoriaAutopsia {
  return (
    typeof valor === "string" &&
    (CATEGORIAS_AUTOPSIA as readonly string[]).includes(valor)
  );
}
