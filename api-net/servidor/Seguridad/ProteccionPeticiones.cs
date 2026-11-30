namespace Wms.Servidor.Seguridad;

public static class ProteccionPeticiones
{
    public const string Cabecera = "X-Wms";

    /// <summary>
    /// Como la sesión de Windows viaja sola con cada petición, otra web abierta en el mismo
    /// navegador podría intentar operar en nombre del usuario. Exigir esta cabecera lo impide:
    /// el navegador no deja que otra web la envíe.
    /// </summary>
    public static void UseProteccionPeticiones(this WebApplication app) =>
        app.Use(async (contexto, siguiente) =>
        {
            var modifica = !HttpMethods.IsGet(contexto.Request.Method);

            if (modifica && !contexto.Request.Headers.ContainsKey(Cabecera))
            {
                contexto.Response.StatusCode = StatusCodes.Status400BadRequest;
                return;
            }
            await siguiente(contexto);
        });
}
