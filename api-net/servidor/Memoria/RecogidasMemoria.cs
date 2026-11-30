using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public class RecogidasMemoria(AlmacenMemoria almacen) : IRecogidas
{
    public Task<IReadOnlyList<Recogida>> Abiertas()
    {
        lock (almacen.Cerrojo)
            return Task.FromResult<IReadOnlyList<Recogida>>(
                almacen.Recogidas.Where(r => r.Estado != EstadosRecogida.Completada).ToList());
    }

    public Task Crear(PeticionRecogida peticion, Autor autor)
    {
        lock (almacen.Cerrojo)
            almacen.Recogidas.Add(new Recogida
            {
                Id = almacen.NuevoId(),
                Tipo = peticion.Tipo,
                Estado = EstadosRecogida.Pendiente,
                Estanteria = peticion.Estanteria,
                Articulo = peticion.Articulo,
                Orden = peticion.Orden,
                SolicitadaPor = almacen.NombreOperario(autor.OperarioNumero) ?? autor.Cuenta,
                CreadaEn = DateTime.Now,
            });
        return Task.CompletedTask;
    }

    public Task<bool> Cambiar(int id, string estado, Autor autor)
    {
        lock (almacen.Cerrojo)
        {
            var posicion = almacen.Recogidas.FindIndex(r => r.Id == id);
            if (posicion < 0) return Task.FromResult(false);

            almacen.Recogidas[posicion] = almacen.Recogidas[posicion] with { Estado = estado };
            return Task.FromResult(true);
        }
    }
}
