/**
 * El primer carácter de una ráfaga de pistola no se puede distinguir de una tecla humana y llega al campo
 * enfocado. Al confirmarse el escaneo (Enter), esto dice qué valor tenía que quedar en el campo:
 * el de antes, solo si lo único que ha entrado es ese primer carácter. Si no, null (no se toca nada).
 */
export function valorSinFuga(valorAntes: string, valorAhora: string, primerCaracter: string): string | null {
  return valorAhora === valorAntes + primerCaracter ? valorAntes : null;
}

/** Hay otra ventana modal encima que no es la que escucha la pistola. */
export function hayVentanaEncima(modales: Array<{ permitida: boolean }>): boolean {
  return modales.some((m) => !m.permitida);
}
