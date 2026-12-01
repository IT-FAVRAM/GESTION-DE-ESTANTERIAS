using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Sql;

public class InventarioSql(BaseDatos bd) : IInventario
{
    public Task<IReadOnlyList<Existencia>> EnHueco(int ubicacionId) =>
        bd.Lista<Existencia>(ConsultasInventario.Existencias + "WHERE s.UbicacionId = @ubicacionId ORDER BY s.Fecha",
            new { ubicacionId });

    public Task<Existencia?> Existencia(int id) =>
        bd.Uno<Existencia>(ConsultasInventario.Existencias + "WHERE s.Id = @id", new { id });

    public Task<IReadOnlyList<Localizacion>> Buscar(string texto) =>
        bd.Lista<Localizacion>(ConsultasInventario.Buscar, new { patron = $"%{Literal(texto)}%" });

    public Task<IReadOnlyList<Movimiento>> Movimientos(int cuantos) =>
        bd.Lista<Movimiento>(ConsultasInventario.Movimientos, new { cuantos });

    public Task Ubicar(PeticionUbicar peticion, Autor autor) =>
        bd.Ejecutar(CambiosInventario.Ubicar, new
        {
            peticion.UbicacionId, peticion.Articulo, peticion.Orden, peticion.Cantidad, peticion.CosteUnitario,
            autor.OperarioNumero, autor.Cuenta,
        });

    public Task Retirar(int existenciaId, Autor autor) =>
        bd.Ejecutar(CambiosInventario.Retirar, new { existenciaId, autor.OperarioNumero, autor.Cuenta });

    public Task Mover(int existenciaId, int destinoId, Autor autor) =>
        bd.Ejecutar(CambiosInventario.Mover, new { existenciaId, destinoId, autor.OperarioNumero, autor.Cuenta });

    // Para que \, % y _ escritos por el usuario se busquen tal cual en el LIKE (ESCAPE '\').
    private static string Literal(string texto) =>
        texto.Replace(@"\", @"\\").Replace("%", @"\%").Replace("_", @"\_");
}
