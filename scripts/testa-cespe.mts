import { parseProva } from "../src/lib/prova.ts";

// PF CESPE/CEBRASPE: itens numerados Certo/Errado + gabarito em bloco com C/E.
const prova = `PROVA OBJETIVA
De acordo com o comando a que cada um dos itens a seguir se refira, marque, na folha de respostas, para cada item: o campo
designado com o código C, caso julgue o item CERTO; ou o campo designado com o código E, caso julgue o item ERRADO.
Texto de referência...
Julgue os itens a seguir, a respeito do texto.
1 O item um está correto.
2 O item dois está incorreto.
Com relação ao tema, julgue os itens seguintes.
3 O item três afirma algo verdadeiro.

GABARITO
1 C
2 E
3 C`;

const r = parseProva(prova);
console.log("lidas:", r.length);
for (const q of r) console.log(`Q${q.numero} fmt=${q.formato} gab=${q.gabarito} alts=${JSON.stringify(q.alternativas)} enunciado="${q.enunciado.slice(0, 70)}"`);

const ok =
  r.length === 3 &&
  r.every((q) => q.formato === "certo_errado") &&
  r[0].gabarito === "A" &&
  r[1].gabarito === "B" &&
  r[2].gabarito === "A" &&
  r[0].alternativas.A === "Certo" &&
  r[0].alternativas.B === "Errado" &&
  r[2].enunciado.includes("Com relação ao tema");
console.log(ok ? "TUDO OK" : "FALHOU");
if (!ok) process.exit(1);
