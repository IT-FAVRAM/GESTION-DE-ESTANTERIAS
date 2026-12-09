import { describe, expect, it } from 'vitest';
import { parseCallableError, toCallableError } from './callableError';

describe('toCallableError', () => {
  it('conserva el código de Firebase sin el prefijo functions/', () => {
    const err = toCallableError({ code: 'functions/unavailable', message: 'FirebaseError: unavailable: Sin red' });
    expect(err.code).toBe('unavailable');
    expect(err.message).toBe('Sin conexión con el servidor. Inténtalo de nuevo en unos segundos.');
  });

  it('distingue un error de negocio de un corte de red', () => {
    expect(toCallableError({ code: 'functions/not-found', message: 'Articulo no encontrado.' }).code).toBe('not-found');
    expect(toCallableError({ code: 'functions/deadline-exceeded', message: 'deadline' }).code).toBe('deadline-exceeded');
  });

  it('sin código deja code sin definir y mantiene el mensaje', () => {
    const err = toCallableError(new Error('algo raro'));
    expect(err.code).toBeUndefined();
    expect(err.message).toBe(parseCallableError(new Error('algo raro')));
  });
});
