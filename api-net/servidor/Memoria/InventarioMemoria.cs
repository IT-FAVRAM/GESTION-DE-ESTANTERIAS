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

    public Task<bool> Retirar(int existenciaId, int origenId, Autor autor)
    {
        lock (almacen.Cerrojo)
        {
            var existencia = almacen.Existencias.FirstOrDefault(e => e.Id == existenciaId && e.UbicacionId == origenId);
            if (existencia is null) return Task.FromResult(false);
            almacen.Existencias.Remove(existencia);
            Anotar("RETIRAR", existencia, existencia.UbicacionId, null, autor);
        }
        return Task.FromResult(true);
    }

    public Task<bool> Mover(int existenciaId, int origenId, int destinoId, Autor autor)
    {
        lock (almacen.Cerrojo)
        {
            var posicion = almacen.Existencias.FindIndex(e => e.Id == existenciaId && e.UbicacionId == origenId);
            if (posicion < 0) return Task.FromResult(false);
            var existencia = almacen.Existencias[posicion];
            almacen.Existencias[posicion] = existencia with { UbicacionId = destinoId };
            Anotar("MOVER", existencia, existencia.UbicacionId, destinoId, autor);
        }
        return Task.FromResult(true);
    }
}
