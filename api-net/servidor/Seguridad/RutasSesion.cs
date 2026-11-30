using System.Security.Claims;

namespace Wms.Servidor.Seguridad;

public static class RutasSesion
{
    /// <summary>Dice al cliente quién ha entrado y qué puede hacer, para que solo muestre eso.</summary>
    public static void MapRutasSesion(this WebApplication app) =>
        app.MapGet("/api/sesion", (ClaimsPrincipal usuario, Acceso acceso) => acceso.SesionDe(usuario));
}
