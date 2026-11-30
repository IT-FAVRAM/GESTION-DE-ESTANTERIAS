using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Seguridad;

namespace Wms.Servidor.Avisos;

public class ServicioRecogidas(IRecogidas recogidas, IFabrica fabrica, Acceso acceso)
{
    /// <summary>Pide una recogida. Solo quien puede operar en la sección de esa estantería.</summary>
    public async Task Solicitar(ClaimsPrincipal usuario, PeticionRecogida peticion)
    {
        if (!TiposRecogida.Todos.Contains(peticion.Tipo))
            throw ErrorNegocio.Invalido("Tipo de solicitud desconocido.");

        var estanteria = (await fabrica.Estanterias()).FirstOrDefault(e => e.Codigo == peticion.Estanteria)
            ?? throw ErrorNegocio.NoExiste("La estantería no existe.");
        var sesion = await acceso.ExigirSeccion(usuario, estanteria.SeccionCodigo);

        var limpia = peticion with
        {
            Articulo = Vacio(peticion.Articulo?.ToUpperInvariant()),
            Orden = Vacio(Etiqueta.OrdenCanonica(peticion.Orden)),
        };
        await recogidas.Crear(limpia, await acceso.AutorDe(sesion, peticion.OperarioNumero));
    }

    /// <summary>Marca una solicitud como recibida o completada. Solo carretilleros y administración.</summary>
    public async Task Cambiar(ClaimsPrincipal usuario, int id, string estado, int? operarioNumero)
    {
        var sesion = await acceso.SesionDe(usuario);
        if (!sesion.AtiendeRecogidas)
            throw ErrorNegocio.Prohibido("Solo los carretilleros pueden atender solicitudes.");

        if (!await recogidas.Cambiar(id, estado, await acceso.AutorDe(sesion, operarioNumero)))
            throw ErrorNegocio.NoExiste("La solicitud no existe.");
    }

    private static string? Vacio(string? texto) => string.IsNullOrWhiteSpace(texto) ? null : texto.Trim();
}
