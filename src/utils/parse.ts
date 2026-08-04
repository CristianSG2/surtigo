/**
 * La API del MITECO devuelve los números como string con coma decimal
 * (p. ej. "1,699") y "" cuando el producto no se vende en esa estación.
 */
export function parseSpanishNumber(value: string): number | null {
  if (!value || value.trim() === '') return null
  const normalized = value.replace(',', '.')
  const parsed = Number(normalized)
  return Number.isNaN(parsed) ? null : parsed
}
