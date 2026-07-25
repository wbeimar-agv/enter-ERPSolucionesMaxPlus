/**
 * Normalizes an arbitrary string into a safe, lowercase Storage path segment.
 * Strips accents and replaces any run of non alphanumeric characters with a
 * single hyphen. Used to build deterministic file paths like
 * `employees/{sanitize(documentId)}-{timestamp}.jpg`.
 */
export function sanitizeStorageKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");
}
