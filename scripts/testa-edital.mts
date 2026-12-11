import { analisarEditalHeuristico } from "../src/lib/edital.ts";

const edital1 = `EDITAL 01/2026
BANCA EXAMINADORA: Fundação Carlos Chagas FCC
Órgão: Tribunal de Contas da União
Cargo: Analista de Controle
PROVA OBJETIVA: 100 questões, tempo máximo de 3 horas (180 minutos).
MATERIAS:
1. Língua Portuguesa
2. Raciocínio Lógico
3. Direito Constitucional
4. Direito Administrativo
5. Administração Pública
6. Contabilidade Geral
7. Auditoria
8. Informática`;

const edital2 = `CONCURSO PUBLICO 2026
BANCA: FGV
DURACAO DA PROVA: 4 horas
LÍNGUA PORTUGUESA ......... 15 questões (15%)
DIREITO CONSTITUCIONAL .... 20 questões (20%)
MATEMATICA ................ 10 questões (10%)`;

const edital3 = `Edital secretaria. Banca VUNESP. Prova com 50 questoes em 2 horas. Conteudo: Língua Portuguesa, Raciocínio Lógico, Informática, Direito Administrativo.`;

for (const [nome, edital] of [["1 - lista numerada", edital1], ["2 - linhas com %", edital2], ["3 - léxico", edital3]] as const) {
  const r = analisarEditalHeuristico(edital);
  console.log(nome, JSON.stringify({ banca: r.banca, tempo: r.tempoProvaMin, materias: r.materias }, null, 1));
}
