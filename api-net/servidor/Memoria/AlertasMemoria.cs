using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public class AlertasMemoria(AlmacenMemoria almacen) : IAlertas
{
    public Task<IReadOnlyList<Alerta>> Abiertas()
    {
        lock (almacen.Cerrojo)
            return Task.FromResult<IReadOnlyList<Alerta>>(almacen.Alertas.ToList());
    }

    public Task Guardar(PeticionAlerta peticion, string cuenta)
    {
        lock (almacen.Cerrojo)
        {
            almacen.Alertas.RemoveAll(a => a.Articulo == peticion.Articulo && a.Orden == peticion.Orden);
            almacen.Alertas.Add(new Alerta
            {
                Id = almacen.NuevoId(),
                Texto = peticion.Texto,
                Articulo = peticion.Articulo,
                Orden = peticion.Orden,
                CreadaPor = cuenta,
                CreadaEn = DateTime.Now,
            });
        }
        return Task.CompletedTask;
    }

    // En memoria no se guarda histórico de alertas: resolver es quitarla.
    public Task<bool> Resolver(int id, string cuenta)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult(almacen.Alertas.RemoveAll(a => a.Id == id) > 0);
    }
}
