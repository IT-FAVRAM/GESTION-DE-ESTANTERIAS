using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Memoria;

public class FabricaMemoria(AlmacenMemoria almacen) : IFabrica
{
    public Task<IReadOnlyList<Estanteria>> Estanterias() =>
        Leer(() => almacen.Estanterias.OrderBy(e => e.Seccion).ThenBy(e => e.Nombre));

    public Task<IReadOnlyList<Hueco>> Huecos(string estanteria) =>
        Leer(() => almacen.Huecos
            .Where(h => h.Estanteria == estanteria)
            .Select(h => h.Hueco with { Ocupada = almacen.Existencias.Any(e => e.UbicacionId == h.Hueco.Id) }));

    public Task<IReadOnlyList<GrupoSeccion>> GruposSeccion() =>
        Leer(() => almacen.GruposSeccion);

    public Task<HuecoDetalle?> Hueco(int id)
    {
        lock (almacen.Cerrojo)
        {
            var hueco = almacen.Huecos.FirstOrDefault(h => h.Hueco.Id == id);
            return Task.FromResult(hueco is null ? null : new HuecoDetalle
            {
                Id = id,
                Codigo = hueco.Hueco.Codigo,
                Estanteria = hueco.Estanteria,
                SeccionCodigo = hueco.SeccionCodigo,
                EsReproceso = hueco.Hueco.EsReproceso,
            });
        }
    }

    public Task<Operario?> Operario(int numero)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult(almacen.Operarios.FirstOrDefault(o => o.Numero == numero));
    }

    private Task<IReadOnlyList<T>> Leer<T>(Func<IEnumerable<T>> consulta)
    {
        lock (almacen.Cerrojo)
            return Task.FromResult<IReadOnlyList<T>>(consulta().ToList());
    }
}
