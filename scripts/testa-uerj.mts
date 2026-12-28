import { parseProva } from "../src/lib/prova.ts";

/**
 * Regressão do formato UERJ/CBMERJ (PCI Concursos "cadete_bm_1_cfo.pdf"):
 * QUESTÃO e número em linhas separadas, cabeçalho colado na seção,
 * régua de números de linha do texto-base e 1ª questão de cada seção
 * sem número impresso. Antes deste caso, só 1 questão era reconhecida.
 */
const prova = `CONCURSO PÚBLICO ABMDPII CBMERJ / 2025
LÍNGUA PORTUGUESA
TEXTO 1
Passagem longa do texto-base que não deve virar enunciado de questão.
5
10
15
CONCURSO PÚBLICO ABMDPII CBMERJ / 20254LÍNGUA PORTUGUESA
No telefone, a voz da filha constitui a seguinte figura de linguagem:
(A) eufemismo
(B) metonímia
(C) hipérbole
(D) paradoxo
QUESTÃO
02
Rudinei relatou o episódio das inundações. A classificação da oração está em:
(A) coordenada aditiva
(B) coordenada conclusiva
(C) subordinada consecutiva
(D) subordinada explicativa
QUESTÃO
03
Um trecho que comprova a afirmativa é:
(A) trecho um
(B) trecho dois
(C) trecho três
(D) trecho quatro
MATEMÁTICA13CONCURSO PÚBLICO ABMDPII CBMERJ / 2025
Na tabela a seguir, estão os salários dos funcionários. A média é:
(A) 1.500
(B) 2.750
(C) 3.500
(D) 4.200
QUESTÃO
22
Uma fábrica produz uniformes por mês. O número de horas diárias é:
(A) 10
(B) 12
(C) 8
(D) 6`;

const questoes = parseProva(prova);
console.log("lidas:", questoes.length, "de 5 esperadas");
let falhas = 0;
console.log("Q1 enunciado:", JSON.stringify(questoes[0]?.enunciado));
const confere = (cond: boolean, rotulo: string) => {
  if (!cond) {
    falhas++;
    console.log("FALHOU:", rotulo);
  }
};
confere(questoes.length === 5, "total de questões");
confere(
  questoes.every((q) => q.alternativas.A && q.alternativas.B && q.alternativas.C && q.alternativas.D),
  "todas com A-D"
);
confere(questoes[0]?.materia === "Língua Portuguesa", "Q1 implícita em Língua Portuguesa");
confere(
  (questoes[0]?.enunciado ?? "").startsWith("No telefone"),
  "enunciado da Q1 implícita sem a passagem inteira"
);
confere(questoes[1]?.numero === "02", "QUESTÃO em linha separada (02)");
confere(questoes[3]?.materia === "Matemática", "seção colada MATEMÁTICA13CONCURSO");
confere(
  (questoes[4]?.enunciado ?? "").startsWith("Uma fábrica"),
  "questão numerada após seção colada limpa"
);
console.log(falhas === 0 ? "TUDO OK" : `FALHAS: ${falhas}`);
if (falhas > 0) process.exit(1);
