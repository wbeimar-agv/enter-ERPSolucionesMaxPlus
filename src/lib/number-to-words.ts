/**
 * Conversión de números a letras en español, orientada a valores monetarios
 * en pesos colombianos (COP). No usa librerías externas.
 *
 * Ejemplo: numberToSpanishWords(1750905) -> "UN MILLÓN SETECIENTOS CINCUENTA
 * MIL NOVECIENTOS CINCO"
 */

const UNITS = [
  "", "UNO", "DOS", "TRES", "CUATRO", "CINCO", "SEIS", "SIETE", "OCHO", "NUEVE",
  "DIEZ", "ONCE", "DOCE", "TRECE", "CATORCE", "QUINCE", "DIECISÉIS", "DIECISIETE",
  "DIECIOCHO", "DIECINUEVE", "VEINTE",
];

const TENS = [
  "", "", "VEINTE", "TREINTA", "CUARENTA", "CINCUENTA", "SESENTA", "SETENTA", "OCHENTA", "NOVENTA",
];

const HUNDREDS = [
  "", "CIENTO", "DOSCIENTOS", "TRESCIENTOS", "CUATROCIENTOS", "QUINIENTOS",
  "SEISCIENTOS", "SETECIENTOS", "OCHOCIENTOS", "NOVECIENTOS",
];

function threeDigitsToWords(n: number): string {
  if (n === 0) return "";
  if (n === 100) return "CIEN";

  const c = Math.floor(n / 100);
  const rest = n % 100;
  const parts: string[] = [];

  if (c > 0) parts.push(HUNDREDS[c]);

  if (rest > 0) {
    if (rest <= 20) {
      parts.push(UNITS[rest]);
    } else {
      const t = Math.floor(rest / 10);
      const u = rest % 10;
      if (t === 2) {
        parts.push(u > 0 ? `VEINTI${UNITS[u]}` : "VEINTE");
      } else {
        parts.push(u > 0 ? `${TENS[t]} Y ${UNITS[u]}` : TENS[t]);
      }
    }
  }

  return parts.join(" ");
}

/**
 * Convierte un número entero no negativo a su representación en letras,
 * en español, en mayúsculas.
 */
export function numberToSpanishWords(value: number): string {
  const n = Math.floor(Math.abs(value));
  if (n === 0) return "CERO";

  const millones = Math.floor(n / 1_000_000);
  const miles = Math.floor((n % 1_000_000) / 1000);
  const cientos = n % 1000;

  const parts: string[] = [];

  if (millones > 0) {
    parts.push(millones === 1 ? "UN MILLÓN" : `${threeDigitsToWords(millones)} MILLONES`);
  }

  if (miles > 0) {
    parts.push(miles === 1 ? "MIL" : `${threeDigitsToWords(miles)} MIL`);
  }

  if (cientos > 0) {
    parts.push(threeDigitsToWords(cientos));
  }

  return parts.join(" ").replace(/\s+/g, " ").trim();
}

/**
 * Convierte un valor monetario (pesos colombianos) a su representación en
 * letras, con la leyenda "PESOS M/CTE" al final, en mayúsculas.
 * Ejemplo: amountToWordsCOP(1750905) -> "UN MILLÓN SETECIENTOS CINCUENTA MIL
 * NOVECIENTOS CINCO PESOS M/CTE"
 */
export function amountToWordsCOP(value: number): string {
  const n = Math.round(Math.abs(value));
  if (n === 0) return "CERO PESOS M/CTE";
  const words = numberToSpanishWords(n);
  return `${words} PESOS M/CTE`;
}
