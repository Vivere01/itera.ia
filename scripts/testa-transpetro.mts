import { parseProva } from "../src/lib/prova.ts";

// Texto colado do PDF real da TRANS PETRO 2026 (sem gabarito — a chave
// é publicada pela banca depois da prova). Cobre os quatro formatos que
// quebravam a importação:
//   1. instruções numeradas ("11 - As questões...") que viravam questão;
//   2. rodapé/cabeçalho de página ("7TRANSPETRO", "RASCUNHO") colado na
//      última alternativa;
//   3. corrida de números do eixo de gráfico ("18\n16\n14...") abrindo
//      questão fantasma;
//   4. fração quebrada pelo extrator ("81 (B) 2" = 2/81, 2/9, ...).
const prova = `01 - O candidato recebeu do fiscal o seguinte material para conferência.
02 - O candidato deve verificar se este material é o mesmo do cartão.
11 - As questões e os gabaritos das Provas Objetivas serão divulgados depois.

1
2
3
CONHECIMENTOS GERAIS (Fase 2)
LÍNGUA PORTUGUESA

RASCUNHO
5TRANSPETRO
PROFISSIONAL TRANSPETRO DE NÍVEL MÉDIO - JÚNIOR
1
O principal objetivo do texto é
(A) comparar o Brasil com outros países
(B) defender alterações no processo
(C) explicar os problemas da fabricação
(D) ensinar a diferenciar os tipos de jeans
(E) apresentar dados estatísticos

6TRANSPETRO
MATEMÁTICA
2
Um recipiente, inicialmente vazio, encontra-se apoiado em uma
superfície plana e horizontal. A probabilidade é
(A) 2
81 (B) 2
9 (C) 1
4 (D) 2
5 (E) 4
9

7TRANSPETRO
3
As notas de uma prova aplicada em um grupo de 50 alunos variaram
de 0 a 10. O gráfico de colunas correspondente é
(A)
18
16
14
12
10
8
6
4
2
0
Distribuição dos 50 alunos que fizeram uma prova
Número de Alunos
(A) alternativa A da questão três
CONHECIMENTOS ESPECÍFICOS (Fase 1)
4
No triângulo ABC, apresentado na Figura 1, os pontos M e N
dividem o lado AB em três partes congruentes.
(A) 12 (B) 18 (C) 21 (D) 24 (E) 27`;

const r = parseProva(prova);
console.log("lidas:", r.length);
for (const q of r) {
  console.log(
    `Q${q.numero} mat=${q.materia} gab=${q.gabarito} enunciado="${q.enunciado.slice(0, 50)}" alts=[${Object.entries(
      q.alternativas
    )
      .map(([k, v]) => `${k}:${v}`)
      .join(" | ")}]`
  );
}

const [q1, q2, q4] = r;
const frac = q2?.alternativas;
const lixo = JSON.stringify(r).match(/TRANSPETRO|RASCUNHO|CONHECIMENTOS GERAIS/);

const ok =
  r.length === 3 &&
  r.map((q) => q.numero).join(",") === "1,2,4" &&
  q1?.alternativas.E === "apresentar dados estatísticos" &&
  frac?.A === "2/81" &&
  frac?.B === "2/9" &&
  frac?.C === "1/4" &&
  frac?.D === "2/5" &&
  frac?.E === "4/9" &&
  q4?.enunciado.startsWith("No triângulo ABC") &&
  q1?.materia === "Língua Portuguesa" &&
  q2?.materia === "Matemática" &&
  q4?.materia === "Conhecimentos Específicos" &&
  !lixo;
console.log(ok ? "TUDO OK" : `FALHOU${lixo ? ` (lixo: ${lixo[0]})` : ""}`);
