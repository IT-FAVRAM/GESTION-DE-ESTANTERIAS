using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Seguridad;

namespace Wms.Servidor.Avisos;

public static class RutasSuministros
{
    public static void MapRutasSuministros(this WebApplication app)
    {
        var rutas = app.MapGroup("/api").RequireAuthorization(Permisos.Lectura);

        rutas.MapGet("/estanterias/{codigo}/suministros", (string codigo, ISuministros s) => s.De(codigo));
        rutas.MapPost("/estanterias/{codigo}/suministros", Anadir);
        rutas.MapDelete("/suministros/{id:int}", Quitar);
    }

    private static async Task Anadir(
        string codigo, PeticionSuministro peticion, ClaimsPrincipal usuario, ISuministros suministros, IFabrica fabrica, Acceso acceso)
    {
        var descripcion = peticion.Descripcion.Trim();
        if (descripcion.Length is 0 or > 120)
            throw ErrorNegocio.Invalido("Indica la descripción del suministro.");

        var sesion = await ExigirSeccionDe(codigo, usuario, fabrica, acceso);
        await suministros.Anadir(codigo, peticion with { Descripcion = descripcion }, sesion.Cuenta);
    }

    private static async Task Quitar(
        int id, ClaimsPrincipal usuario, ISuministros suministros, IFabrica fabrica, Acceso acceso)
    {
        var suministro = await suministros.Uno(id) ?? throw ErrorNegocio.NoExiste("El suministro ya no existe.");

        await ExigirSeccionDe(suministro.Estanteria, usuario, fabrica, acceso);
        await suministros.Quitar(id);
    }

    private static async Task<Sesion> ExigirSeccionDe(string codigo, ClaimsPrincipal usuario, IFabrica fabrica, Acceso acceso)
    {
        var estanteria = (await fabrica.Estanterias()).FirstOrDefault(e => e.Codigo == codigo)
            ?? throw ErrorNegocio.NoExiste("La estantería no existe.");
        return await acceso.ExigirSeccion(usuario, estanteria.SeccionCodigo);
    }
}
