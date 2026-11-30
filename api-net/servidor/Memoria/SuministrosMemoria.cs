using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public class SuministrosMemoria(AlmacenMemoria almacen) : ISuministros
{
    public Task<IReadOnlyList<Suministro>> De(string estanteria)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult<IReadOnlyList<Suministro>>(
                almacen.Suministros.Where(s => s.Estanteria == estanteria).ToList());
    }

    public Task<Suministro?> Uno(int id)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult(almacen.Suministros.FirstOrDefault(s => s.Id == id));
    }

    public Task Anadir(string estanteria, PeticionSuministro peticion, string cuenta)
    {
        lock (almacen.Cerrojo)
            almacen.Suministros.Add(new Suministro
            {
                Id = almacen.NuevoId(),
                Estanteria = estanteria,
                Descripcion = peticion.Descripcion,
                CodigoBarras = peticion.CodigoBarras,
                Orden = peticion.Orden,
            });
        return Task.CompletedTask;
    }

    public Task Quitar(int id)
    {
        lock (almacen.Cerrojo)
            almacen.Suministros.RemoveAll(s => s.Id == id);
        return Task.CompletedTask;
    }
}
