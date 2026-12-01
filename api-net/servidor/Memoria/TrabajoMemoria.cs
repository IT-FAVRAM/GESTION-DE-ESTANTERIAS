using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public class TrabajoMemoria(AlmacenMemoria almacen) : ITrabajo
{
    public Task<Trabajador?> DeOrden(string orden)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult(almacen.Trabajadores.GetValueOrDefault(orden));
    }

    public Task<IReadOnlyList<PosibleRetirada>> PosiblesRetiradas() =>
        Task.FromResult<IReadOnlyList<PosibleRetirada>>([]);
}
