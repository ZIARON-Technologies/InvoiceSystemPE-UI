const WEIGHTS = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
const PREFIXES = ['10', '15', '16', '17', '20'];

/**
 * RUC con formato válido: 11 dígitos, prefijo 10, 15, 16, 17 o 20 y dígito verificador correcto.
 * Igual que `Ruc.EsValido` de la API (no consulta si existe en SUNAT).
 */
export function validRuc(ruc: string | null | undefined): boolean {
  if (!ruc || !/^\d{11}$/.test(ruc) || !PREFIXES.includes(ruc.slice(0, 2))) {
    return false;
  }
  const sum = WEIGHTS.reduce((total, weight, i) => total + weight * Number(ruc[i]), 0);
  return (11 - (sum % 11)) % 10 === Number(ruc[10]);
}
