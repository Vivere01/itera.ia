/** Normaliza o nome do lead para apresentação (primeiro nome, capitalizado). */
export function titleCaseNome(nome: string): string {
  return nome
    .trim()
    .toLowerCase()
    .replace(/\b\p{L}/gu, (letra) => letra.toUpperCase())
    .slice(0, 80);
}
