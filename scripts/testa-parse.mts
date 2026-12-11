import { parseProva, classificarMateria } from "../src/lib/prova.ts";

const prova = `FUNDACAO CARLOS CHAGAS - PROVA ANTIGA
QUESTÃO 1
Assinale a opção em que o uso do acento indicativo de crase está inteiramente correto.
A) Vou à Brasília amanhã
B) Chegaremos à as dez horas
C) Ele foi à à escola
D) Falei à ao diretor
Gabarito: A

QUESTÃO 2
Conforme a Constituição Federal de 1988, são direitos fundamentais:
A) apenas o voto
B) a vida, a liberdade e a igualdade
C) somente a propriedade
D) apenas a religião
Gabarito: B

QUESTÃO 3
O controle difuso de constitucionalidade tem como característica:
A) ser privativo do Supremo Tribunal Federal
B) ocorrer apenas em ação direta
C) poder ser exercido por qualquer juiz ou tribunal
D) existir somente em sede de recurso extraordinarial
Gabarito: C

QUESTÃO 4
No Microsoft Excel, qual função retorna a soma dos valores de um intervalo?
A) MÉDIA
B) CONTAR
C) MAX
D) SOMA
Gabarito: D

QUESTÃO 5
A prática de enviar e-mails falsos para obter dados sensíveis é chamada:
A) phishing
B) backup
C) download
D) firewall
Gabarito: A

QUESTÃO 6
A negação lógica de "todo A é B" é:
A) todo A é B
B) nenhum A é B
C) existe A que não é B
D) todo B é A
Gabarito: C

QUESTÃO 7
Complete a sequência: 2, 6, 12, 20, 30, ...
A) 36
B) 42
C) 44
D) 48
Gabarito: B

QUESTÃO 8
Assinale a frase gramaticalmente correta:
A) Fizeram-se importantes descobertas
B) Foram feito importantes descobertas
C) Houveram importantes descobertas
D) Fizeram-se descobertas na área
Gabarito: D

QUESTÃO 9
São entes federativos da República Federativa do Brasil:
A) Estados, Municípios e Distrito Federal
B) apenas os Estados
C) apenas os Municípios
D) o Governador e os Prefeitos
Gabarito: A

QUESTÃO 10
O atalho Ctrl + C no Windows serve para:
A) colar
B) desfazer
C) recortar
D) copiar
Gabarito: D`;

const questoes = parseProva(prova);
console.log("lidas:", questoes.length, "de 10");
let falhas = 0;
for (const q of questoes) {
  const texto = `${q.enunciado} ${Object.values(q.alternativas).join(" ")}`;
  const materia = classificarMateria(texto);
  const ok = !!q.gabarito && !!q.alternativas.A && !!q.alternativas.B;
  if (!ok) falhas++;
  console.log(
    `Q${q.numero} gab=${q.gabarito} alts=[${Object.entries(q.alternativas).map(([l, t]) => `${l}:${t.slice(0, 25)}`).join(" | ")}] → ${materia}`
  );
}
console.log(falhas === 0 && questoes.length === 10 ? "TUDO OK" : `FALHAS: ${falhas}`);
