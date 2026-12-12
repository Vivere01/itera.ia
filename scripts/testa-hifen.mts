import { parseProva } from "../src/lib/prova.ts";

const t = `36
A Norma estabelece requisitos para garantir a confiabi-
lidade dos resultados e a rastreabi- lidade das medições.
(A) opt
(B) obr
(C) con
(D) sub
(E) só
GABARITO
36 A`;

const q = parseProva(t)[0];
console.log("enunciado:", JSON.stringify(q.enunciado));
console.log("alt E:", JSON.stringify(q.alternativas.E));
console.log(
  q.enunciado.includes("confiabilidade") &&
    q.enunciado.includes("rastreabilidade") &&
    !q.enunciado.includes("confiabi-")
    ? "HIFEN OK"
    : "HIFEN FALHOU"
);
