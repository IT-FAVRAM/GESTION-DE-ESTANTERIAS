/** Extrae mensaje legible de errores de Firebase callable (HttpsError). */
export function parseCallableError(error: unknown): string {
  const e = error as { code?: string; message?: string };
  // Cortes de red: frase fija en español en vez del texto técnico del navegador o de Firebase.
  const networkCode = String(e?.code || '').replace(/^functions\//, '').toLowerCase();
  if (['unavailable', 'deadline-exceeded'].includes(networkCode) || /failed to fetch|network|timeout/i.test(String(e?.message || ''))) {
    return 'Sin conexión con el servidor. Inténtalo de nuevo en unos segundos.';
  }
  const raw = e?.message || 'Error desconocido';
  // Formato típico: "FirebaseError: not-found: Articulo no encontrado."
  const withoutPrefix = raw.replace(/^FirebaseError:\s*/i, '').trim();
  const colonIdx = withoutPrefix.indexOf(':');
  if (colonIdx > 0 && colonIdx < 40) {
    const code = withoutPrefix.slice(0, colonIdx).trim();
    const detail = withoutPrefix.slice(colonIdx + 1).trim();
    if (detail) return detail;
    if (code) return code;
  }
  return withoutPrefix || 'Error desconocido';
}

/**
 * Error con el mensaje legible y el código original de Firebase (sin el prefijo "functions/")
 * en `code`. La cola sin conexión lo usa para distinguir un corte de red de un error de negocio.
 */
export function toCallableError(error: unknown): Error & { code?: string } {
  const wrapped: Error & { code?: string } = new Error(parseCallableError(error));
  const rawCode = (error as { code?: unknown })?.code;
  if (typeof rawCode === 'string' && rawCode) wrapped.code = rawCode.replace(/^functions\//, '').toLowerCase();
  return wrapped;
}


