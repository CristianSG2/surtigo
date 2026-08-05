/**
 * Utilidades para filtrar gasolineras por marca (Rótulo).
 *
 * El campo "Rótulo" del MITECO mezcla la marca con el nombre del franquiciado pegado
 * (p. ej. "BP ISIDORO", "CEPSA-LA DEHESA S.C.A.", "REPSOL URTINSA 365"). Para que
 * seleccionar "BP" capture también a sus franquiciados se compara por **palabra
 * completa**, no por subcadena cruda: el análisis del dataset nacional demostró que la
 * subcadena produce falsos positivos graves en marcas cortas (p. ej. "ENI" dentro de
 * "BENIDORM", "AVIA" dentro de "VALDAVIA", "HAM" dentro de "MUCHAMIEL"). Para las marcas
 * relevantes, palabra-completa y subcadena dan exactamente el mismo resultado.
 */

/** Trocea un rótulo en palabras en minúscula, separando por cualquier no-letra/no-dígito. */
export function tokenizeBrand(value: string): string[] {
  return value
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean)
}

/** ¿Aparece `needle` como secuencia de tokens contigua dentro de `haystack`? */
function containsTokenSequence(haystack: string[], needle: string[]): boolean {
  if (needle.length === 0) return false
  outer: for (let i = 0; i + needle.length <= haystack.length; i++) {
    for (let j = 0; j < needle.length; j++) {
      if (haystack[i + j] !== needle[j]) continue outer
    }
    return true
  }
  return false
}

/**
 * ¿El rótulo contiene la marca como palabra(s) completa(s), en cualquier posición?
 * Insensible a mayúsculas/minúsculas y a espacios/puntuación extra.
 */
export function brandMatches(rotulo: string, brand: string): boolean {
  return containsTokenSequence(tokenizeBrand(rotulo), tokenizeBrand(brand))
}

/** ¿Los tokens de `prefix` son un prefijo estricto (más corto) de `tokens`? */
function isTokenPrefix(prefix: string[], tokens: string[]): boolean {
  if (prefix.length === 0 || prefix.length >= tokens.length) return false
  for (let i = 0; i < prefix.length; i++) {
    if (prefix[i] !== tokens[i]) return false
  }
  return true
}

/**
 * Colapsa una lista de rótulos a sus "marcas base": oculta un rótulo si otro más corto
 * de la lista es su prefijo de palabras (p. ej. "BP" oculta "BP ISIDORO"). Solo se
 * colapsa por prefijo —no por cualquier posición— para no atribuir por error un
 * "... DEL SOL" a una hipotética marca "SOL".
 */
export function collapseToBrandBases(rotulos: string[]): string[] {
  const tokensByRotulo = new Map(rotulos.map((r) => [r, tokenizeBrand(r)]))
  return rotulos.filter((rotulo) => {
    const tokens = tokensByRotulo.get(rotulo)!
    return !rotulos.some(
      (other) => other !== rotulo && isTokenPrefix(tokensByRotulo.get(other)!, tokens),
    )
  })
}
