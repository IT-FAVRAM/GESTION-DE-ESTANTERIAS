using Microsoft.AspNetCore.Diagnostics;
using Wms.Compartido;

namespace Wms.Servidor.Seguridad;

/// <summary>Una operación rechazada por una regla, con el mensaje que verá el usuario.</summary>
public class ErrorNegocio(int estado, string mensaje) : Exception(mensaje)
{
    public int Estado { get; } = estado;

    public static ErrorNegocio Invalido(string mensaje) => new(StatusCodes.Status400BadRequest, mensaje);
    public static ErrorNegocio Prohibido(string mensaje) => new(StatusCodes.Status403Forbidden, mensaje);
    public static ErrorNegocio NoExiste(string mensaje) => new(StatusCodes.Status404NotFound, mensaje);
    public static ErrorNegocio Conflicto(string mensaje) => new(StatusCodes.Status409Conflict, mensaje);
}

public static class ManejoErrores
{
    /// <summary>Convierte cualquier error en una respuesta con mensaje, sin dar detalles internos.</summary>
    public static void UseErroresWms(this WebApplication app) =>
        app.UseExceptionHandler(rama => rama.Run(async contexto =>
        {
            var (estado, mensaje) = contexto.Features.Get<IExceptionHandlerFeature>()?.Error switch
            {
                ErrorNegocio negocio => (negocio.Estado, negocio.Message),
                BadHttpRequestException mala => (mala.StatusCode, "Los datos enviados no son válidos."),
                _ => (StatusCodes.Status500InternalServerError, "Error interno del servidor."),
            };

            contexto.Response.StatusCode = estado;
            await contexto.Response.WriteAsJsonAsync(new MensajeError(mensaje));
        }));
}
