using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class InventarioSql(BaseDatos bd) : IInventario
{
    public Task<IReadOnlyList<Existencia>> EnHueco(int ubicacionId) =>
        bd.Lista<Existencia>(ConsultasInventario.Existencias + "WHERE UbicacionId = @ubicacionId ORDER BY Fecha",
            new { ubicacionId });

    public Task<Existencia?> Existencia(int id) =>
        bd.Uno<Existencia>(ConsultasInventario.Existencias + "WHERE Id = @id", new { id });

    public Task<IReadOnlyList<Localizacion>> Buscar(string texto) =>
        bd.Lista<Localizacion>(ConsultasInventario.Buscar, new { patron = $"%{Literal(texto)}%" });

    public Task<IReadOnlyList<Movimiento>> Movimientos(int cuantos) =>
        bd.Lista<Movimiento>(ConsultasInventario.Movimientos, new { cuantos });

    public Task Ubicar(PeticionUbicar peticion, Autor autor) =>
        bd.Ejecutar(CambiosInventario.Ubicar, new
        {
            peticion.UbicacionId, peticion.Articulo, peticion.Orden, peticion.Cantidad,
            CosteCentimos = EnCentimos(peticion.CosteUnitario),
            autor.Operario, autor.Aproximado, autor.Cuenta,
        });

    // La condición "sigue en el hueco de origen" va dentro de la propia sentencia (misma transacción que
    // el histórico): si alguien lo cambió entre la lectura y la escritura, no se toca nada y devuelve false.
    public async Task<bool> Retirar(int existenciaId, int origenId, Autor autor) =>
        await bd.Ejecutar(CambiosInventario.Retirar, new { existenciaId, origenId, autor.Operario, autor.Aproximado, autor.Cuenta }) > 0;

    public async Task<bool> Mover(int existenciaId, int origenId, int destinoId, Autor autor) =>
        await bd.Ejecutar(CambiosInventario.Mover, new { existenciaId, origenId, destinoId, autor.Operario, autor.Aproximado, autor.Cuenta }) > 0;

    private static long? EnCentimos(decimal? euros) =>
        euros is null ? null : (long)Math.Round(euros.Value * 100m, MidpointRounding.AwayFromZero);

    // Para que \, % y _ escritos por el usuario se busquen tal cual en el LIKE (ESCAPE '\').
    private static string Literal(string texto) =>
        texto.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
}
