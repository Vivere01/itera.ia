import { parseProva } from "../src/lib/prova.ts";
import { validarItemIa } from "../src/lib/importar-ia.ts";

/**
 * Regressões de formatos alternativos de importação:
 * - "Alternativa A: texto" (sites de questões)
 * - alternativas minúsculas "a) texto"
 * - enunciado ANTES do número da questão (extração fora de ordem):
 *   o parser principal perde o enunciado; a segmentação por alternativas
 *   (estratégia reserva) recupera.
 */
let falhas = 0;
const confere = (cond: boolean, rotulo: string) => {
  console.log(cond ? "OK  " : "FALHOU:", rotulo);
  if (!cond) falhas++;
};

// 1) Alternativa por extenso
const extenso = parseProva(`QUESTÃO 1
Qual é a capital da França?
Alternativa A: Paris
Alternativa B: Londres
Alternativa C: Roma
Alternativa D: Madri
Gabarito: A`);
confere(extenso.length === 1, "Alternativa A: importada");
confere(extenso[0]?.alternativas.A === "Paris", "Alternativa A: texto certo");
confere(extenso[0]?.gabarito === "A", "Alternativa A: gabarito");

// 2) Minúsculas
const minusculas = parseProva(`QUESTÃO 1
Qual é a capital da Espanha?
a) Paris
b) Londres
c) Roma
d) Madri
Gabarito: D`);
confere(minusculas.length === 1, "a) minúsculo importado");
confere(minusculas[0]?.alternativas.D === "Madri", "a) minúsculo texto certo");

// 3) Enunciado antes do número (ordem de extração invertida)
const invertido = parseProva(`Enunciado da primeira questão sobre crase e sintaxe?
07
(A) opção um
(B) opção dois
(C) opção três
(D) opção quatro
Enunciado da segunda questão sobre concordância verbal?
08
(A) opção cinco
(B) opção seis
(C) opção sete
(D) opção oito`);
confere(invertido.length === 2, "enunciado-antes-do-número recuperado (reserva)");
confere(
  (invertido[0]?.enunciado ?? "").includes("primeira questão sobre crase"),
  "reserva mantém o enunciado que veio antes do número"
);
confere(invertido[0]?.alternativas.C === "opção três", "reserva alternativas certas");

// 4) Validação do item vindo da IA (estratégia reserva): alternativas como
// lista e gabarito numérico são normalizados; item sem A/B é descartado.
const viaIa = validarItemIa(
  {
    numero: "1",
    enunciado: "Qual é a função da vírgula na frase destacada do texto?",
    alternativas: ["Separa termos coordenados", "Indica pausa", "Substitui o ponto", "Marca o sujeito"],
    gabarito: "1",
    formato: "multipla",
  } as never,
  0
);
confere(viaIa?.alternativas.A === "Separa termos coordenados", "IA: lista de alternativas vira A–D");
confere(viaIa?.gabarito === "A", "IA: gabarito numérico 1 vira A");
confere(
  validarItemIa({ enunciado: "curto", alternativas: { A: "x" } } as never, 0) === null,
  "IA: item inválido descartado"
);

console.log(falhas === 0 ? "TUDO OK" : `FALHAS: ${falhas}`);
if (falhas > 0) process.exit(1);
