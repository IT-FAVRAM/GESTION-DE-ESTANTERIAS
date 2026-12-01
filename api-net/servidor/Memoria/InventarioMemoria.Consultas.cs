using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public partial class InventarioMemoria
{
    public Task<IReadOnlyList<Existencia>> EnHueco(int ubicacionId) =>
        Leer(() => almacen.Existencias.Where(e => e.UbicacionId == ubicacionId));

    public Task<IReadOnlyList<Movimiento>> Movimientos(int cuantos) =>
        Leer(() => almacen.Movimientos.AsEnumerable().Reverse().Take(cuantos));

    public Task<IReadOnlyList<Localizacion>> Buscar(string texto) =>
        Leer(() => almacen.Existencias
            .Where(e => e.Articulo.Contains(texto, StringComparison.OrdinalIgnoreCase)
                     || e.Orden.Contains(texto, StringComparison.OrdinalIgnoreCase))
            .Select(e => (Existencia: e, Hueco: almacen.Huecos.First(h => h.Hueco.Id == e.UbicacionId)))
            .Select(par => new Localizacion
            {
                Articulo = par.Existencia.Articulo,
                Orden = par.Existencia.Orden,
                Estanteria = par.Hueco.Estanteria,
                UbicacionId = par.Hueco.Hueco.Id,
                Ubicacion = par.Hueco.Hueco.Codigo,
            }));

    public Task<Existencia?> Existencia(int id)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult(almacen.Existencias.FirstOrDefault(e => e.Id == id));
    }

    private void Anotar(string tipo, Existencia existencia, int? origen, int? destino, Autor autor) =>
        almacen.Movimientos.Add(new Movimiento
        {
            Fecha = DateTime.Now,
            Tipo = tipo,
            Articulo = existencia.Articulo,
            Orden = existencia.Orden,
            Origen = origen is null ? null : almacen.NombreHueco(origen.Value),
            Destino = destino is null ? null : almacen.NombreHueco(destino.Value),
            Operario = autor.Operario,
            OperarioAproximado = autor.Aproximado,
            Cuenta = autor.Cuenta,
        });

    private Task<IReadOnlyList<T>> Leer<T>(Func<IEnumerable<T>> consulta)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult<IReadOnlyList<T>>(consulta().ToList());
    }
}
