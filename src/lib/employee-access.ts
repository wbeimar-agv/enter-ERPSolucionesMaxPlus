/**
 * Generación determinista de las credenciales de acceso de un empleado.
 *
 * Correo:  primer nombre + 1ª letra del primer apellido + 1ª letra del segundo
 *          apellido @ <nombre de la empresa>.com   (ej. "Juan Pérez Gómez" → juanpg@empresa.com)
 * Clave:   primer nombre con la inicial en mayúscula y el resto en minúsculas + "@123"
 *          (ej. "Juan Pérez Gómez" → Juan@123)
 *
 * Los acentos y signos se eliminan para evitar problemas de teclado/inicio de sesión.
 * El nombre se interpreta con la convención colombiana: los dos últimos tokens son los
 * apellidos y el primero es el nombre de pila.
 */

function sanitize(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

export interface EmployeeNameParts {
  firstName: string;
  firstSurname: string;
  secondSurname: string;
}

export function splitEmployeeName(fullName: string): EmployeeNameParts {
  const tokens = fullName.trim().split(/\s+/).filter(Boolean);
  const n = tokens.length;
  return {
    firstName: tokens[0] ?? "",
    // 2 tokens (ej. "Ana Restrepo"): el único apellido es el segundo token.
    // 3+ tokens: el penúltimo y último token son los dos apellidos.
    firstSurname: n === 2 ? tokens[1] : n >= 3 ? tokens[n - 2] : "",
    secondSurname: n >= 3 ? tokens[n - 1] : "",
  };
}

export function deriveEmployeeEmail(fullName: string, companyName: string): string {
  const { firstName, firstSurname, secondSurname } = splitEmployeeName(fullName);
  const local =
    sanitize(firstName) +
    (firstSurname ? sanitize(firstSurname)[0] : "") +
    (secondSurname ? sanitize(secondSurname)[0] : "");
  const domain = sanitize(companyName) || "empresa";
  return `${local}@${domain}.com`;
}

export function deriveEmployeePassword(fullName: string): string {
  const { firstName } = splitEmployeeName(fullName);
  const fn = sanitize(firstName);
  if (!fn) return "Usuario@123";
  const cap = fn[0].toUpperCase() + fn.slice(1).toLowerCase();
  return `${cap}@123`;
}
