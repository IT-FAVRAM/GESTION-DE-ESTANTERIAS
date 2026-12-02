using Wms.Compartido;

namespace Wms.Servidor.Datos;

/// <summary>
/// Lo que hay en los huecos y su histórico.
/// Ubicar, Retirar y Mover dejan siempre su línea en el histórico, en la misma operación.
/// </summary>
public interface IInventario
{
    Task<IReadOnlyList<Existencia>> EnHueco(int ubicacionId);
    Task<Existencia?> Existencia(int id);
    Task<IReadOnlyList<Localizacion>> Buscar(string texto);
    Task<IReadOnlyList<Movimiento>> Movimientos(int cuantos);

    Task Ubicar(PeticionUbicar peticion, Autor autor);
    /// <summary>Retira la pieza SOLO si sigue en <paramref name="origenId"/>. false = alguien la había cambiado ya.</summary>
    Task<bool> Retirar(int existenciaId, int origenId, Autor autor);
    /// <summary>Mueve la pieza SOLO si sigue en <paramref name="origenId"/>. false = alguien la había cambiado ya.</summary>
    Task<bool> Mover(int existenciaId, int origenId, int destinoId, Autor autor);
}
