using System.Security.Claims;
using Wms.Compartido;
using Wms.Servidor.Datos;

namespace Wms.Servidor.Avisos;

public static class RutasRecogidas
{
    public static void MapRutasRecogidas(this WebApplication app)
    {
        var rutas = app.MapGroup("/api/recogidas").RequireAuthorization(Permisos.Lectura);

        rutas.MapGet("/", (IRecogidas recogidas) => recogidas.Abiertas());
        rutas.MapPost("/", (PeticionRecogida p, ClaimsPrincipal u, ServicioRecogidas s) => s.Solicitar(u, p));
        rutas.MapPost("/{id:int}/recibida", (int id, ClaimsPrincipal u, ServicioRecogidas s) =>
            s.Cambiar(u, id, EstadosRecogida.Recibida));
        rutas.MapPost("/{id:int}/completada", (int id, ClaimsPrincipal u, ServicioRecogidas s) =>
            s.Cambiar(u, id, EstadosRecogida.Completada));
    }
}
