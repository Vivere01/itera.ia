import { parseProva } from "../src/lib/prova.ts";

/**
 * Regressão do formato ENEM/INEP: alternativas com letra solta (sem
 * pontuação), marca d'água repetida, código do caderno, redação no meio
 * da prova e enunciado começando com a palavra "A" (falso positivo clássico).
 * Antes deste caso, nenhuma questão era reconhecida (0 de 90).
 */
const prova = `ENEM2024ENEM2024ENEM2024ENEM2024ENEM2024
*010175AZ1*
LINGUAGENS, CÓDIGOS E SUAS TECNOLOGIAS
Questões de 01 a 45
QUESTÃO 01
A relação entre as citações de Einstein e de Bob Marley reside na crença de que
é necessário
A dar oportunidade a pessoas necessitadas.
B identificar contextos que podem representar perigo.
C tirar proveito de situações adversas.
D evitar dificuldades intransponíveis.
E contestar circunstâncias harmônicas.
QUESTÃO 02
O texto estabelece uma relação entre natureza e tecnologia para
A alertar sobre a destruição da natureza.
B conscientizar sobre a passagem do tempo.
C apresentar avanços da agricultura.
D orientar sobre o uso sustentável.
E informar sobre o crescimento de árvores.
PROPOSTA DE REDAÇÃO
Escreva um texto dissertativo-argumentativo sobre o tema.
CIÊNCIAS HUMANAS E SUAS TECNOLOGIAS
Questões de 46 a 90
QUESTÃO 46
Uma fábrica pararia se os operários fossem simples peças. O texto apresenta contradição:
A entre o capital e o trabalho humano.
B entre máquinas e operários.
C entre ordens e desobediência.
D entre produção e consumo.
E entre fábrica e cidade.`;

const questoes = parseProva(prova);
console.log("lidas:", questoes.length, "de 3 esperadas");
for (const q of questoes) {
  console.log(
    `Q${q.numero} mat=${q.materia} alts=[${Object.entries(q.alternativas)
      .map(([l, t]) => `${l}:${String(t).slice(0, 22)}`)
      .join(" | ")}] enunciado="${q.enunciado.slice(0, 60)}"`
  );
}
let falhas = 0;
const confere = (cond: boolean, rotulo: string) => {
  if (!cond) {
    falhas++;
    console.log("FALHOU:", rotulo);
  }
};
confere(questoes.length === 3, "total (redação no meio não encerra o parse)");
confere(questoes[0]?.alternativas.A?.startsWith("dar oportunidade"), "alternativa A letra solta");
confere(questoes[0]?.alternativas.E?.startsWith("contestar"), "alternativa E letra solta");
confere(
  (questoes[0]?.enunciado ?? "").startsWith("A relação entre"),
  "enunciado começando com 'A' não vira alternativa falsa"
);
confere(questoes[0]?.materia === "Linguagens e Códigos", "matéria Linguagens");
confere(questoes[2]?.materia === "Ciências Humanas", "matéria após redação (Humanas)");
confere(
  questoes.every((q) => q.alternativas.A && q.alternativas.B && q.alternativas.C && q.alternativas.D && q.alternativas.E),
  "todas com A-E"
);
confere(
  questoes.every((q) => !/ENEM2024ENEM/.test(q.enunciado)),
  "marca d'água fora dos enunciados"
);
console.log(falhas === 0 ? "TUDO OK" : `FALHAS: ${falhas}`);
if (falhas > 0) process.exit(1);
