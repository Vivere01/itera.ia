import { parseProva, classificarMateria } from "../src/lib/prova.ts";

// Texto colado de um PDF real de banca (estilo TRANS PETRO): número
// solto na linha, alternativas "(A)" e palavras hifenizadas por quebra
// de linha — os três formatos que o parser antigo não reconhecia.
const prova = `D) -1,0 V e 500 Hz
(E) -1,0 V e 1 kHz
36
O instrumento de medição deve ser calibrado conforme a Norma
Metrológica, que estabelece os requisitos para garantir a
confiabi-lidade dos resultados. Sobre a calibração, assinale a
alternativa correta.
(A) A calibração é opcional em laboratórios acreditados
(B) A calibração deve ser realizada apenas uma vez por ano
(C) A calibração compara o instrumento com um padrão de
referência rastreável
(D) A calibração substitui a manutenção preventiva
(E) A calibração só é exigida para instrumentos novos

37
Conforme a lei, o prazo para recurso é de:
(A) 2 dias
(B) 3 dias
(C) 5 dias
(D) 10 dias
(E) 15 dias

GABARITO
36 C
37 B`;

const r = parseProva(prova);
console.log("lidas:", r.length);
for (const q of r) {
  console.log(
    `Q${q.numero} gab=${q.gabarito} enunciado="${q.enunciado.slice(0, 55)}" alts=[${Object.entries(q.alternativas)
      .map(([k, v]) => `${k}:${String(v).slice(0, 18)}`)
      .join(" | ")}] → ${classificarMateria(q.enunciado, Object.values(q.alternativas).join(" "))}`
  );
}
console.log(r.length === 2 && r[0].gabarito === "C" && r[1].gabarito === "B" ? "TUDO OK" : "FALHOU");
