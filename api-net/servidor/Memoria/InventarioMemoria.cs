using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public partial class InventarioMemoria(AlmacenMemoria almacen) : IInventario
{
    public Task Ubicar(PeticionUbicar peticion, Autor autor)
    {
        lock (almacen.Cerrojo)
        {
            var nueva = new Existencia
            {
                Id = almacen.NuevoId(),
                UbicacionId = peticion.UbicacionId,
                Articulo = peticion.Articulo,
                Orden = peticion.Orden,
                Cantidad = peticion.Cantidad,
                CosteUnitario = peticion.CosteUnitario,
                Operario = autor.Operario,
                OperarioAproximado = autor.Aproximado,
                UbicadoEn = DateTime.Now,
            };
            almacen.Existencias.Add(nueva);
            Anotar("UBICAR", nueva, null, nueva.UbicacionId, autor);
        }
        return Task.CompletedTask;
    }

    public Task Retirar(int existenciaId, Autor autor)
    {
        lock (almacen.Cerrojo)
        {
            var existencia = almacen.Existencias.First(e => e.Id == existenciaId);
            almacen.Existencias.Remove(existencia);
            Anotar("RETIRAR", existencia, existencia.UbicacionId, null, autor);
        }
        return Task.CompletedTask;
    }

    public Task Mover(int existenciaId, int destinoId, Autor autor)
    {
        lock (almacen.Cerrojo)
        {
            var posicion = almacen.Existencias.FindIndex(e => e.Id == existenciaId);
            var existencia = almacen.Existencias[posicion];
            almacen.Existencias[posicion] = existencia with { UbicacionId = destinoId };
            Anotar("MOVER", existencia, existencia.UbicacionId, destinoId, autor);
        }
        return Task.CompletedTask;
    }
}
