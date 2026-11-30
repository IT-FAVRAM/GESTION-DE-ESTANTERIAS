using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;
using Wms.Servidor.Seguridad;

namespace Wms.Servidor.Avisos;

public static class RutasAlertas
{
    public static void MapRutasAlertas(this WebApplication app)
    {
        app.MapGet("/api/alertas", (IAlertas alertas) => alertas.Abiertas())
            .RequireAuthorization(Permisos.Lectura);

        // Crear y resolver alertas es cosa de administración.
        var gestion = app.MapGroup("/api/alertas").RequireAuthorization(Permisos.Administrar);
        gestion.MapPost("/", Crear);
        gestion.MapPost("/{id:int}/resolver", Resolver);
    }

    private static Task Crear(PeticionAlerta peticion, ClaimsPrincipal usuario, IAlertas alertas)
    {
        var limpia = new PeticionAlerta
        {
            Texto = peticion.Texto.Trim(),
            Articulo = peticion.Articulo.Trim().ToUpperInvariant(),
            Orden = Etiqueta.OrdenCanonica(peticion.Orden),
        };
        if (limpia.Texto.Length is 0 or > 300 || limpia.Articulo.Length is 0 or > 40 || limpia.Orden.Length is 0 or > 20)
            throw ErrorNegocio.Invalido("Indica el artículo, la orden y el texto de la alerta.");

        return alertas.Guardar(limpia, usuario.Identity!.Name!);
    }

    private static async Task Resolver(int id, ClaimsPrincipal usuario, IAlertas alertas)
    {
        if (!await alertas.Resolver(id, usuario.Identity!.Name!))
            throw ErrorNegocio.NoExiste("La alerta no existe o ya estaba resuelta.");
    }
}
