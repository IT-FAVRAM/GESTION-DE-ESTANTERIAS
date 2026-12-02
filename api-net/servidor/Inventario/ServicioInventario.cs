using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Seguridad;

namespace Wms.Servidor.Inventario;

/// <summary>Reglas de Ubicar, Retirar y Mover. Nada se guarda sin pasar por aquí.</summary>
public class ServicioInventario(IInventario inventario, IFabrica fabrica, Acceso acceso)
{
    public async Task Ubicar(ClaimsPrincipal usuario, PeticionUbicar peticion)
    {
        var hueco = await Hueco(peticion.UbicacionId);
        var sesion = await acceso.ExigirSeccion(usuario, hueco.SeccionCodigo);
        var valida = ValidacionUbicar.Revisar(peticion, hueco);

        await inventario.Ubicar(valida, await acceso.AutorDe(sesion, valida.Orden));
    }

    public async Task Retirar(ClaimsPrincipal usuario, PeticionRetirar peticion)
    {
        var (existencia, origen) = await ExistenciaYHueco(peticion.ExistenciaId);
        var sesion = await acceso.ExigirSeccion(usuario, origen.SeccionCodigo);

        if (!await inventario.Retirar(existencia.Id, origen.Id, await acceso.AutorDe(sesion, existencia.Orden)))
            throw CambiadoALaVez;
    }

    public async Task Mover(ClaimsPrincipal usuario, PeticionMover peticion)
    {
        var (existencia, origen) = await ExistenciaYHueco(peticion.ExistenciaId);
        var destino = await Hueco(peticion.DestinoId);
        await acceso.ExigirSeccion(usuario, origen.SeccionCodigo);
        var sesion = await acceso.ExigirSeccion(usuario, destino.SeccionCodigo);

        if (origen.Id == destino.Id)
            throw ErrorNegocio.Invalido("El artículo ya está en ese hueco.");
        if (origen.EsReproceso != destino.EsReproceso)
            throw ErrorNegocio.Invalido("No se puede mover entre un hueco de reproceso y uno normal: retira y ubica de nuevo.");

        if (!await inventario.Mover(existencia.Id, origen.Id, destino.Id, await acceso.AutorDe(sesion, existencia.Orden)))
            throw CambiadoALaVez;
    }

    private static ErrorNegocio CambiadoALaVez =>
        ErrorNegocio.Conflicto("Otra persona acaba de cambiar ese artículo de hueco. Mira dónde está ahora y repite.");

    private async Task<HuecoDetalle> Hueco(int id) =>
        await fabrica.Hueco(id) ?? throw ErrorNegocio.NoExiste("El hueco no existe.");

    private async Task<(Existencia, HuecoDetalle)> ExistenciaYHueco(int existenciaId)
    {
        var existencia = await inventario.Existencia(existenciaId)
            ?? throw ErrorNegocio.NoExiste("El artículo ya no está en ese hueco.");
        return (existencia, await Hueco(existencia.UbicacionId));
    }
}
